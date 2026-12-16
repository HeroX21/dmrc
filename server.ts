import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeApp as initAdminApp, getApps as getAdminApps } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };
import { getInitialNetworkDataset } from './src/data/dmrcNetwork.ts';
import { DEFAULT_APP_SETTINGS } from './src/data/ncrDestinations.ts';
import { buildMetroNetworkDatabase } from './src/data/metroDatabase.ts';
import {
  ADMIN_ROLE_DEFINITIONS,
  ALL_ADMIN_PERMISSIONS,
  AdminDatabase,
} from './src/server/adminDb.ts';
import {
  AdminAuthService,
  type AdminAuthOptions,
  SESSION_COOKIE_NAME,
  buildClearSessionCookies,
  buildSessionSetCookies,
  parseCookies,
  timingSafeEqualString,
} from './src/server/adminAuthService.ts';
import { calculateFare } from './src/shared/fareEngine.ts';
import { planDoorToDoorJourneys } from './src/shared/multimodalEngine.ts';
import { validateMetroNetworkDatabase } from './src/shared/networkValidator.ts';
import { findMetroRoutes } from './src/shared/routeEngine.ts';
import { findNearestStations, searchStations } from './src/shared/searchEngine.ts';
import {
  ALLOWED_SYNC_INTERVALS,
  DEFAULT_SYNC_INTERVAL_MINUTES,
  MetroAutoSyncEngine,
  isAllowedSyncInterval,
} from './src/server/autoSyncEngine.ts';
import { enrichOptionsWithOsrm } from './src/server/osrmService.ts';
import { reverseGeocodePlace, searchPlacesHybrid } from './src/server/placesService.ts';
import type {
  AdminPermissionKey,
  AdminRoleId,
  AppSettings,
  AuthenticatedAdminProfile,
  DestinationCategory,
  FareConfig,
  MetroLine,
  MetroStation,
  NetworkDataset,
  PlaceLocation,
  ServiceAlert,
  StationClosureRule,
  UpdateEntityType,
} from './src/shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

if (getAdminApps().length === 0) {
  initAdminApp({
    projectId: firebaseConfig.projectId,
  });
}

const adminAuth = getAdminAuth();
const ADMIN_ALLOWLIST = new Set(
  (process.env.ADMIN_EMAILS || 'abhishek.gh2001@gmail.com,admin@dmetronav.com')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
);

export interface AppServerOptions {
  dbPath?: string;
  progressiveDelayFn?: (ms: number) => Promise<void>;
  onResetTokenIssued?: AdminAuthOptions['onResetTokenIssued'];
}

function mergeAppSettings(base: AppSettings, persisted: Partial<AppSettings> | null): AppSettings {
  if (!persisted) return base;
  return {
    ...base,
    ...persisted,
    homepageSections: {
      ...base.homepageSections,
      ...(persisted.homepageSections ?? {}),
    },
    features: {
      ...base.features,
      ...(persisted.features ?? {}),
    },
    mapDefaults: {
      ...base.mapDefaults,
      ...(persisted.mapDefaults ?? {}),
    },
    journeyTimeConfig: {
      ...base.journeyTimeConfig,
      ...(persisted.journeyTimeConfig ?? {}),
    },
    routePreferences: {
      ...base.routePreferences,
      ...(persisted.routePreferences ?? {}),
    },
    apiIntegrations: {
      ...base.apiIntegrations,
      ...(persisted.apiIntegrations ?? {}),
      osmOsrmEnabled: true,
    },
    announcement: {
      ...base.announcement,
      ...(persisted.announcement ?? {}),
    },
    maintenanceMode: {
      ...base.maintenanceMode,
      ...(persisted.maintenanceMode ?? {}),
    },
  };
}

