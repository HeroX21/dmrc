import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Database,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
  UserCog,
} from 'lucide-react';
import { useMetro } from '../context/MetroContext.tsx';
import { buildMetroNetworkDatabase } from '../data/metroDatabase.ts';
import { validateMetroNetworkDatabase } from '../shared/networkValidator.ts';
import type { AdminAccountRecord, AdminPermissionKey, AdminRoleId } from '../shared/types.ts';

const PERMISSION_LABELS: Record<AdminPermissionKey, string> = {
  manage_lines: 'Manage Metro Lines & New Corridors',
  manage_stations: 'Manage Metro Stations',
  manage_interchanges: 'Manage Interchange Hubs',
  manage_fares: 'Manage Fare Slabs & Rules',
  manage_journey_time: 'Configure Journey Speeds & Timings',
  manage_sync: 'Manage Sync & Network Proposals',
  manage_map_config: 'Configure Interactive Map',
  manage_branding: 'Edit Branding & Theme',
  manage_app_settings: 'Edit Application Settings & Maintenance',
  manage_admins: 'Manage Administrators & Roles (Super Admin)',
  view_audit_logs: 'View Security & Admin Audit Logs',
};

const AUDIT_ACTION_FILTERS = [
  'all',
  'ADMIN_LOGIN_SUCCESS',
  'ADMIN_LOGIN_FAILED',
  'ADMIN_ACCOUNT_LOCKED',
  'BOOTSTRAP_SUPER_ADMIN',
  'PASSWORD_RESET_REQUESTED',
  'PASSWORD_RESET_COMPLETED',
  'ADMIN_ACCOUNT_CREATED',
  'ADMIN_PERMISSION_UPDATED',
  'ADMIN_ACCOUNT_DELETED',
  'ADMIN_LOGOUT',
  'ADMIN_LOGOUT_ALL',
  'UPDATE_BRANDING',
  'UPDATE_MAP_CONFIG',
  'UPDATE_JOURNEY_TIME',
  'UPDATE_INTERCHANGE',
  'UPDATE_APP_SETTINGS',
  'SAVE_STATION',
  'SAVE_LINE',
  'UPDATE_FARE_RULES',
  'SYNC_NOW',
];

interface AdminManagementPanelProps {
  mode: 'users' | 'security';
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

export const AdminManagementPanel: React.FC<AdminManagementPanelProps> = ({
  mode,
  onNotify,
  onError,
}) => {
  const {
    adminProfile,
    hasPermission,
    adminAccounts,
    allAdminPermissions,
    myAdminSessions,
    adminAuditLogs,
    lines,
    stations,
    fareConfig,
    alerts,
    createAdminUser,
    updateAdminUser,
    deleteAdminUser,
    revokeAdminUserSessions,
    issueUserResetToken,
    refreshAuditLogs,
    logoutAllSessions,
  } = useMetro();

  const [busy, setBusy] = useState(false);

  // Create Admin Form
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [newRole, setNewRole] = useState<AdminRoleId>('admin');
  const [newPermissions, setNewPermissions] = useState<AdminPermissionKey[]>([
    'manage_lines',
    'manage_stations',
    'manage_interchanges',
    'manage_fares',
    'manage_journey_time',
    'manage_sync',
    'manage_map_config',
  ]);

  // Edit Admin State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editRole, setEditRole] = useState<AdminRoleId>('admin');
  const [editPermissions, setEditPermissions] = useState<AdminPermissionKey[]>([]);
  const [editIsActive, setEditIsActive] = useState(true);
  const [editUnlock, setEditUnlock] = useState(false);

  // Issued Reset Token Box & Confirmations
  const [issuedTokenInfo, setIssuedTokenInfo] = useState<{
    resetToken: string;
    expiresAt: string;
    targetEmail: string;
  } | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);
  const [confirmDeleteAdminId, setConfirmDeleteAdminId] = useState<string | null>(null);
  const [confirmLogoutAll, setConfirmLogoutAll] = useState(false);

  // Audit Log filter
  const [auditFilter, setAuditFilter] = useState('all');

  const permissionKeys: AdminPermissionKey[] = useMemo(
    () =>
      allAdminPermissions.length > 0
        ? allAdminPermissions
        : (Object.keys(PERMISSION_LABELS) as AdminPermissionKey[]),
    [allAdminPermissions]
  );

