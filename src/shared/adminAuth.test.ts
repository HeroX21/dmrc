process.env.NODE_ENV = 'test';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createAppServer, type AppServerOptions } from '../../server.ts';

interface CookieJar {
  session?: string;
  csrf?: string;
  rawSetCookies: string[];
}

function updateJarFromResponse(res: Response, jar: CookieJar) {
  const headers = res.headers as unknown as { getSetCookie?: () => string[] };
  const setCookies = headers.getSetCookie ? headers.getSetCookie() : [];
  jar.rawSetCookies = setCookies;
  for (const header of setCookies) {
    const [pair] = header.split(';');
    const eqIdx = pair.indexOf('=');
    if (eqIdx <= 0) continue;
    const name = pair.slice(0, eqIdx).trim();
    const val = decodeURIComponent(pair.slice(idxOrEq(pair)).trim());
    if (name === 'dmn_admin_session') {
      jar.session = val || undefined;
    } else if (name === 'dmn_csrf') {
      jar.csrf = val || undefined;
    }
  }
}

function idxOrEq(pair: string): number {
  const idx = pair.indexOf('=');
  return idx >= 0 ? idx + 1 : 0;
}

function cookieHeader(jar: CookieJar): string {
  const parts: string[] = [];
  if (jar.session) parts.push(`dmn_admin_session=${encodeURIComponent(jar.session)}`);
  if (jar.csrf) parts.push(`dmn_csrf=${encodeURIComponent(jar.csrf)}`);
  return parts.join('; ');
}

async function withServer<T>(
  options: AppServerOptions,
  fn: (ctx: {
    baseUrl: string;
    adminDb: ReturnType<typeof createAppServer>['adminDb'];
  }) => Promise<T>
): Promise<T> {
  const { app, adminDb } = createAppServer({
    progressiveDelayFn: async () => {},
    ...options,
  });
  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  try {
    return await fn({ baseUrl: `http://127.0.0.1:${port}`, adminDb });
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    adminDb.close();
  }
}

