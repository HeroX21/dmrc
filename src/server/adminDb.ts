import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import type {
  AdminAccountRecord,
  AdminAuditLog,
  AdminPermissionKey,
  AdminRoleDefinition,
  AdminRoleId,
  AdminSessionRecord,
  AppSettings,
} from '../shared/types.ts';

export const ALL_ADMIN_PERMISSIONS: readonly AdminPermissionKey[] = [
  'manage_lines',
  'manage_stations',
  'manage_interchanges',
  'manage_fares',
  'manage_journey_time',
  'manage_sync',
  'manage_map_config',
  'manage_branding',
  'manage_app_settings',
  'manage_admins',
  'view_audit_logs',
];

export const STANDARD_ADMIN_DEFAULT_PERMISSIONS: readonly AdminPermissionKey[] = [
  'manage_lines',
  'manage_stations',
  'manage_interchanges',
  'manage_sync',
];

export const ADMIN_ROLE_DEFINITIONS: AdminRoleDefinition[] = [
  {
    id: 'super_admin',
    name: 'Super Admin',
    description:
      'Full system authority: administrator accounts, permissions, app configuration, branding, metro data, fares, sync, and audit logs.',
    defaultPermissions: [...ALL_ADMIN_PERMISSIONS],
  },
  {
    id: 'admin',
    name: 'Admin',
    description:
      'Operational administrator: permitted metro lines, stations, interchanges, manual synchronization, and operational statistics.',
    defaultPermissions: [...STANDARD_ADMIN_DEFAULT_PERMISSIONS],
  },
];

export interface AdminRow {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  role_id: AdminRoleId;
  is_active: number;
  failed_login_attempts: number;
  locked_until: string | null;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SessionRow {
  id: string;
  admin_id: string;
  token_hash: string;
  csrf_token: string;
  remember_me: number;
  user_agent: string;
  ip_address: string;
  expires_at: string;
  last_active_at: string;
  revoked_at: string | null;
  created_at: string;
}

export interface PasswordResetRow {
  id: string;
  admin_id: string;
  token_hash: string;
  expires_at: string;
  used_at: string | null;
  created_at: string;
}

export class AdminDatabase {
  public readonly db: DatabaseSync;