  const activeSuperAdminCount = useMemo(
    () => adminAccounts.filter((a) => a.role === 'super_admin' && a.isActive).length,
    [adminAccounts]
  );

  const normalizedDb = useMemo(
    () =>
      buildMetroNetworkDatabase({
        lines,
        stations,
        fareConfig,
        alerts,
      }),
    [lines, stations, fareConfig, alerts]
  );

  const validationReport = useMemo(
    () => validateMetroNetworkDatabase(normalizedDb),
    [normalizedDb]
  );

  const startEditingAccount = (acc: AdminAccountRecord) => {
    setEditingId(acc.id);
    setEditRole(acc.role);
    setEditPermissions([...acc.permissions]);
    setEditIsActive(acc.isActive);
    setEditUnlock(Boolean(acc.lockedUntil || acc.failedLoginAttempts > 0));
  };

  const togglePerm = (
    list: AdminPermissionKey[],
    setter: React.Dispatch<React.SetStateAction<AdminPermissionKey[]>>,
    perm: AdminPermissionKey
  ) => {
    setter(list.includes(perm) ? list.filter((p) => p !== perm) : [...list, perm]);
  };

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmail.trim() || !newName.trim() || !newPassword) {
      onError('Email, display name, and initial password are required.');
      return;
    }
    setBusy(true);
    try {
      const created = await createAdminUser({
        email: newEmail.trim(),
        name: newName.trim(),
        password: newPassword,
        role: newRole,
        permissions: newRole === 'super_admin' ? permissionKeys : newPermissions,
      });
      setNewEmail('');
      setNewName('');
      setNewPassword('');
      onNotify(`Administrator account created for ${created.email} (${created.role}).`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to create administrator.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdit = async (adminId: string) => {
    setBusy(true);
    try {
      const updated = await updateAdminUser(adminId, {
        role: editRole,
        permissions: editRole === 'super_admin' ? permissionKeys : editPermissions,
        isActive: editIsActive,
        unlockAccount: editUnlock,
      });
      setEditingId(null);
      onNotify(`Updated role & permissions for ${updated.email}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update administrator.');
    } finally {
      setBusy(false);
    }
  };

  const handleIssueResetToken = async (adminId: string) => {
    setBusy(true);
    try {
      const result = await issueUserResetToken(adminId);
      setIssuedTokenInfo(result);
      setCopiedToken(false);
      onNotify(`Generated single-use 15m reset token for ${result.targetEmail}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to generate reset token.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyToken = async () => {
    if (!issuedTokenInfo) return;
    try {
      await navigator.clipboard.writeText(issuedTokenInfo.resetToken);
      setCopiedToken(true);
      setTimeout(() => setCopiedToken(false), 2500);
    } catch {
      onError('Clipboard access blocked. Copy the token manually.');
    }
  };

  const handleDownloadDatabaseJson = () => {
    const blob = new Blob([JSON.stringify(normalizedDb, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `delhi-ncr-metro-db-${normalizedDb.metadata.lastVerifiedDate}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Normalized Delhi NCR metro database JSON exported.');
  };

  if (mode === 'users') {
    if (!hasPermission('manage_admins')) {
      return (
        <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-5 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-3">
          <ShieldAlert className="h-5 w-5 shrink-0" />
          <span>
            Administrator account creation and role assignments are restricted to Super Admins.
          </span>
        </div>
      );
    }

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <UserCog className="h-4 w-4 text-blue-600" />
              <span>Administrator Management &amp; RBAC</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Create restricted administrator accounts, assign granular permissions, unlock accounts, or revoke active sessions.
            </p>
          </div>
          <span className="font-mono text-[11px] rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-slate-600 dark:text-slate-300">
            Active Super Admins: {activeSuperAdminCount}
          </span>
        </div>

        {/* One-time Reset Token Banner */}
        {issuedTokenInfo && (
          <div className="rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 p-4 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-blue-900 dark:text-blue-200">
              <span>
                One-Time Reset Token for {issuedTokenInfo.targetEmail} (expires{' '}
                {issuedTokenInfo.expiresAt.slice(11, 19)} UTC)
              </span>
              <button
                type="button"
                onClick={() => setIssuedTokenInfo(null)}
                className="text-[11px] underline"
              >
                Dismiss
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <code className="flex-1 min-w-[200px] rounded-lg bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-900 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white break-all">
                {issuedTokenInfo.resetToken}
              </code>
              <button
                type="button"
                onClick={() => void handleCopyToken()}
                className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-[#0B2545] dark:bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white"
              >
                {copiedToken ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedToken ? 'Copied' : 'Copy Token'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Create Admin Form */}
        <form
          onSubmit={handleCreateAdmin}
          className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4 bg-slate-50/60 dark:bg-slate-900/40"
        >
          <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Plus className="h-3.5 w-3.5 text-blue-600" />
            <span>Create New Administrator Account</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                Email Address
              </label>
              <input
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="operator@dmrc.local"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                Full Name
              </label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Operations Lead"
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                Initial Password (10+ chars, mixed+symbol)
              </label>
              <div className="relative">
                <input
                  type={showNewPassword ? 'text' : 'password'}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Strong password"
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-3 pr-9 text-xs"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((v) => !v)}
                  aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 text-slate-500"
                >
                  {showNewPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                Role
              </label>
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as AdminRoleId)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-medium"
              >
                <option value="admin">Admin (Scoped Permissions)</option>
                <option value="super_admin">Super Admin (Full Control)</option>
              </select>
            </div>
          </div>

          {newRole === 'admin' && (
            <div className="space-y-2 pt-1">
              <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                Granular Module Permissions
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {permissionKeys
                  .filter((p) => p !== 'manage_admins')
                  .map((perm) => (
                    <label
                      key={perm}
                      className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 py-2 text-[11px] text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={newPermissions.includes(perm)}
                        onChange={() => togglePerm(newPermissions, setNewPermissions, perm)}
                      />
                      <span>{PERMISSION_LABELS[perm]}</span>
                    </label>
                  ))}
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-xl bg-[#0B2545] dark:bg-blue-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Create Administrator</span>
          </button>
        </form>

        {/* Registered Admins Table / Cards */}
        <div className="space-y-3">
          <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
            Authorized Administrator Accounts ({adminAccounts.length})
          </h3>
          {adminAccounts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500">
              No password administrator accounts created yet.
            </div>
          ) : (
            <div className="space-y-3">
              {adminAccounts.map((acc) => {
                const isSelf = adminProfile?.id === acc.id;
                const isLastSuper = acc.role === 'super_admin' && activeSuperAdminCount <= 1;
                const isLocked = Boolean(acc.lockedUntil && new Date(acc.lockedUntil) > new Date());
                const isEditing = editingId === acc.id;

                return (
                  <div
                    key={acc.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 bg-white dark:bg-slate-900/40"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900 dark:text-white">
                            {acc.name}
                          </span>
                          <span className="font-mono text-xs text-slate-600 dark:text-slate-300">
                            {acc.email}
                          </span>
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                              acc.role === 'super_admin'
                                ? 'bg-purple-100 text-purple-800 dark:bg-purple-950/50 dark:text-purple-300'
                                : 'bg-blue-100 text-blue-800 dark:bg-blue-950/50 dark:text-blue-300'
                            }`}
                          >
                            {acc.role.replace('_', ' ')}
                          </span>
                          {isSelf && (
                            <span className="rounded bg-emerald-100 dark:bg-emerald-950/50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-300">
                              You
                            </span>
                          )}
                          {!acc.isActive && (
                            <span className="rounded bg-slate-200 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:text-slate-300">
                              Disabled
                            </span>
                          )}
                          {isLocked && (
                            <span className="rounded bg-red-100 dark:bg-red-950/50 px-2 py-0.5 text-[10px] font-semibold text-red-800 dark:text-red-300">
                              Locked ({acc.failedLoginAttempts} fails)
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap gap-3">
                          <span>
                            Last Login:{' '}
                            {acc.lastLoginAt
                              ? `${acc.lastLoginAt.slice(0, 16).replace('T', ' ')} UTC`
                              : 'Never'}
                          </span>
                          <span>Active Sessions: {acc.activeSessionsCount}</span>
                          <span>
                            Permissions:{' '}
                            {acc.role === 'super_admin'
                              ? 'All (Super Admin)'
                              : `${acc.permissions.length} assigned`}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            isEditing ? setEditingId(null) : startEditingAccount(acc)
                          }
                          className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          {isEditing ? 'Close Edit' : 'Edit Permissions'}
                        </button>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleIssueResetToken(acc.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <KeyRound className="h-3 w-3" />
                          <span>Reset Token</span>
                        </button>

                        <button
                          type="button"
                          disabled={busy || acc.activeSessionsCount === 0}
                          onClick={() =>
                            void revokeAdminUserSessions(acc.id)
                              .then((count) =>
                                onNotify(`Revoked ${count} session(s) for ${acc.email}.`)
                              )
                              .catch((err) =>
                                onError(err instanceof Error ? err.message : 'Failed to revoke.')
                              )
                          }
                          className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-medium disabled:opacity-40"
                        >
                          Revoke Sessions
                        </button>

                        {!isSelf && !isLastSuper && (
                          confirmDeleteAdminId === acc.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void deleteAdminUser(acc.id)
                                    .then(() => {
                                      setConfirmDeleteAdminId(null);
                                      onNotify(`Deleted administrator ${acc.email}.`);
                                    })
                                    .catch((err) =>
                                      onError(err instanceof Error ? err.message : 'Delete failed.')
                                    )
                                }
                                className="rounded-lg bg-red-600 px-2.5 py-1.5 text-[11px] font-semibold text-white"
                              >
                                Confirm Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteAdminId(null)}
                                className="rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1.5 text-[11px]"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteAdminId(acc.id)}
                              aria-label={`Delete ${acc.email}`}
                              className="rounded-lg border border-red-200 dark:border-red-900/60 px-2.5 py-1.5 text-[11px] font-medium text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )
                        )}
                      </div>
                    </div>

                    {isEditing && (
                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                        <div className="flex flex-wrap items-center gap-4 text-xs">
                          <label className="flex items-center gap-2">
                            <span className="font-medium text-slate-600 dark:text-slate-300">Role:</span>
                            <select
                              value={editRole}
                              disabled={isLastSuper}
                              onChange={(e) => setEditRole(e.target.value as AdminRoleId)}
                              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs"
                            >
                              <option value="admin">Admin</option>
                              <option value="super_admin">Super Admin</option>
                            </select>
                          </label>

                          <label className="flex items-center gap-1.5">
                            <input
                              type="checkbox"
                              checked={editIsActive}
                              disabled={isLastSuper}
                              onChange={(e) => setEditIsActive(e.target.checked)}
                            />
                            <span>Account Active</span>
                          </label>

                          {(isLocked || acc.failedLoginAttempts > 0) && (
                            <label className="flex items-center gap-1.5 text-amber-700 dark:text-amber-300 font-medium">
                              <input
                                type="checkbox"
                                checked={editUnlock}
                                onChange={(e) => setEditUnlock(e.target.checked)}
                              />
                              <Unlock className="h-3.5 w-3.5" />
                              <span>Clear Lockout &amp; Failed Counter</span>
                            </label>
                          )}
                        </div>

                        {editRole === 'admin' && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                            {permissionKeys
                              .filter((p) => p !== 'manage_admins')
                              .map((perm) => (
                                <label
                                  key={perm}
                                  className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 text-[11px]"
                                >
                                  <input
                                    type="checkbox"
                                    checked={editPermissions.includes(perm)}
                                    onChange={() =>
                                      togglePerm(editPermissions, setEditPermissions, perm)
                                    }
                                  />
                                  <span>{PERMISSION_LABELS[perm]}</span>
                                </label>
                              ))}
                          </div>
                        )}

                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleSaveEdit(acc.id)}
                            className="rounded-lg bg-[#0B2545] dark:bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white"
                          >
                            Save Access Rules
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  // MODE === 'security' (Section 13: Security, Active Sessions, Audit Logs & DB Integrity)
  const canViewAuditLogs = hasPermission('view_audit_logs');

  return (
    <div className="space-y-6">
      {/* Active Sessions & Logout All */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Lock className="h-4 w-4 text-blue-600" />
              <span>Your Active Administrator Sessions ({myAdminSessions.length})</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              HTTP-only partitioned sessions automatically expire after inactivity (45m standard or 24h with Remember Me).
            </p>
          </div>

          {adminProfile?.authMethod === 'password' && (
            confirmLogoutAll ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void logoutAllSessions().catch((err) =>
                      onError(err instanceof Error ? err.message : 'Logout all failed.')
                    )
                  }
                  className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Confirm Revoke All Sessions
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmLogoutAll(false)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmLogoutAll(true)}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-red-200 dark:border-red-900 px-3.5 py-1.5 text-xs font-semibold text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Logout All Sessions</span>
              </button>
            )
          )}
        </div>

        {myAdminSessions.length === 0 ? (
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Signed in via Google Admin SSO (stateless Firebase token session).
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {myAdminSessions.map((sess) => (
              <div key={sess.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <span className="truncate max-w-md">{sess.userAgent || 'Browser Session'}</span>
                    {sess.isCurrent && (
                      <span className="rounded bg-emerald-100 dark:bg-emerald-950/50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-300">
                        Current
                      </span>
                    )}
                    <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-600 dark:text-slate-300">
                      {sess.rememberMe ? 'Remember Me (14d)' : 'Standard (12h)'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                    IP: {sess.ipAddress || 'local'} · Last active:{' '}
                    {sess.lastActiveAt.slice(0, 19).replace('T', ' ')} UTC · Expires:{' '}
                    {sess.expiresAt.slice(0, 16).replace('T', ' ')} UTC
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Audit Logs */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            <span>Security &amp; Administrator Audit Logs ({adminAuditLogs.length})</span>
          </h3>

          {canViewAuditLogs && (
            <div className="flex items-center gap-2">
              <select
                aria-label="Filter audit logs by action"
                value={auditFilter}
                onChange={(e) => {
                  const next = e.target.value;
                  setAuditFilter(next);
                  void refreshAuditLogs(next).catch((err) =>
                    onError(err instanceof Error ? err.message : 'Failed to load logs.')
                  );
                }}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
              >
                {AUDIT_ACTION_FILTERS.map((act) => (
                  <option key={act} value={act}>
                    {act === 'all' ? 'All Actions' : act}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() =>
                  void refreshAuditLogs(auditFilter).catch((err) =>
                    onError(err instanceof Error ? err.message : 'Failed to refresh logs.')
                  )
                }
                className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                aria-label="Refresh audit logs"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {!canViewAuditLogs ? (
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Your administrator role does not include `view_audit_logs` permission.
          </div>
        ) : adminAuditLogs.length === 0 ? (
          <div className="text-xs text-slate-500 dark:text-slate-400">
            No matching security or admin log entries found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2 pr-3">Timestamp (UTC)</th>
                  <th className="py-2 px-3">Actor</th>
                  <th className="py-2 px-3">Action</th>
                  <th className="py-2 px-3">Target</th>
                  <th className="py-2 pl-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {adminAuditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2 pr-3 font-mono text-[11px] whitespace-nowrap text-slate-500">
                      {log.timestamp.slice(0, 19).replace('T', ' ')}
                    </td>
                    <td className="py-2 px-3 font-mono text-[11px]">{log.actorEmail}</td>
                    <td className="py-2 px-3 font-mono font-semibold text-slate-900 dark:text-white">
                      {log.action}
                    </td>
                    <td className="py-2 px-3 text-slate-600 dark:text-slate-300">{log.target}</td>
                    <td className="py-2 pl-3 text-slate-600 dark:text-slate-300">{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Normalized Metro Database Integrity Snapshot */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Database className="h-5 w-5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Normalized NCR Transit Database ({normalizedDb.metadata.version})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Verified {normalizedDb.metadata.lastVerifiedDate} · Graph Reachability:{' '}
                {validationReport.stats.reachableFromHubCount}/{validationReport.stats.stationsCount} stations
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDownloadDatabaseJson}
            className="min-h-[38px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export Normalized JSON</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 tabular-nums">
          {[
            { label: 'Operators', value: normalizedDb.operators.length },
            { label: 'Metro Lines', value: normalizedDb.lines.length },
            { label: 'Stations', value: normalizedDb.stations.length },
            { label: 'Track Edges', value: normalizedDb.stationConnections.length },
            { label: 'Interchanges', value: normalizedDb.interchangeConnections.length },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3"
            >
              <div className="text-[11px] text-slate-500 dark:text-slate-400">{stat.label}</div>
              <div className="mt-0.5 font-mono text-lg font-bold text-slate-900 dark:text-white">
                {stat.value}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