test('Admin Auth & RBAC: bootstrap, cookie flags, CSRF enforcement, brute-force lockout, and permissions', async () => {
  await withServer({ dbPath: ':memory:' }, async ({ baseUrl, adminDb }) => {
    // 1. Public access remains open; protected admin routes return 401
    const statusRes = await fetch(`${baseUrl}/api/admin/auth/status`);
    assert.equal(statusRes.status, 200);
    const statusJson = (await statusRes.json()) as {
      hasPasswordAdmin: boolean;
      allowBootstrap: boolean;
    };
    assert.equal(statusJson.hasPasswordAdmin, false);
    assert.equal(statusJson.allowBootstrap, true);

    const meAnon = await fetch(`${baseUrl}/api/admin/auth/me`);
    assert.equal(meAnon.status, 200);
    assert.deepEqual(await meAnon.json(), { authenticated: false, profile: null });

    const usersAnon = await fetch(`${baseUrl}/api/admin/users`);
    assert.equal(usersAnon.status, 401);

    const legacyAdminRes = await fetch(`${baseUrl}/admin`);
    assert.equal(legacyAdminRes.status, 404);

    const deepControlRes = await fetch(`${baseUrl}/control-panel/dashboard`);
    assert.equal(deepControlRes.status, 403);

    // 2. Weak password blocked on bootstrap
    const weakBoot = await fetch(`${baseUrl}/api/admin/auth/bootstrap`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'chief@dmrc.local',
        name: 'Chief Admin',
        password: 'weak',
      }),
    });
    assert.equal(weakBoot.status, 400);

    // 3. Valid First-Run Super Admin Bootstrap sets HttpOnly/Secure/SameSite=None cookies on HTTPS
    const superPass = 'MetroChief#2026!';
    const bootRes = await fetch(`${baseUrl}/api/admin/auth/bootstrap`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-Proto': 'https',
      },
      body: JSON.stringify({
        email: 'chief@dmrc.local',
        name: 'Chief Admin',
        password: superPass,
      }),
    });
    assert.equal(bootRes.status, 201);

    const superJar: CookieJar = { rawSetCookies: [] };
    updateJarFromResponse(bootRes, superJar);
    assert.ok(superJar.session);
    assert.ok(superJar.csrf);
    const sessionCookieStr =
      superJar.rawSetCookies.find((c) => c.startsWith('dmn_admin_session=')) ?? '';
    assert.match(sessionCookieStr, /HttpOnly/i);
    assert.match(sessionCookieStr, /Secure/i);
    assert.match(sessionCookieStr, /SameSite=None/i);
    assert.match(sessionCookieStr, /Partitioned/i);

    const bootBody = (await bootRes.json()) as {
      profile: { id: string; email: string; role: string };
      csrfToken: string;
    };
    assert.equal(bootBody.profile.role, 'super_admin');
    assert.equal(bootBody.profile.email, 'chief@dmrc.local');

    // Stored hash is salted scrypt, not plaintext
    const storedRow = adminDb.findAdminByEmail('chief@dmrc.local');
    assert.ok(storedRow);
    assert.ok(storedRow.password_hash.startsWith('scrypt$'));
    assert.notEqual(storedRow.password_hash, superPass);

    // Bootstrap permanently locks once an admin exists
    const secondBoot = await fetch(`${baseUrl}/api/admin/auth/bootstrap`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'attacker@dmrc.local',
        name: 'Attacker',
        password: superPass,
      }),
    });
    assert.equal(secondBoot.status, 403);

    // 4. CSRF check blocks cookie-authenticated mutation without X-CSRF-Token
    const noCsrfRes = await fetch(`${baseUrl}/api/admin/branding`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieHeader(superJar),
      },
      body: JSON.stringify({ appName: 'Blocked' }),
    });
    assert.equal(noCsrfRes.status, 403);

    // Valid CSRF allows mutation
    const withCsrfRes = await fetch(`${baseUrl}/api/admin/branding`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieHeader(superJar),
        'X-CSRF-Token': superJar.csrf!,
      },
      body: JSON.stringify({ appName: 'Delhi Metro Admin Verified' }),
    });
    assert.equal(withCsrfRes.status, 200);

    // 5. Last Super Admin cannot be deleted or demoted
    const deleteLastRes = await fetch(`${baseUrl}/api/admin/users/${bootBody.profile.id}`, {
      method: 'DELETE',
      headers: {
        Cookie: cookieHeader(superJar),
        'X-CSRF-Token': superJar.csrf!,
      },
    });
    assert.equal(deleteLastRes.status, 400);

    const demoteLastRes = await fetch(`${baseUrl}/api/admin/users/${bootBody.profile.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieHeader(superJar),
        'X-CSRF-Token': superJar.csrf!,
      },
      body: JSON.stringify({
        role: 'admin',
        permissions: ['manage_lines'],
        isActive: true,
      }),
    });
    assert.equal(demoteLastRes.status, 400);

    // 6. Super Admin creates a standard Admin with limited permissions
    const opPass = 'OperatorPass#2026!';
    const createOpRes = await fetch(`${baseUrl}/api/admin/users`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieHeader(superJar),
        'X-CSRF-Token': superJar.csrf!,
      },
      body: JSON.stringify({
        email: 'operator@dmrc.local',
        name: 'Line Operator',
        password: opPass,
        role: 'admin',
        permissions: ['manage_lines', 'view_audit_logs'],
      }),
    });
    assert.equal(createOpRes.status, 201);
    const createdOp = (await createOpRes.json()) as { admin: { id: string } };

    // 7. Standard Admin logs in with Remember Me and tests RBAC boundaries
    const opLoginRes = await fetch(`${baseUrl}/api/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'operator@dmrc.local',
        password: opPass,
        rememberMe: true,
      }),
    });
    assert.equal(opLoginRes.status, 200);
    const opJar: CookieJar = { rawSetCookies: [] };
    updateJarFromResponse(opLoginRes, opJar);
    assert.ok(opJar.session && opJar.csrf);

    // Permitted: manage_lines + view_audit_logs
    const opLineRes = await fetch(`${baseUrl}/api/admin/lines`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieHeader(opJar),
        'X-CSRF-Token': opJar.csrf!,
      },
      body: JSON.stringify({
        id: 'test-silver',
        name: 'Silver Test Line',
        color: '#64748B',
      }),
    });
    assert.equal(opLineRes.status, 200);

    const opAuditRes = await fetch(`${baseUrl}/api/admin/audit-logs`, {
      headers: { Cookie: cookieHeader(opJar) },
    });
    assert.equal(opAuditRes.status, 200);

    // Forbidden: manage_admins, manage_branding, manage_fares, manage_settings
    const opUsersRes = await fetch(`${baseUrl}/api/admin/users`, {
      headers: { Cookie: cookieHeader(opJar) },
    });
    assert.equal(opUsersRes.status, 403);

    const opBrandRes = await fetch(`${baseUrl}/api/admin/branding`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieHeader(opJar),
        'X-CSRF-Token': opJar.csrf!,
      },
      body: JSON.stringify({ appName: 'Unauthorized' }),
    });
    assert.equal(opBrandRes.status, 403);

    // Self-promotion blocked even on target self ID
    const opPromoteRes = await fetch(`${baseUrl}/api/admin/users/${createdOp.admin.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieHeader(opJar),
        'X-CSRF-Token': opJar.csrf!,
      },
      body: JSON.stringify({
        role: 'super_admin',
        permissions: ['manage_admins'],
        isActive: true,
      }),
    });
    assert.equal(opPromoteRes.status, 403);

    // 8. Brute-force lockout after 5 wrong passwords
    for (let i = 1; i <= 4; i++) {
      const failRes = await fetch(`${baseUrl}/api/admin/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'operator@dmrc.local', password: 'WrongPassword#99' }),
      });
      assert.equal(failRes.status, 401);
    }
    const fifthFail = await fetch(`${baseUrl}/api/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'operator@dmrc.local', password: 'WrongPassword#99' }),
    });
    assert.equal(fifthFail.status, 423);

    // Even right password is blocked while account locked
    const lockedGoodPw = await fetch(`${baseUrl}/api/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'operator@dmrc.local', password: opPass }),
    });
    assert.equal(lockedGoodPw.status, 423);
  });
});

