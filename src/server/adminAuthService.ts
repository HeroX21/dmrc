import crypto from 'node:crypto';
import type {
  AdminAccountRecord,
  AdminAuthStatus,
  AdminPermissionKey,
  AdminRoleId,
  AdminSessionRecord,
  AuthenticatedAdminProfile,
} from '../shared/types.ts';
import {
  ALL_ADMIN_PERMISSIONS,
  AdminDatabase,
  STANDARD_ADMIN_DEFAULT_PERMISSIONS,
} from './adminDb.ts';

export const SESSION_COOKIE_NAME = 'dmn_admin_session';
export const CSRF_COOKIE_NAME = 'dmn_csrf';

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;
const INACTIVITY_STANDARD_MS = 45 * 60 * 1000;
const INACTIVITY_REMEMBER_MS = 24 * 60 * 60 * 1000;
const SESSION_STANDARD_SECONDS = 8 * 60 * 60;
const SESSION_REMEMBER_SECONDS = 14 * 24 * 60 * 60;
const RESET_TOKEN_MINUTES = 15;

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function validateEmailFormat(email: string): boolean {
  const clean = email.trim();
  return clean.length >= 5 && clean.length <= 160 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean);
}

export function validatePasswordStrength(password: string): string | null {
  if (typeof password !== 'string' || password.length < 10) {
    return 'Password must be at least 10 characters long.';
  }
  if (password.length > 128) {
    return 'Password must be 128 characters or fewer.';
  }
  if (!/[A-Z]/.test(password)) {
    return 'Password must include at least one uppercase letter.';
  }
  if (!/[a-z]/.test(password)) {
    return 'Password must include at least one lowercase letter.';
  }
  if (!/[0-9]/.test(password)) {
    return 'Password must include at least one number.';
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    return 'Password must include at least one special character.';
  }
  return null;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const N = 16384;
  const r = 8;
  const p = 1;
  const keyLen = 64;
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, keyLen, { N, r, p }, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return `scrypt$${N}$${r}$${p}$${salt}$${derived.toString('hex')}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') {
    return false;
  }
  const N = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const salt = parts[4];
  const expectedHex = parts[5];
  if (!Number.isFinite(N) || !Number.isFinite(r) || !Number.isFinite(p) || !salt || !expectedHex) {
    return false;
  }

  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, expectedBuf.length, { N, r, p }, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });

  if (derived.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derived, expectedBuf);
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

export function buildSessionSetCookies(
  rawSessionToken: string,
  csrfToken: string,
  rememberMe: boolean,
  isHttps = true
): string[] {
  const maxAge = rememberMe ? SESSION_REMEMBER_SECONDS : SESSION_STANDARD_SECONDS;
  const attrs = isHttps ? 'Secure; SameSite=None; Partitioned' : 'SameSite=Lax';
  return [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(
      rawSessionToken
    )}; Path=/; HttpOnly; ${attrs}; Max-Age=${maxAge}`,
    `${CSRF_COOKIE_NAME}=${encodeURIComponent(csrfToken)}; Path=/; ${attrs}; Max-Age=${maxAge}`,
  ];
}

export function buildClearSessionCookies(isHttps = true): string[] {
  const attrs = isHttps ? 'Secure; SameSite=None; Partitioned' : 'SameSite=Lax';
  return [
    `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; ${attrs}; Max-Age=0`,
    `${CSRF_COOKIE_NAME}=; Path=/; ${attrs}; Max-Age=0`,
  ];
}

export function timingSafeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export interface AdminAuthOptions {
  googleAdminAllowlist: Set<string>;
  progressiveDelayFn?: (ms: number) => Promise<void>;
  onResetTokenIssued?: (info: { email: string; resetToken: string; expiresAt: string }) => void;
}

export class AdminAuthService {
  private readonly db: AdminDatabase;
  private readonly googleAdminAllowlist: Set<string>;
  private readonly delayFn: (ms: number) => Promise<void>;
  private readonly onResetTokenIssued?: AdminAuthOptions['onResetTokenIssued'];