  constructor(dbPath: string = path.join(process.cwd(), '.data', 'admin-auth.db')) {
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA foreign_keys = ON;');
    if (dbPath !== ':memory:') {
      this.db.exec('PRAGMA journal_mode = WAL;');
    }
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS admin_roles (
        id TEXT PRIMARY KEY CHECK (id IN ('super_admin', 'admin')),
        name TEXT NOT NULL,
        description TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS admins (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        role_id TEXT NOT NULL REFERENCES admin_roles(id) ON UPDATE CASCADE,
        is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
        failed_login_attempts INTEGER NOT NULL DEFAULT 0 CHECK (failed_login_attempts >= 0),
        locked_until TEXT NULL,
        last_login_at TEXT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_admins_email ON admins(email);
      CREATE INDEX IF NOT EXISTS idx_admins_role ON admins(role_id, is_active);

      CREATE TABLE IF NOT EXISTS admin_permissions (
        id TEXT PRIMARY KEY,
        admin_id TEXT NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
        permission_key TEXT NOT NULL,
        granted_by TEXT NULL REFERENCES admins(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL,
        UNIQUE(admin_id, permission_key)
      );

      CREATE INDEX IF NOT EXISTS idx_admin_permissions_admin ON admin_permissions(admin_id);

      CREATE TABLE IF NOT EXISTS admin_sessions (
        id TEXT PRIMARY KEY,
        admin_id TEXT NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
        token_hash TEXT NOT NULL UNIQUE,
        csrf_token TEXT NOT NULL,
        remember_me INTEGER NOT NULL DEFAULT 0 CHECK (remember_me IN (0, 1)),
        user_agent TEXT NOT NULL DEFAULT '',
        ip_address TEXT NOT NULL DEFAULT '',
        expires_at TEXT NOT NULL,
        last_active_at TEXT NOT NULL,
        revoked_at TEXT NULL,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_admin_sessions_token ON admin_sessions(token_hash);
      CREATE INDEX IF NOT EXISTS idx_admin_sessions_admin ON admin_sessions(admin_id, revoked_at);

      CREATE TABLE IF NOT EXISTS password_reset_tokens (
        id TEXT PRIMARY KEY,
        admin_id TEXT NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
        token_hash TEXT NOT NULL UNIQUE,
        expires_at TEXT NOT NULL,
        used_at TEXT NULL,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_reset_tokens_hash ON password_reset_tokens(token_hash);
      CREATE INDEX IF NOT EXISTS idx_reset_tokens_admin ON password_reset_tokens(admin_id);

      CREATE TABLE IF NOT EXISTS admin_audit_logs (
        id TEXT PRIMARY KEY,
        admin_id TEXT NULL REFERENCES admins(id) ON DELETE SET NULL,
        actor_email TEXT NOT NULL,
        action TEXT NOT NULL,
        target TEXT NOT NULL,
        details TEXT NOT NULL,
        ip_address TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON admin_audit_logs(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON admin_audit_logs(action);

      CREATE TABLE IF NOT EXISTS app_settings (
        id TEXT PRIMARY KEY,
        settings_json TEXT NOT NULL,
        updated_by TEXT NULL REFERENCES admins(id) ON DELETE SET NULL,
        updated_at TEXT NOT NULL
      );
    `);

    const now = new Date().toISOString();
    const insertRole = this.db.prepare(
      'INSERT OR IGNORE INTO admin_roles (id, name, description, created_at) VALUES (?, ?, ?, ?)'
    );
    for (const role of ADMIN_ROLE_DEFINITIONS) {
      insertRole.run(role.id, role.name, role.description, now);
    }
  }

  public close(): void {
    this.db.close();
  }

  public getAdminCount(): number {
    const row = this.db.prepare('SELECT COUNT(*) AS cnt FROM admins').get() as { cnt: number };
    return Number(row?.cnt ?? 0);
  }

  public getActiveSuperAdminCount(excludeAdminId?: string): number {
    if (excludeAdminId) {
      const row = this.db
        .prepare(
          "SELECT COUNT(*) AS cnt FROM admins WHERE role_id = 'super_admin' AND is_active = 1 AND id != ?"
        )
        .get(excludeAdminId) as { cnt: number };
      return Number(row?.cnt ?? 0);
    }
    const row = this.db
      .prepare("SELECT COUNT(*) AS cnt FROM admins WHERE role_id = 'super_admin' AND is_active = 1")
      .get() as { cnt: number };
    return Number(row?.cnt ?? 0);
  }

  public findAdminByEmail(email: string): AdminRow | null {
    const normalized = email.trim().toLowerCase();
    const row = this.db
      .prepare('SELECT * FROM admins WHERE email = ?')
      .get(normalized) as AdminRow | undefined;
    return row ?? null;
  }

  public findAdminById(id: string): AdminRow | null {
    const row = this.db.prepare('SELECT * FROM admins WHERE id = ?').get(id) as AdminRow | undefined;
    return row ?? null;
  }

  public createAdmin(params: {
    id: string;
    email: string;
    name: string;
    passwordHash: string;
    roleId: AdminRoleId;
    permissions: AdminPermissionKey[];
    grantedBy: string | null;
  }): AdminAccountRecord {
    const now = new Date().toISOString();
    const cleanEmail = params.email.trim().toLowerCase();
    const cleanName = params.name.trim();

    this.db.exec('BEGIN');
    try {
      this.db
        .prepare(
          `INSERT INTO admins (id, email, name, password_hash, role_id, is_active, failed_login_attempts, locked_until, last_login_at, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 1, 0, NULL, NULL, ?, ?)`
        )
        .run(params.id, cleanEmail, cleanName, params.passwordHash, params.roleId, now, now);

      const permStmt = this.db.prepare(
        'INSERT OR IGNORE INTO admin_permissions (id, admin_id, permission_key, granted_by, created_at) VALUES (?, ?, ?, ?, ?)'
      );
      for (const key of params.permissions) {
        permStmt.run(`perm-${params.id}-${key}`, params.id, key, params.grantedBy, now);
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    return this.getAdminRecord(params.id)!;
  }

  public getPermissionsForAdmin(adminId: string, roleId: AdminRoleId): AdminPermissionKey[] {
    if (roleId === 'super_admin') {
      return [...ALL_ADMIN_PERMISSIONS];
    }
    const rows = this.db
      .prepare('SELECT permission_key FROM admin_permissions WHERE admin_id = ?')
      .all(adminId) as Array<{ permission_key: string }>;
    return rows
      .map((r) => r.permission_key as AdminPermissionKey)
      .filter((k) => ALL_ADMIN_PERMISSIONS.includes(k));
  }

  public getAdminRecord(adminId: string): AdminAccountRecord | null {
    const row = this.findAdminById(adminId);
    if (!row) return null;
    const nowIso = new Date().toISOString();
    const sessRow = this.db
      .prepare(
        'SELECT COUNT(*) AS cnt FROM admin_sessions WHERE admin_id = ? AND revoked_at IS NULL AND expires_at > ?'
      )
      .get(adminId, nowIso) as { cnt: number };

    return {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role_id,
      permissions: this.getPermissionsForAdmin(row.id, row.role_id),
      isActive: Boolean(row.is_active),
      failedLoginAttempts: row.failed_login_attempts,
      lockedUntil: row.locked_until,
      lastLoginAt: row.last_login_at,
      activeSessionsCount: Number(sessRow?.cnt ?? 0),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  public listAdmins(): AdminAccountRecord[] {
    const rows = this.db
      .prepare('SELECT id FROM admins ORDER BY created_at ASC')
      .all() as Array<{ id: string }>;
    return rows
      .map((r) => this.getAdminRecord(r.id))
      .filter((a): a is AdminAccountRecord => Boolean(a));
  }

  public updateAdminRoleAndPermissions(params: {
    adminId: string;
    roleId: AdminRoleId;
    permissions: AdminPermissionKey[];
    isActive: boolean;
    grantedBy: string | null;
  }): AdminAccountRecord | null {
    const now = new Date().toISOString();
    this.db.exec('BEGIN');
    try {
      this.db
        .prepare('UPDATE admins SET role_id = ?, is_active = ?, updated_at = ? WHERE id = ?')
        .run(params.roleId, params.isActive ? 1 : 0, now, params.adminId);

      this.db.prepare('DELETE FROM admin_permissions WHERE admin_id = ?').run(params.adminId);
      const effectivePerms =
        params.roleId === 'super_admin' ? ALL_ADMIN_PERMISSIONS : params.permissions;
      const permStmt = this.db.prepare(
        'INSERT OR IGNORE INTO admin_permissions (id, admin_id, permission_key, granted_by, created_at) VALUES (?, ?, ?, ?, ?)'
      );
      for (const key of effectivePerms) {
        if (ALL_ADMIN_PERMISSIONS.includes(key)) {
          permStmt.run(`perm-${params.adminId}-${key}`, params.adminId, key, params.grantedBy, now);
        }
      }

      if (!params.isActive) {
        this.db
          .prepare('UPDATE admin_sessions SET revoked_at = ? WHERE admin_id = ? AND revoked_at IS NULL')
          .run(now, params.adminId);
      }

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    return this.getAdminRecord(params.adminId);
  }

  public deleteAdmin(adminId: string): boolean {
    const res = this.db.prepare('DELETE FROM admins WHERE id = ?').run(adminId);
    return Number(res.changes ?? 0) > 0;
  }

  public recordFailedAttempt(adminId: string, maxAttempts: number, lockMinutes: number): {
    attempts: number;
    lockedUntil: string | null;
  } {
    const row = this.findAdminById(adminId);
    if (!row) return { attempts: 0, lockedUntil: null };
    const nextAttempts = row.failed_login_attempts + 1;
    const lockedUntil =
      nextAttempts >= maxAttempts
        ? new Date(Date.now() + lockMinutes * 60_000).toISOString()
        : row.locked_until;
    const now = new Date().toISOString();
    this.db
      .prepare(
        'UPDATE admins SET failed_login_attempts = ?, locked_until = ?, updated_at = ? WHERE id = ?'
      )
      .run(nextAttempts, lockedUntil, now, adminId);
    return { attempts: nextAttempts, lockedUntil };
  }

  public resetFailedAttemptsAndUpdateLogin(adminId: string): void {
    const now = new Date().toISOString();
    this.db
      .prepare(
        'UPDATE admins SET failed_login_attempts = 0, locked_until = NULL, last_login_at = ?, updated_at = ? WHERE id = ?'
      )
      .run(now, now, adminId);
  }

  public unlockAdmin(adminId: string): void {
    const now = new Date().toISOString();
    this.db
      .prepare(
        'UPDATE admins SET failed_login_attempts = 0, locked_until = NULL, updated_at = ? WHERE id = ?'
      )
      .run(now, adminId);
  }

  public updateAdminPassword(adminId: string, passwordHash: string): void {
    const now = new Date().toISOString();
    this.db.exec('BEGIN');
    try {
      this.db
        .prepare(
          'UPDATE admins SET password_hash = ?, failed_login_attempts = 0, locked_until = NULL, updated_at = ? WHERE id = ?'
        )
        .run(passwordHash, now, adminId);
      // Invalidate all existing sessions on password change/reset
      this.db
        .prepare('UPDATE admin_sessions SET revoked_at = ? WHERE admin_id = ? AND revoked_at IS NULL')
        .run(now, adminId);
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  public createSession(params: {
    id: string;
    adminId: string;
    tokenHash: string;
    csrfToken: string;
    rememberMe: boolean;
    userAgent: string;
    ipAddress: string;
    expiresAt: string;
  }): SessionRow {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO admin_sessions (id, admin_id, token_hash, csrf_token, remember_me, user_agent, ip_address, expires_at, last_active_at, revoked_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`
      )
      .run(
        params.id,
        params.adminId,
        params.tokenHash,
        params.csrfToken,
        params.rememberMe ? 1 : 0,
        params.userAgent.slice(0, 240),
        params.ipAddress.slice(0, 80),
        params.expiresAt,
        now,
        now
      );
    return this.findSessionByTokenHash(params.tokenHash)!;
  }

  public findSessionByTokenHash(tokenHash: string): SessionRow | null {
    const row = this.db
      .prepare('SELECT * FROM admin_sessions WHERE token_hash = ?')
      .get(tokenHash) as SessionRow | undefined;
    return row ?? null;
  }

  public touchSession(sessionId: string): void {
    const now = new Date().toISOString();
    this.db
      .prepare('UPDATE admin_sessions SET last_active_at = ? WHERE id = ?')
      .run(now, sessionId);
  }

  public revokeSessionById(sessionId: string): void {
    const now = new Date().toISOString();
    this.db
      .prepare('UPDATE admin_sessions SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL')
      .run(now, sessionId);
  }

  public revokeAllSessionsForAdmin(adminId: string): number {
    const now = new Date().toISOString();
    const res = this.db
      .prepare('UPDATE admin_sessions SET revoked_at = ? WHERE admin_id = ? AND revoked_at IS NULL')
      .run(now, adminId);
    return Number(res.changes ?? 0);
  }

  public listSessionsForAdmin(adminId: string, currentSessionId?: string): AdminSessionRecord[] {
    const nowIso = new Date().toISOString();
    const rows = this.db
      .prepare(
        'SELECT * FROM admin_sessions WHERE admin_id = ? AND revoked_at IS NULL AND expires_at > ? ORDER BY last_active_at DESC'
      )
      .all(adminId, nowIso) as unknown as SessionRow[];
    return rows.map((r) => ({
      id: r.id,
      adminId: r.admin_id,
      rememberMe: Boolean(r.remember_me),
      userAgent: r.user_agent,
      ipAddress: r.ip_address,
      expiresAt: r.expires_at,
      lastActiveAt: r.last_active_at,
      createdAt: r.created_at,
      isCurrent: currentSessionId ? r.id === currentSessionId : false,
    }));
  }

  public createPasswordResetToken(params: {
    id: string;
    adminId: string;
    tokenHash: string;
    expiresAt: string;
  }): void {
    const now = new Date().toISOString();
    this.db
      .prepare(
        'INSERT INTO password_reset_tokens (id, admin_id, token_hash, expires_at, used_at, created_at) VALUES (?, ?, ?, ?, NULL, ?)'
      )
      .run(params.id, params.adminId, params.tokenHash, params.expiresAt, now);
  }

  public findValidResetToken(tokenHash: string): PasswordResetRow | null {
    const nowIso = new Date().toISOString();
    const row = this.db
      .prepare(
        'SELECT * FROM password_reset_tokens WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?'
      )
      .get(tokenHash, nowIso) as PasswordResetRow | undefined;
    return row ?? null;
  }

  public markResetTokenUsed(resetId: string): void {
    const now = new Date().toISOString();
    this.db
      .prepare('UPDATE password_reset_tokens SET used_at = ? WHERE id = ?')
      .run(now, resetId);
  }

  public insertAuditLog(params: {
    adminId?: string | null;
    actorEmail: string;
    action: string;
    target: string;
    details: string;
    ipAddress?: string;
  }): AdminAuditLog {
    const id = `audit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const timestamp = new Date().toISOString();
    const safeAdminId =
      params.adminId && this.findAdminById(params.adminId) ? params.adminId : null;
    this.db
      .prepare(
        `INSERT INTO admin_audit_logs (id, admin_id, actor_email, action, target, details, ip_address, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        safeAdminId,
        params.actorEmail.slice(0, 160),
        params.action.slice(0, 80),
        params.target.slice(0, 120),
        params.details.slice(0, 400),
        (params.ipAddress ?? '').slice(0, 80),
        timestamp
      );
    return {
      id,
      actorEmail: params.actorEmail,
      action: params.action,
      target: params.target,
      details: params.details,
      timestamp,
    };
  }

  public listAuditLogs(limit = 120, actionFilter?: string): AdminAuditLog[] {
    const safeLimit = Math.min(300, Math.max(1, limit));
    const rows = actionFilter
      ? (this.db
          .prepare(
            'SELECT * FROM admin_audit_logs WHERE action = ? ORDER BY created_at DESC LIMIT ?'
          )
          .all(actionFilter, safeLimit) as Array<{
          id: string;
          actor_email: string;
          action: string;
          target: string;
          details: string;
          created_at: string;
        }>)
      : (this.db
          .prepare('SELECT * FROM admin_audit_logs ORDER BY created_at DESC LIMIT ?')
          .all(safeLimit) as Array<{
          id: string;
          actor_email: string;
          action: string;
          target: string;
          details: string;
          created_at: string;
        }>);

    return rows.map((r) => ({
      id: r.id,
      actorEmail: r.actor_email,
      action: r.action,
      target: r.target,
      details: r.details,
      timestamp: r.created_at,
    }));
  }

  public loadAppSettings(): AppSettings | null {
    const row = this.db
      .prepare("SELECT settings_json FROM app_settings WHERE id = 'primary'")
      .get() as { settings_json: string } | undefined;
    if (!row) return null;
    try {
      return JSON.parse(row.settings_json) as AppSettings;
    } catch {
      return null;
    }
  }

  public saveAppSettings(settings: AppSettings, updatedByAdminId?: string | null): void {
    const safeAdminId =
      updatedByAdminId && this.findAdminById(updatedByAdminId) ? updatedByAdminId : null;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO app_settings (id, settings_json, updated_by, updated_at)
         VALUES ('primary', ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET settings_json = excluded.settings_json, updated_by = excluded.updated_by, updated_at = excluded.updated_at`
      )
      .run(JSON.stringify(settings), safeAdminId, now);
  }
}