test('Password Reset single-use token revokes active sessions and persisted settings survive restart', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dmn-admin-test-'));
  const tempDbPath = path.join(tempDir, 'admin.db');
  const capturedTokens: Array<{ email: string; token: string }> = [];

  try {
    // Boot #1: Bootstrap, configure map/journey-time/branding, test reset token & logout-all
    await withServer(
      {
        dbPath: tempDbPath,
        onResetTokenIssued: ({ email, resetToken }) => {
          capturedTokens.push({ email, token: resetToken });
        },
      },
      async ({ baseUrl }) => {
        const initialPw = 'InitialSuper#2026!';
        const bootRes = await fetch(`${baseUrl}/api/admin/auth/bootstrap`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: 'root@dmrc.local',
            name: 'Root Admin',
            password: initialPw,
          }),
        });
        assert.equal(bootRes.status, 201);
        const jar: CookieJar = { rawSetCookies: [] };
        updateJarFromResponse(bootRes, jar);

        // Save Branding, Map Config, and Journey Time Config
        const mapRes = await fetch(`${baseUrl}/api/admin/map-config`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Cookie: cookieHeader(jar),
            'X-CSRF-Token': jar.csrf!,
          },
          body: JSON.stringify({
            defaultMode: 'geographic',
            mapStyle: 'voyager',
            defaultZoom: 13,
            showDestinationPins: false,
          }),
        });
        assert.equal(mapRes.status, 200);

        const timeRes = await fetch(`${baseUrl}/api/admin/journey-time`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Cookie: cookieHeader(jar),
            'X-CSRF-Token': jar.csrf!,
          },
          body: JSON.stringify({
            averageTrainSpeedKmh: 44,
            stationDwellSeconds: 20,
            defaultInterchangeWalkMinutes: 5,
            walkingSpeedKmh: 5,
          }),
        });
        assert.equal(timeRes.status, 200);

        // Request forgot password; HTTP response must NOT leak raw token
        const forgotRes = await fetch(`${baseUrl}/api/admin/auth/forgot-password`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'root@dmrc.local' }),
        });
        assert.equal(forgotRes.status, 200);
        const forgotJson = (await forgotRes.json()) as Record<string, unknown>;
        assert.equal(forgotJson.token, undefined);
        assert.equal(forgotJson.resetToken, undefined);
        assert.equal(capturedTokens.length, 1);

        // Complete password reset using captured token
        const nextPw = 'RotatedSuper#2026!';
        const resetRes = await fetch(`${baseUrl}/api/admin/auth/reset-password`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: capturedTokens[0].token, newPassword: nextPw }),
        });
        assert.equal(resetRes.status, 200);

        // Re-using same reset token must fail
        const reuseRes = await fetch(`${baseUrl}/api/admin/auth/reset-password`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: capturedTokens[0].token, newPassword: 'AnotherPass#2026!' }),
        });
        assert.equal(reuseRes.status, 400);

        // Old session cookie is invalidated
        const oldMe = await fetch(`${baseUrl}/api/admin/auth/me`, {
          headers: { Cookie: cookieHeader(jar) },
        });
        assert.deepEqual(await oldMe.json(), { authenticated: false, profile: null });

        // Login succeeds with rotated password
        const loginNewRes = await fetch(`${baseUrl}/api/admin/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'root@dmrc.local', password: nextPw }),
        });
        assert.equal(loginNewRes.status, 200);
        const newJar: CookieJar = { rawSetCookies: [] };
        updateJarFromResponse(loginNewRes, newJar);

        // Logout All revokes session cleanly
        const logoutAllRes = await fetch(`${baseUrl}/api/admin/auth/logout-all`, {
          method: 'POST',
          headers: {
            Cookie: cookieHeader(newJar),
            'X-CSRF-Token': newJar.csrf!,
          },
        });
        assert.equal(logoutAllRes.status, 200);

        const afterLogoutOverview = await fetch(`${baseUrl}/api/admin/overview`, {
          headers: { Cookie: cookieHeader(newJar) },
        });
        assert.equal(afterLogoutOverview.status, 401);
      }
    );

    // Boot #2: Persisted settings survive server restart on same SQLite file
    await withServer({ dbPath: tempDbPath }, async ({ baseUrl }) => {
      const settingsRes = await fetch(`${baseUrl}/api/settings`);
      assert.equal(settingsRes.status, 200);
      const settingsBody = (await settingsRes.json()) as {
        settings: {
          mapDefaults: { mapStyle: string; defaultZoom: number; showDestinationPins: boolean };
          journeyTimeConfig: { averageTrainSpeedKmh: number; stationDwellSeconds: number };
        };
      };
      assert.equal(settingsBody.settings.mapDefaults.mapStyle, 'voyager');
      assert.equal(settingsBody.settings.mapDefaults.defaultZoom, 13);
      assert.equal(settingsBody.settings.mapDefaults.showDestinationPins, false);
      assert.equal(settingsBody.settings.journeyTimeConfig.averageTrainSpeedKmh, 44);
      assert.equal(settingsBody.settings.journeyTimeConfig.stationDwellSeconds, 20);
    });
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