  constructor(db: AdminDatabase, options: AdminAuthOptions) {
    this.db = db;
    this.googleAdminAllowlist = options.googleAdminAllowlist;
    this.delayFn =
      options.progressiveDelayFn ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.onResetTokenIssued = options.onResetTokenIssued;
  }

  public async seedOptionalBootstrapEnv(): Promise<void> {
    const envEmail =
      process.env.ADMIN_BOOTSTRAP_EMAIL?.trim().toLowerCase() ||
      (process.env.NODE_ENV === 'test' ? '' : 'admin@dmetronav.com');
    const envPass =
      process.env.ADMIN_BOOTSTRAP_PASSWORD?.trim() ||
      (process.env.NODE_ENV === 'test' ? '' : 'Dmetronavadmin@20012');
    if (!envEmail || !envPass || !validateEmailFormat(envEmail)) return;
    if (this.db.findAdminByEmail(envEmail)) return;

    const passwordHash = await hashPassword(envPass);
    const adminId = `adm-${crypto.randomUUID()}`;
    this.db.createAdmin({
      id: adminId,
      email: envEmail,
      name: 'Primary Super Admin',
      passwordHash,
      roleId: 'super_admin',
      permissions: [...ALL_ADMIN_PERMISSIONS],
      grantedBy: null,
    });
    this.db.insertAuditLog({
      adminId,
      actorEmail: envEmail,
      action: 'BOOTSTRAP_SUPER_ADMIN_ENV',
      target: adminId,
      details: 'Initialized Super Admin account from environment configuration.',
    });
  }

  public seedBootstrapSync(email: string, pass: string, name = 'System Super Admin'): void {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !pass || !validateEmailFormat(cleanEmail)) return;
    if (this.db.findAdminByEmail(cleanEmail)) return;

    const salt = crypto.randomBytes(16).toString('hex');
    const N = 16384;
    const r = 8;
    const p = 1;
    const keyLen = 64;
    const derived = crypto.scryptSync(pass, salt, keyLen, { N, r, p });
    const passwordHash = `scrypt$${N}$${r}$${p}$${salt}$${derived.toString('hex')}`;