export function createAppServer(options: AppServerOptions = {}) {
  const adminDb = new AdminDatabase(options.dbPath);
  const adminAuthService = new AdminAuthService(adminDb, {
    googleAdminAllowlist: ADMIN_ALLOWLIST,
    progressiveDelayFn: options.progressiveDelayFn,
    onResetTokenIssued: options.onResetTokenIssued,
  });
  if (process.env.NODE_ENV !== 'test') {
    adminAuthService.seedBootstrapSync('admin@dmetronav.com', 'Dmetronavadmin@20012', 'System Super Admin');
  }
  void adminAuthService.seedOptionalBootstrapEnv().catch((err) => {
    console.error('Optional admin bootstrap env seed error:', err);
  });

  // Authoritative in-memory operational mirror (seeded from verified DMRC dataset)
  let networkState: NetworkDataset = getInitialNetworkDataset();
  const baseDefaultSettings: AppSettings = {
    ...DEFAULT_APP_SETTINGS,
    apiIntegrations: {
      ...DEFAULT_APP_SETTINGS.apiIntegrations,
      osmOsrmEnabled: true,
    },
  };
  let appSettings: AppSettings = mergeAppSettings(baseDefaultSettings, adminDb.loadAppSettings());
  let closures: StationClosureRule[] = [];

  const autoSyncEngine = new MetroAutoSyncEngine(
    () => networkState,
    (next) => {
      networkState = next;
    },
    DEFAULT_SYNC_INTERVAL_MINUTES
  );

  function addAuditLog(
    actorEmail: string,
    action: string,
    target: string,
    details: string,
    adminId?: string | null,
    ipAddress?: string
  ) {
    adminDb.insertAuditLog({
      adminId: adminId ?? null,
      actorEmail,
      action,
      target,
      details,
      ipAddress: ipAddress ?? '',
    });
  }

  function getClientIp(req: express.Request): string {
    const fwd = req.headers['x-forwarded-for'];
    if (typeof fwd === 'string' && fwd.trim()) {
      return fwd.split(',')[0].trim();
    }
    return req.ip || req.socket.remoteAddress || 'local';
  }

  function getUserAgent(req: express.Request): string {
    return typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : '';
  }

  function isHttpsRequest(req: express.Request): boolean {
    const xfProto = typeof req.headers['x-forwarded-proto'] === 'string' ? req.headers['x-forwarded-proto'] : '';
    return req.secure || xfProto.split(',')[0].trim().toLowerCase() === 'https';
  }

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  // Baseline security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'geolocation=(self)');
    next();
  });

  // Rate limiters: strict auth limiter + general API limiter
  const rateBuckets = new Map<string, { count: number; resetAt: number }>();
  const authRateBuckets = new Map<string, { count: number; resetAt: number }>();

  app.use('/api/admin/auth', (req, res, next) => {
    if (
      req.method === 'POST' &&
      ['/login', '/bootstrap', '/forgot-password', '/reset-password'].includes(req.path)
    ) {
      const ip = getClientIp(req);
      const key = `${ip}:${req.path}`;
      const now = Date.now();
      const bucket = authRateBuckets.get(key);
      if (!bucket || bucket.resetAt <= now) {
        authRateBuckets.set(key, { count: 1, resetAt: now + 15 * 60_000 });
        next();
        return;
      }
      bucket.count += 1;
      if (bucket.count > 30) {
        res.status(429).json({
          error: 'Too many authentication attempts from this IP. Please try again later.',
        });
        return;
      }
    }
    next();
  });

  app.use('/api', (req, res, next) => {
    const ip = getClientIp(req);
    const isAdminRoute = req.path.startsWith('/admin');
    const limit = isAdminRoute ? 180 : 300;
    const now = Date.now();
    const bucketKey = `${ip}:${isAdminRoute ? 'admin' : 'pub'}`;
    const bucket = rateBuckets.get(bucketKey);
    if (!bucket || bucket.resetAt <= now) {
      rateBuckets.set(bucketKey, {
        count: 1,
        resetAt: now + 60_000,
      });
      next();
      return;
    }
    bucket.count += 1;
    if (bucket.count > limit) {
      res.status(429).json({ error: 'Too many requests. Please slow down briefly.' });
      return;
    }
    next();
  });

  interface AuthedRequest extends express.Request {
    admin?: AuthenticatedAdminProfile;
    user?: {
      uid: string;
      email: string;
      email_verified: boolean;
    };
  }

  function isOriginAllowedForCookie(req: express.Request): boolean {
    const origin = req.headers.origin;
    if (!origin) return true;
    try {
      const originHost = new URL(origin).host.toLowerCase();
      const rawHost =
        (typeof req.headers['x-forwarded-host'] === 'string' && req.headers['x-forwarded-host']) ||
        req.headers.host ||
        '';
      const expectedHost = rawHost.split(',')[0].trim().toLowerCase();
      if (!expectedHost) return true;
      return originHost === expectedHost;
    } catch {
      return false;
    }
  }

  async function resolveRequestAdmin(
    req: express.Request
  ): Promise<{ profile: AuthenticatedAdminProfile; viaCookie: boolean; csrfValid: boolean } | null> {
    const cookies = parseCookies(req.headers.cookie);
    const rawSessionCookie = cookies[SESSION_COOKIE_NAME];
    if (rawSessionCookie) {
      const sessionAuth = adminAuthService.authenticateSessionToken(rawSessionCookie);
      if (sessionAuth) {
        const headerCsrf =
          typeof req.headers['x-csrf-token'] === 'string' ? req.headers['x-csrf-token'].trim() : '';
        const csrfMatches =
          headerCsrf.length > 0 && timingSafeEqualString(headerCsrf, sessionAuth.csrfToken);
        const originOk = isOriginAllowedForCookie(req);
        return {
          profile: sessionAuth.profile,
          viaCookie: true,
          csrfValid: csrfMatches && originOk,
        };
      }
    }

    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      if (!token) return null;
      try {
        const decoded = await adminAuth.verifyIdToken(token);
        const email = decoded.email?.toLowerCase() ?? '';
        if (!decoded.email_verified) return null;
        const profile = adminAuthService.resolveGoogleAdminProfile(decoded.uid, email);
        if (!profile) return null;
        return { profile, viaCookie: false, csrfValid: true };
      } catch {
        return null;
      }
    }

    return null;
  }

  async function requireAdmin(
    req: AuthedRequest,
    res: express.Response,
    next: express.NextFunction
  ) {
    const resolved = await resolveRequestAdmin(req);
    if (!resolved) {
      res.status(401).json({ error: 'Administrator authentication required.' });
      return;
    }
    const isMutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase());
    if (resolved.viaCookie && isMutation && !resolved.csrfValid) {
      res.status(403).json({ error: 'Invalid or missing CSRF protection token.' });
      return;
    }
    req.admin = resolved.profile;
    req.user = {
      uid: resolved.profile.id,
      email: resolved.profile.email,
      email_verified: true,
    };
    next();
  }

  function requirePermission(permission: AdminPermissionKey): express.RequestHandler {
    return (req: AuthedRequest, res: express.Response, next: express.NextFunction) => {
      if (!req.admin) {
        res.status(401).json({ error: 'Administrator authentication required.' });
        return;
      }
      if (!adminAuthService.hasPermission(req.admin, permission)) {
        res.status(403).json({
          error: `Permission denied: "${permission}" capability is required for this action.`,
        });
        return;
      }
      next();
    };
  }

  // === Public Read & Routing Endpoints (Zero Auth Required) ===

  app.get('/api/health', (_req, res) => {
    const syncState = autoSyncEngine.getState();
    res.json({
      status: 'ok',
      stationsCount: networkState.stations.length,
      linesCount: networkState.lines.length,
      networkVersion: syncState.currentVersionNumber,
      lastSyncedAt: networkState.lastSyncedAt,
    });
  });

  app.get('/api/settings', (_req, res) => {
    res.json({
      settings: appSettings,
      closures: closures.filter((c) => c.active),
      networkVersion: autoSyncEngine.getState().currentVersionNumber,
    });
  });

  app.get('/api/network', (_req, res) => {
    res.json({
      ...networkState,
      closures: closures.filter((c) => c.active),
      networkVersion: autoSyncEngine.getState().currentVersionNumber,
    });
  });

  app.get('/api/database', (_req, res) => {
    const db = buildMetroNetworkDatabase(networkState);
    res.json(db);
  });

  app.get('/api/validate', (_req, res) => {
    const db = buildMetroNetworkDatabase(networkState);
    const validation = validateMetroNetworkDatabase(db);
    res.json(validation);
  });

  app.get('/api/stations/search', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const limitRaw = Number(req.query.limit ?? 15);
    const limit = Number.isFinite(limitRaw) ? Math.min(50, Math.max(1, limitRaw)) : 15;
    const results = searchStations(q, networkState.stations, networkState.lines, limit);
    res.json({ results });
  });

  app.get('/api/stations/nearby', (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      res.status(400).json({ error: 'Valid numeric lat and lng query parameters are required.' });
      return;
    }
    const results = findNearestStations(lat, lng, networkState.stations, 6);
    res.json({ results });
  });

  app.get('/api/places/search', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 120) : '';
    const category =
      typeof req.query.category === 'string'
        ? (req.query.category as DestinationCategory | 'all')
        : 'all';
    const limitRaw = Number(req.query.limit ?? 12);
    const limit = Number.isFinite(limitRaw) ? Math.min(30, Math.max(1, limitRaw)) : 12;

    const results = await searchPlacesHybrid({
      query: q,
      stations: networkState.stations,
      lines: networkState.lines,
      category,
      nominatimEnabled: appSettings.apiIntegrations.osmNominatimEnabled,
      limit,
    });
    res.json({ results });
  });

  app.get('/api/places/geocode', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 140) : '';
    if (!q.trim()) {
      res.status(400).json({ error: 'Query parameter q is required.' });
      return;
    }
    const results = await searchPlacesHybrid({
      query: q,
      stations: networkState.stations,
      lines: networkState.lines,
      nominatimEnabled: appSettings.apiIntegrations.osmNominatimEnabled,
      limit: 5,
    });
    res.json({ results });
  });

  app.get('/api/places/reverse', async (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      res.status(400).json({ error: 'Valid numeric lat and lng query parameters are required.' });
      return;
    }
    const place = await reverseGeocodePlace(lat, lng);
    res.json({ place });
  });

  app.post('/api/route', (req, res) => {
    const { fromStationId, toStationId, isHoliday } = req.body ?? {};
    const closedStationIds = new Set(
      closures.filter((c) => c.active && c.targetType === 'station').map((c) => c.targetId)
    );
    const closedLineIds = new Set(
      closures.filter((c) => c.active && c.targetType === 'line').map((c) => c.targetId)
    );
    const stationsFiltered = networkState.stations.map((s) =>
      closedStationIds.has(s.id) ? { ...s, operationalStatus: 'maintenance' as const } : s
    );
    const linesFiltered = networkState.lines.map((l) =>
      closedLineIds.has(l.id) ? { ...l, status: 'maintenance' as const } : l
    );

    const result = findMetroRoutes(
      String(fromStationId ?? ''),
      String(toStationId ?? ''),
      stationsFiltered,
      linesFiltered,
      networkState.fareConfig,
      { isHoliday: Boolean(isHoliday), journeyTimeConfig: appSettings.journeyTimeConfig }
    );
    if (result.error) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  });

  app.post('/api/multimodal-route', async (req, res) => {
    const { origin, destination, isHoliday } = req.body ?? {};
    if (
      !origin ||
      !destination ||
      !Number.isFinite(Number(origin.lat)) ||
      !Number.isFinite(Number(origin.lng)) ||
      !Number.isFinite(Number(destination.lat)) ||
      !Number.isFinite(Number(destination.lng))
    ) {
      res.status(400).json({ error: 'Valid origin and destination locations with coordinates are required.' });
      return;
    }

    const result = planDoorToDoorJourneys({
      origin: origin as PlaceLocation,
      destination: destination as PlaceLocation,
      stations: networkState.stations,
      lines: networkState.lines,
      fareConfig: networkState.fareConfig,
      closures,
      isHoliday: Boolean(isHoliday),
    });

    if (result.error && result.options.length === 0) {
      res.status(400).json(result);
      return;
    }

    const enrichedOptions = await enrichOptionsWithOsrm(
      result.options,
      appSettings.apiIntegrations.osmOsrmEnabled
    );

    res.json({
      ...result,
      options: enrichedOptions,
    });
  });

  app.post('/api/fare', (req, res) => {
    const { fromStationId, toStationId, isHoliday } = req.body ?? {};
    const result = findMetroRoutes(
      String(fromStationId ?? ''),
      String(toStationId ?? ''),
      networkState.stations,
      networkState.lines,
      networkState.fareConfig,
      { isHoliday: Boolean(isHoliday) }
    );
    if (result.error || result.routes.length === 0) {
      res.status(400).json({ error: result.error ?? 'Unable to calculate fare.' });
      return;
    }
    const primary = result.routes[0];
    const fare = calculateFare(
      primary.totalDistanceKm,
      primary.segments.map((s) => s.lineId),
      networkState.fareConfig,
      { isHoliday: Boolean(isHoliday) }
    );
    res.json({
      fare,
      routeSummary: {
        totalStations: primary.totalStations,
        totalMinutes: primary.totalMinutes,
        interchangeCount: primary.interchangeCount,
        lines: primary.segments.map((s) => s.lineName),
      },
    });
  });

  // === Admin Authentication Endpoints (Separated from Public Commuters) ===

  app.get('/api/admin/auth/status', (_req, res) => {
    res.json(adminAuthService.getAuthStatus());
  });

  app.get('/api/admin/auth/me', async (req, res) => {
    const resolved = await resolveRequestAdmin(req);
    if (!resolved) {
      res.json({ authenticated: false, profile: null });
      return;
    }
    res.json({ authenticated: true, profile: resolved.profile });
  });

  app.post('/api/admin/auth/bootstrap', async (req, res) => {
    try {
      const { email, name, password } = req.body ?? {};
      const session = await adminAuthService.bootstrapFirstSuperAdmin({
        email: String(email ?? ''),
        name: String(name ?? ''),
        password: String(password ?? ''),
        ipAddress: getClientIp(req),
        userAgent: getUserAgent(req),
      });
      res.setHeader(
        'Set-Cookie',
        buildSessionSetCookies(
          session.rawSessionToken,
          session.csrfToken,
          session.rememberMe,
          isHttpsRequest(req)
        )
      );
      res.status(201).json({ profile: session.profile, csrfToken: session.csrfToken });
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode ?? 400;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Bootstrap failed.' });
    }
  });

  app.post('/api/admin/auth/login', async (req, res) => {
    try {
      const { email, password, rememberMe } = req.body ?? {};
      const session = await adminAuthService.loginWithPassword({
        email: String(email ?? ''),
        password: String(password ?? ''),
        rememberMe: Boolean(rememberMe),
        ipAddress: getClientIp(req),
        userAgent: getUserAgent(req),
      });
      res.setHeader(
        'Set-Cookie',
        buildSessionSetCookies(
          session.rawSessionToken,
          session.csrfToken,
          session.rememberMe,
          isHttpsRequest(req)
        )
      );
      res.json({ profile: session.profile, csrfToken: session.csrfToken });
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode ?? 401;
      res.status(status).json({ error: err instanceof Error ? err.message : 'Sign-in failed.' });
    }
  });

  app.post('/api/admin/auth/logout', requireAdmin, (req: AuthedRequest, res) => {
    adminAuthService.logoutCurrentSession(
      req.admin?.sessionId,
      req.admin!.email,
      req.admin!.authMethod === 'password' ? req.admin!.id : null,
      getClientIp(req)
    );
    res.setHeader('Set-Cookie', buildClearSessionCookies(isHttpsRequest(req)));
    res.json({ ok: true });
  });

  app.post('/api/admin/auth/logout-all', requireAdmin, (req: AuthedRequest, res) => {
    const revokedCount =
      req.admin!.authMethod === 'password'
        ? adminAuthService.logoutAllSessions(req.admin!.id, req.admin!.email, getClientIp(req))
        : 0;
    res.setHeader('Set-Cookie', buildClearSessionCookies(isHttpsRequest(req)));
    res.json({ ok: true, revokedCount });
  });

  app.post('/api/admin/auth/forgot-password', (req, res) => {
    const email = String(req.body?.email ?? '');
    const result = adminAuthService.requestPasswordReset(email, getClientIp(req));
    res.json(result);
  });

  app.post('/api/admin/auth/reset-password', async (req, res) => {
    try {
      const { token, newPassword } = req.body ?? {};
      const result = await adminAuthService.completePasswordReset({
        token: String(token ?? ''),
        newPassword: String(newPassword ?? ''),
        ipAddress: getClientIp(req),
      });
      res.setHeader('Set-Cookie', buildClearSessionCookies(isHttpsRequest(req)));
      res.json({ ok: true, email: result.email });
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode ?? 400;
      res
        .status(status)
        .json({ error: err instanceof Error ? err.message : 'Password reset failed.' });
    }
  });

  // === Administrator Management & Security Endpoints ===

  app.get('/api/admin/sessions', requireAdmin, (req: AuthedRequest, res) => {
    const sessions =
      req.admin!.authMethod === 'password'
        ? adminAuthService.listSessions(req.admin!.id, req.admin!.sessionId)
        : [];
    res.json({ sessions });
  });

  app.get(
    '/api/admin/users',
    requireAdmin,
    requirePermission('manage_admins'),
    (req: AuthedRequest, res) => {
      res.json({
        admins: adminDb.listAdmins(),
        roles: ADMIN_ROLE_DEFINITIONS,
        allPermissions: ALL_ADMIN_PERMISSIONS,
        mySessions:
          req.admin!.authMethod === 'password'
            ? adminAuthService.listSessions(req.admin!.id, req.admin!.sessionId)
            : [],
      });
    }
  );

  app.post(
    '/api/admin/users',
    requireAdmin,
    requirePermission('manage_admins'),
    async (req: AuthedRequest, res) => {
      try {
        const { email, name, password, role, permissions } = req.body ?? {};
        const created = await adminAuthService.createAdminAccount({
          actor: req.admin!,
          email: String(email ?? ''),
          name: String(name ?? ''),
          password: String(password ?? ''),
          role: (role === 'super_admin' ? 'super_admin' : 'admin') as AdminRoleId,
          permissions: Array.isArray(permissions) ? (permissions as AdminPermissionKey[]) : undefined,
          ipAddress: getClientIp(req),
        });
        res.status(201).json({ admin: created });
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode ?? 400;
        res
          .status(status)
          .json({ error: err instanceof Error ? err.message : 'Failed to create admin.' });
      }
    }
  );

  app.put(
    '/api/admin/users/:id',
    requireAdmin,
    requirePermission('manage_admins'),
    (req: AuthedRequest, res) => {
      try {
        const targetAdminId = String(req.params.id);
        const { role, permissions, isActive, unlockAccount } = req.body ?? {};
        const updated = adminAuthService.updateAdminAccount({
          actor: req.admin!,
          targetAdminId,
          role: (role === 'super_admin' ? 'super_admin' : 'admin') as AdminRoleId,
          permissions: Array.isArray(permissions) ? (permissions as AdminPermissionKey[]) : [],
          isActive: isActive !== false,
          unlockAccount: Boolean(unlockAccount),
          ipAddress: getClientIp(req),
        });
        res.json({ admin: updated });
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode ?? 400;
        res
          .status(status)
          .json({ error: err instanceof Error ? err.message : 'Failed to update admin.' });
      }
    }
  );

  app.post(
    '/api/admin/users/:id/reset-token',
    requireAdmin,
    requirePermission('manage_admins'),
    (req: AuthedRequest, res) => {
      try {
        const targetAdminId = String(req.params.id);
        const issued = adminAuthService.issueResetTokenBySuperAdmin({
          actor: req.admin!,
          targetAdminId,
          ipAddress: getClientIp(req),
        });
        res.json(issued);
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode ?? 400;
        res
          .status(status)
          .json({ error: err instanceof Error ? err.message : 'Failed to issue reset token.' });
      }
    }
  );

  app.post(
    '/api/admin/users/:id/revoke-sessions',
    requireAdmin,
    requirePermission('manage_admins'),
    (req: AuthedRequest, res) => {
      const targetAdminId = String(req.params.id);
      const target = adminDb.findAdminById(targetAdminId);
      if (!target) {
        res.status(404).json({ error: 'Administrator account not found.' });
        return;
      }
      const revokedCount = adminDb.revokeAllSessionsForAdmin(target.id);
      addAuditLog(
        req.admin!.email,
        'ADMIN_REVOKE_USER_SESSIONS',
        target.email,
        `Revoked ${revokedCount} active session(s) for ${target.email}.`,
        req.admin!.authMethod === 'password' ? req.admin!.id : null,
        getClientIp(req)
      );
      res.json({ revokedCount });
    }
  );

  app.delete(
    '/api/admin/users/:id',
    requireAdmin,
    requirePermission('manage_admins'),
    (req: AuthedRequest, res) => {
      try {
        adminAuthService.deleteAdminAccount({
          actor: req.admin!,
          targetAdminId: String(req.params.id),
          ipAddress: getClientIp(req),
        });
        res.json({ deleted: String(req.params.id) });
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode ?? 400;
        res
          .status(status)
          .json({ error: err instanceof Error ? err.message : 'Failed to delete admin.' });
      }
    }
  );

  // === Protected Operational Admin Endpoints (RBAC Enforced) ===

  app.get('/api/admin/overview', requireAdmin, (req: AuthedRequest, res) => {
    const canViewLogs = adminAuthService.hasPermission(req.admin!, 'view_audit_logs');
    const canManageAdmins = adminAuthService.hasPermission(req.admin!, 'manage_admins');

    res.json({
      adminProfile: req.admin,
      settings: appSettings,
      closures,
      auditLogs: canViewLogs ? adminDb.listAuditLogs(120) : [],
      autoSync: autoSyncEngine.getState(),
      roles: ADMIN_ROLE_DEFINITIONS,
      allPermissions: ALL_ADMIN_PERMISSIONS,
      admins: canManageAdmins ? adminDb.listAdmins() : [],
      mySessions:
        req.admin!.authMethod === 'password'
          ? adminAuthService.listSessions(req.admin!.id, req.admin!.sessionId)
          : [],
    });
  });

  app.get(
    '/api/admin/audit-logs',
    requireAdmin,
    requirePermission('view_audit_logs'),
    (req, res) => {
      const action = typeof req.query.action === 'string' && req.query.action !== 'all' ? req.query.action : undefined;
      const limit = Number(req.query.limit ?? 150);
      res.json({ logs: adminDb.listAuditLogs(limit, action) });
    }
  );

  app.put(
    '/api/admin/settings',
    requireAdmin,
    requirePermission('manage_app_settings'),
    (req: AuthedRequest, res) => {
      const body = (req.body ?? {}) as Partial<AppSettings>;
      if (body.appName !== undefined && String(body.appName).trim().length < 2) {
        res.status(400).json({ error: 'Application name must be at least 2 characters.' });
        return;
      }
      appSettings = mergeAppSettings(appSettings, {
        ...body,
        updatedAt: new Date().toISOString(),
      });
      const actorId = req.admin!.authMethod === 'password' ? req.admin!.id : null;
      adminDb.saveAppSettings(appSettings, actorId);
      addAuditLog(
        req.admin!.email,
        'UPDATE_APP_SETTINGS',
        'appSettings',
        `Updated configuration (${appSettings.appName})`,
        actorId,
        getClientIp(req)
      );
      res.json({ settings: appSettings });
    }
  );

  app.put(
    '/api/admin/branding',
    requireAdmin,
    requirePermission('manage_branding'),
    (req: AuthedRequest, res) => {
      const body = (req.body ?? {}) as Partial<AppSettings>;
      if (body.appName !== undefined && String(body.appName).trim().length < 2) {
        res.status(400).json({ error: 'Application name must be at least 2 characters.' });
        return;
      }
      appSettings = {
        ...appSettings,
        appName: body.appName !== undefined ? String(body.appName).trim() : appSettings.appName,
        tagline: body.tagline !== undefined ? String(body.tagline).trim() : appSettings.tagline,
        logoUrl: body.logoUrl !== undefined ? String(body.logoUrl).trim() : appSettings.logoUrl,
        faviconUrl: body.faviconUrl !== undefined ? String(body.faviconUrl).trim() : appSettings.faviconUrl,
        primaryColor: body.primaryColor ?? appSettings.primaryColor,
        secondaryColor: body.secondaryColor ?? appSettings.secondaryColor,
        lightBackgroundColor: body.lightBackgroundColor ?? appSettings.lightBackgroundColor,
        darkBackgroundColor: body.darkBackgroundColor ?? appSettings.darkBackgroundColor,
        fontFamily: body.fontFamily ?? appSettings.fontFamily,
        defaultTheme: body.defaultTheme ?? appSettings.defaultTheme,
        navStyle: body.navStyle ?? appSettings.navStyle,
        updatedAt: new Date().toISOString(),
      };
      const actorId = req.admin!.authMethod === 'password' ? req.admin!.id : null;
      adminDb.saveAppSettings(appSettings, actorId);
      addAuditLog(
        req.admin!.email,
        'UPDATE_BRANDING',
        'appBranding',
        `Updated branding & theme (${appSettings.appName})`,
        actorId,
        getClientIp(req)
      );
      res.json({ settings: appSettings });
    }
  );

  app.put(
    '/api/admin/map-config',
    requireAdmin,
    requirePermission('manage_map_config'),
    (req: AuthedRequest, res) => {
      const incoming = (req.body ?? {}) as Partial<AppSettings['mapDefaults']>;
      const zoom = Number(incoming.defaultZoom ?? appSettings.mapDefaults.defaultZoom);
      if (!Number.isFinite(zoom) || zoom < 9 || zoom > 17) {
        res.status(400).json({ error: 'Default map zoom must be between 9 and 17.' });
        return;
      }
      const allowedStyles = ['standard', 'voyager', 'dark_matter'] as const;
      const nextStyle =
        incoming.mapStyle && allowedStyles.includes(incoming.mapStyle)
          ? incoming.mapStyle
          : appSettings.mapDefaults.mapStyle;
      const nextMode =
        incoming.defaultMode === 'schematic' || incoming.defaultMode === 'geographic'
          ? incoming.defaultMode
          : appSettings.mapDefaults.defaultMode;

      appSettings = {
        ...appSettings,
        mapDefaults: {
          defaultMode: nextMode,
          mapStyle: nextStyle,
          defaultZoom: Math.round(zoom),
          showDestinationPins:
            incoming.showDestinationPins !== undefined
              ? Boolean(incoming.showDestinationPins)
              : appSettings.mapDefaults.showDestinationPins,
        },
        updatedAt: new Date().toISOString(),
      };
      const actorId = req.admin!.authMethod === 'password' ? req.admin!.id : null;
      adminDb.saveAppSettings(appSettings, actorId);
      addAuditLog(
        req.admin!.email,
        'UPDATE_MAP_CONFIG',
        'mapDefaults',
        `mode=${appSettings.mapDefaults.defaultMode}, style=${appSettings.mapDefaults.mapStyle}, zoom=${appSettings.mapDefaults.defaultZoom}`,
        actorId,
        getClientIp(req)
      );
      res.json({ settings: appSettings });
    }
  );

  app.put(
    '/api/admin/journey-time',
    requireAdmin,
    requirePermission('manage_journey_time'),
    (req: AuthedRequest, res) => {
      const incoming = (req.body ?? {}) as Partial<AppSettings['journeyTimeConfig']>;
      const trainSpeed = Number(
        incoming.averageTrainSpeedKmh ?? appSettings.journeyTimeConfig.averageTrainSpeedKmh
      );
      const dwellSec = Number(
        incoming.stationDwellSeconds ?? appSettings.journeyTimeConfig.stationDwellSeconds
      );
      const walkInterchangeMin = Number(
        incoming.defaultInterchangeWalkMinutes ??
          appSettings.journeyTimeConfig.defaultInterchangeWalkMinutes
      );
      const walkSpeed = Number(
        incoming.walkingSpeedKmh ?? appSettings.journeyTimeConfig.walkingSpeedKmh
      );

      if (
        !Number.isFinite(trainSpeed) ||
        trainSpeed < 20 ||
        trainSpeed > 90 ||
        !Number.isFinite(dwellSec) ||
        dwellSec < 10 ||
        dwellSec > 90 ||
        !Number.isFinite(walkInterchangeMin) ||
        walkInterchangeMin < 1 ||
        walkInterchangeMin > 20 ||
        !Number.isFinite(walkSpeed) ||
        walkSpeed < 2.5 ||
        walkSpeed > 7.5
      ) {
        res.status(400).json({ error: 'Journey time configuration values are out of safe bounds.' });
        return;
      }

      appSettings = {
        ...appSettings,
        journeyTimeConfig: {
          averageTrainSpeedKmh: trainSpeed,
          stationDwellSeconds: dwellSec,
          defaultInterchangeWalkMinutes: walkInterchangeMin,
          walkingSpeedKmh: walkSpeed,
        },
        updatedAt: new Date().toISOString(),
      };
      const actorId = req.admin!.authMethod === 'password' ? req.admin!.id : null;
      adminDb.saveAppSettings(appSettings, actorId);
      addAuditLog(
        req.admin!.email,
        'UPDATE_JOURNEY_TIME',
        'journeyTimeConfig',
        `speed=${trainSpeed}km/h, dwell=${dwellSec}s, interchange=${walkInterchangeMin}m`,
        actorId,
        getClientIp(req)
      );
      res.json({ settings: appSettings });
    }
  );

  app.put(
    '/api/admin/interchanges',
    requireAdmin,
    requirePermission('manage_interchanges'),
    (req: AuthedRequest, res) => {
      const { stationId, walkMinutes, lines: nextLines } = req.body ?? {};
      const stIdx = networkState.stations.findIndex((s) => s.id === String(stationId ?? ''));
      if (stIdx < 0) {
        res.status(404).json({ error: 'Station not found.' });
        return;
      }
      const parsedWalk = Number(walkMinutes ?? networkState.stations[stIdx].interchangeWalkMinutes ?? 4);
      if (!Number.isFinite(parsedWalk) || parsedWalk < 1 || parsedWalk > 20) {
        res.status(400).json({ error: 'Interchange walk duration must be between 1 and 20 minutes.' });
        return;
      }
      const existing = networkState.stations[stIdx];
      const updatedLines =
        Array.isArray(nextLines) && nextLines.length > 0 ? nextLines.map(String) : existing.lines;

      const updatedStation: MetroStation = {
        ...existing,
        lines: updatedLines,
        isInterchange: updatedLines.length > 1,
        interchangeWalkMinutes: Math.round(parsedWalk),
      };
      networkState.stations[stIdx] = updatedStation;
      networkState.lastSyncedAt = new Date().toISOString();
      autoSyncEngine.snapshotCurrentDataset(
        req.admin!.email,
        `Interchange updated: ${updatedStation.name}`
      );
      addAuditLog(
        req.admin!.email,
        'UPDATE_INTERCHANGE',
        updatedStation.id,
        `walk=${updatedStation.interchangeWalkMinutes}m, lines=${updatedStation.lines.join(',')}`,
        req.admin!.authMethod === 'password' ? req.admin!.id : null,
        getClientIp(req)
      );
      res.json({ station: updatedStation });
    }
  );

  app.post(
    '/api/admin/stations',
    requireAdmin,
    requirePermission('manage_stations'),
    (req: AuthedRequest, res) => {
      const body = req.body as Partial<MetroStation>;
      if (!body.id || !body.name || !body.lines?.length) {
        res.status(400).json({ error: 'Station id, name, and at least one line are required.' });
        return;
      }
      const existingIdx = networkState.stations.findIndex((s) => s.id === body.id);
      const stationRecord: MetroStation = {
        id: body.id,
        name: body.name,
        hindiName: body.hindiName || body.name,
        lines: body.lines,
        sequences:
          body.sequences && body.sequences.length > 0
            ? body.sequences
            : body.lines.map((lineId) => ({
                lineId,
                order: networkState.stations.filter((s) => s.lines.includes(lineId)).length,
              })),
        isInterchange: body.lines.length > 1,
        interchangeWalkMinutes: body.interchangeWalkMinutes ?? 4,
        lat: Number(body.lat ?? 28.6328),
        lng: Number(body.lng ?? 77.2197),
        schematicX: Number(body.schematicX ?? 760),
        schematicY: Number(body.schematicY ?? 530),
        firstTrain: body.firstTrain || '05:30',
        lastTrain: body.lastTrain || '23:15',
        accessibility:
          body.accessibility ||
          'Step-free elevator access, tactile guiding paths, and wheelchair assistance',
        facilities: body.facilities ?? ['Drinking Water', 'Restrooms', 'CISF Helpdesk'],
        parking: body.parking || 'Two-wheeler & Bicycle parking',
        nearbyLandmarks: body.nearbyLandmarks ?? [`${body.name} Vicinity`],
        feederBus: body.feederBus ?? ['DMRC Feeder Service'],
        aliases: body.aliases ?? [],
        layout: body.layout ?? 'Elevated',
        operationalStatus: body.operationalStatus ?? 'operational',
      };

      if (existingIdx >= 0) {
        networkState.stations[existingIdx] = {
          ...networkState.stations[existingIdx],
          ...stationRecord,
        };
      } else {
        networkState.stations.push(stationRecord);
      }
      networkState.lastSyncedAt = new Date().toISOString();
      autoSyncEngine.snapshotCurrentDataset(req.admin!.email, `Station saved: ${stationRecord.name}`);
      addAuditLog(
        req.admin!.email,
        'SAVE_STATION',
        stationRecord.id,
        `${stationRecord.name} (${stationRecord.lines.join(', ')})`,
        req.admin!.authMethod === 'password' ? req.admin!.id : null,
        getClientIp(req)
      );
      res.json({ station: stationRecord, totalStations: networkState.stations.length });
    }
  );

  app.post(
    '/api/admin/lines',
    requireAdmin,
    requirePermission('manage_lines'),
    (req: AuthedRequest, res) => {
      const body = req.body as Partial<MetroLine>;
      if (!body.id || !body.name || !body.color) {
        res.status(400).json({ error: 'Line id, name, and color are required.' });
        return;
      }
      const existingIdx = networkState.lines.findIndex((l) => l.id === body.id);
      const lineRecord: MetroLine = {
        id: body.id,
        code: body.code || body.id.slice(0, 2).toUpperCase(),
        name: body.name,
        hindiName: body.hindiName || body.name,
        color: body.color,
        textColor: body.textColor || '#FFFFFF',
        terminals: body.terminals ?? [body.name, body.name],
        operator: body.operator ?? 'DMRC',
        status: body.status ?? 'operational',
        frequencyPeakMin: Number(body.frequencyPeakMin ?? 5),
        frequencyOffPeakMin: Number(body.frequencyOffPeakMin ?? 8),
      };

      if (existingIdx >= 0) {
        networkState.lines[existingIdx] = { ...networkState.lines[existingIdx], ...lineRecord };
      } else {
        networkState.lines.push(lineRecord);
      }
      networkState.lastSyncedAt = new Date().toISOString();
      autoSyncEngine.snapshotCurrentDataset(req.admin!.email, `Line updated: ${lineRecord.name}`);
      addAuditLog(
        req.admin!.email,
        'SAVE_LINE',
        lineRecord.id,
        `${lineRecord.name} (${lineRecord.status})`,
        req.admin!.authMethod === 'password' ? req.admin!.id : null,
        getClientIp(req)
      );
      res.json({ line: lineRecord });
    }
  );

  app.put(
    '/api/admin/fare-rules',
    requireAdmin,
    requirePermission('manage_fares'),
    (req: AuthedRequest, res) => {
      const incoming = req.body as Partial<FareConfig>;
      if (!incoming.slabs || !Array.isArray(incoming.slabs) || incoming.slabs.length === 0) {
        res.status(400).json({ error: 'Valid fare slabs array is required.' });
        return;
      }
      networkState.fareConfig = {
        ...networkState.fareConfig,
        ...incoming,
        lastUpdated: new Date().toISOString().slice(0, 10),
      };
      networkState.lastSyncedAt = new Date().toISOString();
      autoSyncEngine.snapshotCurrentDataset(req.admin!.email, 'Fare slab rules updated');
      addAuditLog(
        req.admin!.email,
        'UPDATE_FARE_RULES',
        'fareConfig',
        `Updated ${incoming.slabs.length} slabs`,
        req.admin!.authMethod === 'password' ? req.admin!.id : null,
        getClientIp(req)
      );
      res.json({ fareConfig: networkState.fareConfig });
    }
  );

  app.post(
    '/api/admin/alerts',
    requireAdmin,
    requirePermission('manage_lines'),
    (req: AuthedRequest, res) => {
      const body = req.body as Partial<ServiceAlert>;
      if (!body.title || !body.message) {
        res.status(400).json({ error: 'Alert title and message are required.' });
        return;
      }
      const alert: ServiceAlert = {
        id: body.id || `alert-${Date.now()}`,
        lineId: body.lineId || 'all',
        severity: body.severity ?? 'advisory',
        title: body.title,
        message: body.message,
        active: body.active ?? true,
        updatedAt: new Date().toISOString(),
      };
      networkState.alerts.unshift(alert);
      networkState.lastSyncedAt = new Date().toISOString();
      addAuditLog(
        req.admin!.email,
        'PUBLISH_ALERT',
        alert.id,
        alert.title,
        req.admin!.authMethod === 'password' ? req.admin!.id : null,
        getClientIp(req)
      );
      res.json({ alert });
    }
  );

  app.delete(
    '/api/admin/alerts/:id',
    requireAdmin,
    requirePermission('manage_lines'),
    (req: AuthedRequest, res) => {
      const id = String(req.params.id);
      networkState.alerts = networkState.alerts.filter((a) => a.id !== id);
      networkState.lastSyncedAt = new Date().toISOString();
      addAuditLog(
        req.admin!.email,
        'DELETE_ALERT',
        id,
        'Removed service alert',
        req.admin!.authMethod === 'password' ? req.admin!.id : null,
        getClientIp(req)
      );
      res.json({ deleted: id });
    }
  );

  app.post(
    '/api/admin/closures',
    requireAdmin,
    requirePermission('manage_lines'),
    (req: AuthedRequest, res) => {
      const body = (req.body ?? {}) as Partial<StationClosureRule>;
      if (!body.targetId || !body.targetType || !body.reason) {
        res.status(400).json({ error: 'targetType, targetId, and reason are required.' });
        return;
      }
      const closure: StationClosureRule = {
        id: `closure-${Date.now()}`,
        targetType: body.targetType,
        targetId: body.targetId,
        targetName: body.targetName || body.targetId,
        reason: body.reason,
        active: true,
        updatedAt: new Date().toISOString(),
      };
      closures.unshift(closure);
      addAuditLog(
        req.admin!.email,
        'ADD_CLOSURE',
        closure.targetId,
        closure.reason,
        req.admin!.authMethod === 'password' ? req.admin!.id : null,
        getClientIp(req)
      );
      res.json({ closure, closures });
    }
  );

  app.delete(
    '/api/admin/closures/:id',
    requireAdmin,
    requirePermission('manage_lines'),
    (req: AuthedRequest, res) => {
      const id = String(req.params.id);
      closures = closures.filter((c) => c.id !== id);
      addAuditLog(
        req.admin!.email,
        'REMOVE_CLOSURE',
        id,
        'Lifted temporary closure',
        req.admin!.authMethod === 'password' ? req.admin!.id : null,
        getClientIp(req)
      );
      res.json({ deleted: id, closures });
    }
  );

  // === Metro Auto-Sync Engine Admin Endpoints ===

  app.post(
    '/api/admin/sync/run',
    requireAdmin,
    requirePermission('manage_sync'),
    async (req: AuthedRequest, res) => {
      const skipExternalFetch = Boolean(req.body?.skipExternalFetch);
      const job = await autoSyncEngine.runSync('manual', req.admin!.email, { skipExternalFetch });
      addAuditLog(
        req.admin!.email,
        'SYNC_NOW',
        job.id,
        `Checked ${job.sourcesChecked} sources (${job.sourcesHealthy} healthy, ${job.proposalsCreated} new proposals)`,
        req.admin!.authMethod === 'password' ? req.admin!.id : null,
        getClientIp(req)
      );
      res.json({ job, autoSync: autoSyncEngine.getState() });
    }
  );

  app.post(
    '/api/admin/sync/verify',
    requireAdmin,
    requirePermission('manage_sync'),
    (req: AuthedRequest, res) => {
      const verification = autoSyncEngine.verifyCurrentNetwork();
      addAuditLog(
        req.admin!.email,
        'VERIFY_NETWORK',
        'networkDatabase',
        verification.valid ? 'Integrity passed (0 errors)' : `${verification.errors.length} errors`,
        req.admin!.authMethod === 'password' ? req.admin!.id : null,
        getClientIp(req)
      );
      res.json({ verification, autoSync: autoSyncEngine.getState() });
    }
  );

  app.post(
    '/api/admin/sync/proposals',
    requireAdmin,
    requirePermission('manage_sync'),
    (req: AuthedRequest, res) => {
      const {
        title,
        summary,
        entityType,
        changeType,
        sourceId,
        operationalStatusFlag,
        previousValue,
        newValue,
      } = req.body ?? {};
      if (!title || !summary || !entityType || !newValue) {
        res.status(400).json({ error: 'title, summary, entityType, and newValue are required.' });
        return;
      }
      const proposal = autoSyncEngine.stageProposal({
        title: String(title),
        summary: String(summary),
        entityType: entityType as UpdateEntityType,
        changeType: changeType ?? 'update',
        sourceId,
        operationalStatusFlag,
        previousValue: previousValue ?? null,
        newValue,
      });
      addAuditLog(
        req.admin!.email,
        'STAGE_PROPOSAL',
        proposal.id,
        `${proposal.category}: ${proposal.title}`,
        req.admin!.authMethod === 'password' ? req.admin!.id : null,
        getClientIp(req)
      );
      res.json({ proposal, autoSync: autoSyncEngine.getState() });
    }
  );

  app.post(
    '/api/admin/sync/proposals/:id/approve',
    requireAdmin,
    requirePermission('manage_sync'),
    (req: AuthedRequest, res) => {
      const id = String(req.params.id);
      const result = autoSyncEngine.approveProposal(id, req.admin!.email);
      if (result.error) {
        res.status(400).json({ error: result.error });
        return;
      }
      addAuditLog(
        req.admin!.email,
        'APPROVE_SYNC_PROPOSAL',
        id,
        result.appliedToOperational
          ? `Applied operationally -> version ${result.version}`
          : `Approved (${result.proposal.category}; kept out of operational passenger routing)`,
        req.admin!.authMethod === 'password' ? req.admin!.id : null,
        getClientIp(req)
      );
      res.json({ ...result, autoSync: autoSyncEngine.getState(), network: networkState });
    }
  );

  app.post(
    '/api/admin/sync/proposals/:id/reject',
    requireAdmin,
    requirePermission('manage_sync'),
    (req: AuthedRequest, res) => {
      const id = String(req.params.id);
      const proposal = autoSyncEngine.rejectProposal(id, req.admin!.email);
      if (!proposal) {
        res.status(404).json({ error: 'Proposal not found.' });
        return;
      }
      addAuditLog(
        req.admin!.email,
        'REJECT_SYNC_PROPOSAL',
        id,
        proposal.title,
        req.admin!.authMethod === 'password' ? req.admin!.id : null,
        getClientIp(req)
      );
      res.json({ proposal, autoSync: autoSyncEngine.getState() });
    }
  );

  app.post(
    '/api/admin/sync/rollback/:versionId',
    requireAdmin,
    requirePermission('manage_sync'),
    (req: AuthedRequest, res) => {
      const versionId = String(req.params.versionId);
      const restored = autoSyncEngine.rollbackToVersion(versionId, req.admin!.email);
      if (!restored) {
        res.status(404).json({ error: 'Snapshot version not found.' });
        return;
      }
      addAuditLog(
        req.admin!.email,
        'ROLLBACK_VERSION',
        versionId,
        `Restored network version ${restored.restoredVersion}`,
        req.admin!.authMethod === 'password' ? req.admin!.id : null,
        getClientIp(req)
      );
      res.json({
        restoredVersion: restored.restoredVersion,
        autoSync: autoSyncEngine.getState(),
        network: networkState,
      });
    }
  );

  app.put(
    '/api/admin/sync/sources/:id',
    requireAdmin,
    requirePermission('manage_sync'),
    (req: AuthedRequest, res) => {
      const id = String(req.params.id);
      const updated = autoSyncEngine.toggleSource(id, Boolean(req.body?.enabled));
      if (!updated) {
        res.status(404).json({ error: 'Source adapter not found.' });
        return;
      }
      addAuditLog(
        req.admin!.email,
        'TOGGLE_SYNC_SOURCE',
        id,
        `enabled=${updated.enabled}`,
        req.admin!.authMethod === 'password' ? req.admin!.id : null,
        getClientIp(req)
      );
      res.json({ source: updated, autoSync: autoSyncEngine.getState() });
    }
  );

  app.put(
    '/api/admin/sync/schedule',
    requireAdmin,
    requirePermission('manage_sync'),
    (req: AuthedRequest, res) => {
      const minutes = Number(req.body?.syncIntervalMinutes ?? DEFAULT_SYNC_INTERVAL_MINUTES);
      if (!isAllowedSyncInterval(minutes)) {
        res.status(400).json({
          error: `Sync interval must be one of: ${ALLOWED_SYNC_INTERVALS.join(', ')} minutes.`,
        });
        return;
      }
      const safeMin = autoSyncEngine.setScheduleInterval(minutes);
      addAuditLog(
        req.admin!.email,
        'UPDATE_SYNC_SCHEDULE',
        'scheduler',
        `interval=${safeMin}m (${autoSyncEngine.getState().cronExpression})`,
        req.admin!.authMethod === 'password' ? req.admin!.id : null,
        getClientIp(req)
      );
      res.json({ syncIntervalMinutes: safeMin, autoSync: autoSyncEngine.getState() });
    }
  );

  // Protect legacy /admin paths (404) and deeper /control-panel/* subpaths when unauthenticated
  app.get('/admin', (_req, res) => {
    res.status(404).send('Not Found');
  });
  app.get('/admin/*', (_req, res) => {
    res.status(404).send('Not Found');
  });
  app.get('/control-panel/*', async (req, res, next) => {
    if (req.path === '/control-panel' || req.path === '/control-panel/') {
      next();
      return;
    }
    const resolved = await resolveRequestAdmin(req);
    if (!resolved) {
      res.status(403).send('Access Denied');
      return;
    }
    next();
  });

  return { app, autoSyncEngine, adminDb, adminAuthService };
}

async function startServer() {
  const PORT = Number(process.env.PORT ?? 3000);
  const { app, autoSyncEngine } = createAppServer();
  autoSyncEngine.startScheduler();

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Delhi Metro Navigator 2.0 server running at http://localhost:${PORT}`);
  });
}

const isEntrypoint =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isEntrypoint) {
  startServer();
}