    const adminId = `adm-${crypto.randomUUID()}`;
    this.db.createAdmin({
      id: adminId,
      email: cleanEmail,
      name,
      passwordHash,
      roleId: 'super_admin',
      permissions: [...ALL_ADMIN_PERMISSIONS],
      grantedBy: null,
    });
    this.db.insertAuditLog({
      adminId,
      actorEmail: cleanEmail,
      action: 'BOOTSTRAP_SUPER_ADMIN_SYNC',
      target: adminId,
      details: 'Synchronously seeded default Super Admin account.',
    });
  }

  public getAuthStatus(): AdminAuthStatus {
    const count = this.db.getAdminCount();
    const envBootstrapConfigured = Boolean(
      process.env.ADMIN_BOOTSTRAP_EMAIL?.trim() && process.env.ADMIN_BOOTSTRAP_PASSWORD?.trim()
    );
    return {
      hasPasswordAdmin: count > 0,
      allowBootstrap: count === 0 && !envBootstrapConfigured,
      googleAdminSignInEnabled: this.googleAdminAllowlist.size > 0,
    };
  }

  public async bootstrapFirstSuperAdmin(params: {
    email: string;
    name: string;
    password: string;
    ipAddress: string;
    userAgent: string;
  }): Promise<{
    profile: AuthenticatedAdminProfile;
    rawSessionToken: string;
    csrfToken: string;
    rememberMe: boolean;
  }> {
    if (!this.getAuthStatus().allowBootstrap) {
      throw Object.assign(
        new Error('Initial Super Admin setup is locked because an administrator already exists.'),
        { statusCode: 403 }
      );
    }

    const email = params.email.trim().toLowerCase();
    const name = params.name.trim() || 'Super Administrator';
    if (!validateEmailFormat(email)) {
      throw Object.assign(new Error('Please enter a valid administrator email address.'), {
        statusCode: 400,
      });
    }
    const pwErr = validatePasswordStrength(params.password);
    if (pwErr) {
      throw Object.assign(new Error(pwErr), { statusCode: 400 });
    }

    const passwordHash = await hashPassword(params.password);
    const adminId = `adm-${crypto.randomUUID()}`;
    const created = this.db.createAdmin({
      id: adminId,
      email,
      name,
      passwordHash,
      roleId: 'super_admin',
      permissions: [...ALL_ADMIN_PERMISSIONS],
      grantedBy: null,
    });

    this.db.resetFailedAttemptsAndUpdateLogin(created.id);
    this.db.insertAuditLog({
      adminId: created.id,
      actorEmail: created.email,
      action: 'BOOTSTRAP_SUPER_ADMIN',
      target: created.id,
      details: `First Super Admin account claimed (${created.email})`,
      ipAddress: params.ipAddress,
    });

    return this.issueSessionForAdmin(created, false, params.ipAddress, params.userAgent);
  }

  public async loginWithPassword(params: {
    email: string;
    password: string;
    rememberMe: boolean;
    ipAddress: string;
    userAgent: string;
  }): Promise<{
    profile: AuthenticatedAdminProfile;
    rawSessionToken: string;
    csrfToken: string;
    rememberMe: boolean;
  }> {
    const email = params.email.trim().toLowerCase();
    if (!validateEmailFormat(email) || !params.password) {
      throw Object.assign(new Error('Valid administrator email and password are required.'), {
        statusCode: 400,
      });
    }

    const adminRow = this.db.findAdminByEmail(email);
    if (!adminRow) {
      // Constant-feel delay for nonexistent email
      await this.delayFn(350);
      this.db.insertAuditLog({
        actorEmail: email,
        action: 'ADMIN_LOGIN_FAILED',
        target: email,
        details: 'Rejected sign-in attempt for unknown administrator email.',
        ipAddress: params.ipAddress,
      });
      throw Object.assign(new Error('Invalid administrator email or password.'), {
        statusCode: 401,
      });
    }

    if (!adminRow.is_active) {
      this.db.insertAuditLog({
        adminId: adminRow.id,
        actorEmail: email,
        action: 'ADMIN_LOGIN_FAILED',
        target: adminRow.id,
        details: 'Rejected sign-in attempt on deactivated administrator account.',
        ipAddress: params.ipAddress,
      });
      throw Object.assign(
        new Error('This administrator account is deactivated. Contact a Super Admin.'),
        { statusCode: 403 }
      );
    }

    if (adminRow.locked_until && new Date(adminRow.locked_until).getTime() > Date.now()) {
      const minsLeft = Math.max(
        1,
        Math.ceil((new Date(adminRow.locked_until).getTime() - Date.now()) / 60_000)
      );
      this.db.insertAuditLog({
        adminId: adminRow.id,
        actorEmail: email,
        action: 'ADMIN_LOGIN_BLOCKED_LOCKED',
        target: adminRow.id,
        details: `Blocked login while locked (~${minsLeft}m remaining).`,
        ipAddress: params.ipAddress,
      });
      throw Object.assign(
        new Error(
          `Account temporarily locked due to repeated failed attempts. Try again in ${minsLeft} minute(s).`
        ),
        { statusCode: 423 }
      );
    }

    // Progressive delay based on prior failed attempts
    if (adminRow.failed_login_attempts > 0) {
      await this.delayFn(Math.min(3000, adminRow.failed_login_attempts * 450));
    }

    const passwordMatches = await verifyPassword(params.password, adminRow.password_hash);
    if (!passwordMatches) {
      const { attempts, lockedUntil } = this.db.recordFailedAttempt(
        adminRow.id,
        MAX_FAILED_ATTEMPTS,
        LOCKOUT_MINUTES
      );
      this.db.insertAuditLog({
        adminId: adminRow.id,
        actorEmail: email,
        action: lockedUntil ? 'ADMIN_ACCOUNT_LOCKED' : 'ADMIN_LOGIN_FAILED',
        target: adminRow.id,
        details: lockedUntil
          ? `Account locked for ${LOCKOUT_MINUTES}m after ${attempts} consecutive failed password attempts.`
          : `Failed password attempt (${attempts}/${MAX_FAILED_ATTEMPTS}).`,
        ipAddress: params.ipAddress,
      });

      if (lockedUntil) {
        throw Object.assign(
          new Error(
            `Too many failed login attempts. Account locked for ${LOCKOUT_MINUTES} minutes.`
          ),
          { statusCode: 423 }
        );
      }

      throw Object.assign(
        new Error(
          `Invalid administrator email or password (${MAX_FAILED_ATTEMPTS - attempts} attempt(s) before lockout).`
        ),
        { statusCode: 401 }
      );
    }

    this.db.resetFailedAttemptsAndUpdateLogin(adminRow.id);
    const account = this.db.getAdminRecord(adminRow.id)!;
    this.db.insertAuditLog({
      adminId: account.id,
      actorEmail: account.email,
      action: 'ADMIN_LOGIN_SUCCESS',
      target: account.id,
      details: `Signed in as ${account.role}${params.rememberMe ? ' (Remember Me)' : ''}`,
      ipAddress: params.ipAddress,
    });

    return this.issueSessionForAdmin(
      account,
      params.rememberMe,
      params.ipAddress,
      params.userAgent
    );
  }

  private issueSessionForAdmin(
    account: AdminAccountRecord,
    rememberMe: boolean,
    ipAddress: string,
    userAgent: string
  ) {
    const rawSessionToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = sha256Hex(rawSessionToken);
    const csrfToken = crypto.randomBytes(24).toString('base64url');
    const sessionId = `sess-${crypto.randomUUID()}`;
    const maxAgeSec = rememberMe ? SESSION_REMEMBER_SECONDS : SESSION_STANDARD_SECONDS;
    const expiresAt = new Date(Date.now() + maxAgeSec * 1000).toISOString();

    this.db.createSession({
      id: sessionId,
      adminId: account.id,
      tokenHash,
      csrfToken,
      rememberMe,
      userAgent,
      ipAddress,
      expiresAt,
    });

    const profile: AuthenticatedAdminProfile = {
      id: account.id,
      email: account.email,
      name: account.name,
      role: account.role,
      permissions: account.permissions,
      authMethod: 'password',
      sessionId,
      csrfToken,
    };

    return {
      profile,
      rawSessionToken,
      csrfToken,
      rememberMe,
    };
  }

  public authenticateSessionToken(rawSessionToken: string): {
    profile: AuthenticatedAdminProfile;
    csrfToken: string;
  } | null {
    if (!rawSessionToken) return null;
    const tokenHash = sha256Hex(rawSessionToken);
    const session = this.db.findSessionByTokenHash(tokenHash);
    if (!session || session.revoked_at) return null;

    const nowMs = Date.now();
    if (new Date(session.expires_at).getTime() <= nowMs) {
      this.db.revokeSessionById(session.id);
      return null;
    }

    const inactivityLimit = session.remember_me
      ? INACTIVITY_REMEMBER_MS
      : INACTIVITY_STANDARD_MS;
    if (nowMs - new Date(session.last_active_at).getTime() > inactivityLimit) {
      this.db.revokeSessionById(session.id);
      return null;
    }

    const account = this.db.getAdminRecord(session.admin_id);
    if (!account || !account.isActive) {
      this.db.revokeSessionById(session.id);
      return null;
    }

    this.db.touchSession(session.id);

    return {
      profile: {
        id: account.id,
        email: account.email,
        name: account.name,
        role: account.role,
        permissions: account.permissions,
        authMethod: 'password',
        sessionId: session.id,
        csrfToken: session.csrf_token,
      },
      csrfToken: session.csrf_token,
    };
  }

  public resolveGoogleAdminProfile(uid: string, email: string): AuthenticatedAdminProfile | null {
    const normalized = email.trim().toLowerCase();
    const dbAdmin = this.db.findAdminByEmail(normalized);
    if (dbAdmin && dbAdmin.is_active) {
      const record = this.db.getAdminRecord(dbAdmin.id)!;
      return {
        id: record.id,
        email: record.email,
        name: record.name,
        role: record.role,
        permissions: record.permissions,
        authMethod: 'firebase_google',
      };
    }

    if (this.googleAdminAllowlist.has(normalized)) {
      return {
        id: uid,
        email: normalized,
        name: 'Primary Super Admin',
        role: 'super_admin',
        permissions: [...ALL_ADMIN_PERMISSIONS],
        authMethod: 'firebase_google',
      };
    }
    return null;
  }

  public logoutCurrentSession(sessionId: string | undefined, actorEmail: string, adminId: string | null, ip: string): void {
    if (sessionId) {
      this.db.revokeSessionById(sessionId);
    }
    this.db.insertAuditLog({
      adminId,
      actorEmail,
      action: 'ADMIN_LOGOUT',
      target: sessionId ?? 'session',
      details: 'Administrator signed out of current session.',
      ipAddress: ip,
    });
  }

  public logoutAllSessions(adminId: string, actorEmail: string, ip: string): number {
    const count = this.db.revokeAllSessionsForAdmin(adminId);
    this.db.insertAuditLog({
      adminId,
      actorEmail,
      action: 'ADMIN_LOGOUT_ALL_SESSIONS',
      target: adminId,
      details: `Revoked ${count} active administrator session(s).`,
      ipAddress: ip,
    });
    return count;
  }

  public requestPasswordReset(email: string, ipAddress: string): {
    accepted: boolean;
    message: string;
    issuedTokenForInternalTest?: string;
  } {
    const cleanEmail = email.trim().toLowerCase();
    const adminRow = validateEmailFormat(cleanEmail) ? this.db.findAdminByEmail(cleanEmail) : null;
    if (adminRow && adminRow.is_active) {
      const rawToken = crypto.randomBytes(24).toString('base64url');
      const tokenHash = sha256Hex(rawToken);
      const expiresAt = new Date(Date.now() + RESET_TOKEN_MINUTES * 60_000).toISOString();
      this.db.createPasswordResetToken({
        id: `rst-${crypto.randomUUID()}`,
        adminId: adminRow.id,
        tokenHash,
        expiresAt,
      });
      this.db.insertAuditLog({
        adminId: adminRow.id,
        actorEmail: cleanEmail,
        action: 'PASSWORD_RESET_REQUESTED',
        target: adminRow.id,
        details: `Issued single-use password reset token (expires in ${RESET_TOKEN_MINUTES}m).`,
        ipAddress,
      });
      if (this.onResetTokenIssued) {
        this.onResetTokenIssued({ email: cleanEmail, resetToken: rawToken, expiresAt });
      } else {
        // Logged strictly to backend operator console; never leaked in unauthenticated HTTP response
        console.info(
          `[AdminAuth] Password reset token issued for ${cleanEmail} (valid ${RESET_TOKEN_MINUTES}m): ${rawToken}`
        );
      }
    }

    return {
      accepted: true,
      message:
        'If a matching active administrator account exists, a one-time reset token has been generated. Contact your Super Admin or check server operator logs.',
    };
  }

  public issueResetTokenBySuperAdmin(params: {
    actor: AuthenticatedAdminProfile;
    targetAdminId: string;
    ipAddress: string;
  }): { resetToken: string; expiresAt: string; targetEmail: string } {
    if (params.actor.role !== 'super_admin') {
      throw Object.assign(new Error('Only Super Admins can issue reset tokens.'), {
        statusCode: 403,
      });
    }
    const target = this.db.findAdminById(params.targetAdminId);
    if (!target) {
      throw Object.assign(new Error('Administrator account not found.'), { statusCode: 404 });
    }
    const rawToken = crypto.randomBytes(24).toString('base64url');
    const tokenHash = sha256Hex(rawToken);
    const expiresAt = new Date(Date.now() + RESET_TOKEN_MINUTES * 60_000).toISOString();
    this.db.createPasswordResetToken({
      id: `rst-${crypto.randomUUID()}`,
      adminId: target.id,
      tokenHash,
      expiresAt,
    });
    this.db.insertAuditLog({
      adminId: params.actor.id,
      actorEmail: params.actor.email,
      action: 'ADMIN_RESET_TOKEN_ISSUED',
      target: target.email,
      details: `Super Admin generated a 15-minute password reset token for ${target.email}.`,
      ipAddress: params.ipAddress,
    });
    return { resetToken: rawToken, expiresAt, targetEmail: target.email };
  }

  public async completePasswordReset(params: {
    token: string;
    newPassword: string;
    ipAddress: string;
  }): Promise<{ email: string }> {
    const rawToken = params.token.trim();
    if (!rawToken) {
      throw Object.assign(new Error('Reset token is required.'), { statusCode: 400 });
    }
    const pwErr = validatePasswordStrength(params.newPassword);
    if (pwErr) {
      throw Object.assign(new Error(pwErr), { statusCode: 400 });
    }

    const tokenHash = sha256Hex(rawToken);
    const row = this.db.findValidResetToken(tokenHash);
    if (!row) {
      throw Object.assign(new Error('Invalid or expired password reset token.'), {
        statusCode: 400,
      });
    }

    const admin = this.db.findAdminById(row.admin_id);
    if (!admin || !admin.is_active) {
      throw Object.assign(new Error('Target administrator account is unavailable.'), {
        statusCode: 400,
      });
    }

    const newHash = await hashPassword(params.newPassword);
    this.db.updateAdminPassword(admin.id, newHash);
    this.db.markResetTokenUsed(row.id);

    this.db.insertAuditLog({
      adminId: admin.id,
      actorEmail: admin.email,
      action: 'PASSWORD_RESET_COMPLETED',
      target: admin.id,
      details: 'Password reset completed and all prior sessions invalidated.',
      ipAddress: params.ipAddress,
    });

    return { email: admin.email };
  }

  public async createAdminAccount(params: {
    actor: AuthenticatedAdminProfile;
    email: string;
    name: string;
    password: string;
    role: AdminRoleId;
    permissions?: AdminPermissionKey[];
    ipAddress: string;
  }): Promise<AdminAccountRecord> {
    if (params.actor.role !== 'super_admin') {
      throw Object.assign(new Error('Only Super Admins can create administrator accounts.'), {
        statusCode: 403,
      });
    }
    const cleanEmail = params.email.trim().toLowerCase();
    const cleanName = params.name.trim();
    if (!validateEmailFormat(cleanEmail) || cleanName.length < 2) {
      throw Object.assign(new Error('Valid email and display name (min 2 chars) are required.'), {
        statusCode: 400,
      });
    }
    if (this.db.findAdminByEmail(cleanEmail)) {
      throw Object.assign(new Error('An administrator account with this email already exists.'), {
        statusCode: 409,
      });
    }
    const pwErr = validatePasswordStrength(params.password);
    if (pwErr) {
      throw Object.assign(new Error(pwErr), { statusCode: 400 });
    }

    const roleId: AdminRoleId = params.role === 'super_admin' ? 'super_admin' : 'admin';
    const permissions =
      roleId === 'super_admin'
        ? [...ALL_ADMIN_PERMISSIONS]
        : (params.permissions?.filter((k) => ALL_ADMIN_PERMISSIONS.includes(k)) ??
            [...STANDARD_ADMIN_DEFAULT_PERMISSIONS]).filter((k) => k !== 'manage_admins');

    const passwordHash = await hashPassword(params.password);
    const id = `adm-${crypto.randomUUID()}`;
    const created = this.db.createAdmin({
      id,
      email: cleanEmail,
      name: cleanName,
      passwordHash,
      roleId,
      permissions,
      grantedBy: this.db.findAdminById(params.actor.id) ? params.actor.id : null,
    });

    this.db.insertAuditLog({
      adminId: this.db.findAdminById(params.actor.id) ? params.actor.id : null,
      actorEmail: params.actor.email,
      action: 'ADMIN_ACCOUNT_CREATED',
      target: created.email,
      details: `Created ${created.role} account with ${created.permissions.length} permissions.`,
      ipAddress: params.ipAddress,
    });

    return created;
  }

  public updateAdminAccount(params: {
    actor: AuthenticatedAdminProfile;
    targetAdminId: string;
    role: AdminRoleId;
    permissions: AdminPermissionKey[];
    isActive: boolean;
    unlockAccount?: boolean;
    ipAddress: string;
  }): AdminAccountRecord {
    if (params.actor.role !== 'super_admin') {
      throw Object.assign(new Error('Only Super Admins can modify administrator roles or permissions.'), {
        statusCode: 403,
      });
    }
    const target = this.db.findAdminById(params.targetAdminId);
    if (!target) {
      throw Object.assign(new Error('Administrator account not found.'), { statusCode: 404 });
    }

    // Never allow an administrator to promote themselves (even redundant guard)
    if (params.actor.id === target.id && target.role_id !== 'super_admin' && params.role === 'super_admin') {
      throw Object.assign(new Error('Administrators cannot promote themselves to Super Admin.'), {
        statusCode: 403,
      });
    }

    const nextRole: AdminRoleId = params.role === 'super_admin' ? 'super_admin' : 'admin';
    // Protect the last active Super Admin account from demotion or deactivation
    if (
      target.role_id === 'super_admin' &&
      (nextRole !== 'super_admin' || !params.isActive)
    ) {
      const remainingSuperAdmins = this.db.getActiveSuperAdminCount(target.id);
      if (remainingSuperAdmins < 1) {
        throw Object.assign(
          new Error('Cannot demote or deactivate the last active Super Admin account.'),
          { statusCode: 400 }
        );
      }
    }

    if (params.unlockAccount) {
      this.db.unlockAdmin(target.id);
    }

    const filteredPermissions =
      nextRole === 'super_admin'
        ? [...ALL_ADMIN_PERMISSIONS]
        : params.permissions.filter((k) => ALL_ADMIN_PERMISSIONS.includes(k) && k !== 'manage_admins');

    const updated = this.db.updateAdminRoleAndPermissions({
      adminId: target.id,
      roleId: nextRole,
      permissions: filteredPermissions,
      isActive: params.isActive,
      grantedBy: this.db.findAdminById(params.actor.id) ? params.actor.id : null,
    })!;

    this.db.insertAuditLog({
      adminId: this.db.findAdminById(params.actor.id) ? params.actor.id : null,
      actorEmail: params.actor.email,
      action: 'ADMIN_PERMISSION_UPDATED',
      target: updated.email,
      details: `role=${updated.role}, active=${updated.isActive}, perms=${updated.permissions.length}`,
      ipAddress: params.ipAddress,
    });

    return updated;
  }

  public deleteAdminAccount(params: {
    actor: AuthenticatedAdminProfile;
    targetAdminId: string;
    ipAddress: string;
  }): void {
    if (params.actor.role !== 'super_admin') {
      throw Object.assign(new Error('Only Super Admins can delete administrator accounts.'), {
        statusCode: 403,
      });
    }
    const target = this.db.findAdminById(params.targetAdminId);
    if (!target) {
      throw Object.assign(new Error('Administrator account not found.'), { statusCode: 404 });
    }
    if (params.actor.id === target.id) {
      throw Object.assign(new Error('You cannot delete your own active session account.'), {
        statusCode: 400,
      });
    }
    if (target.role_id === 'super_admin' && this.db.getActiveSuperAdminCount(target.id) < 1) {
      throw Object.assign(new Error('Cannot delete the last active Super Admin account.'), {
        statusCode: 400,
      });
    }

    this.db.deleteAdmin(target.id);
    this.db.insertAuditLog({
      adminId: this.db.findAdminById(params.actor.id) ? params.actor.id : null,
      actorEmail: params.actor.email,
      action: 'ADMIN_ACCOUNT_DELETED',
      target: target.email,
      details: `Deleted ${target.role_id} account ${target.email}.`,
      ipAddress: params.ipAddress,
    });
  }

  public hasPermission(profile: AuthenticatedAdminProfile, permission: AdminPermissionKey): boolean {
    if (profile.role === 'super_admin') return true;
    return profile.permissions.includes(permission);
  }

  public listSessions(adminId: string, currentSessionId?: string): AdminSessionRecord[] {
    return this.db.listSessionsForAdmin(adminId, currentSessionId);
  }
}
