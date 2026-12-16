import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  Moon,
  ShieldCheck,
  Sun,
  UserPlus,
} from 'lucide-react';
import { useMetro } from '../context/MetroContext.tsx';

type LoginMode = 'login' | 'bootstrap' | 'forgot' | 'reset';

function getPasswordChecks(pw: string) {
  return [
    { label: 'At least 10 characters', ok: pw.length >= 10 },
    { label: 'Uppercase letter (A–Z)', ok: /[A-Z]/.test(pw) },
    { label: 'Lowercase letter (a–z)', ok: /[a-z]/.test(pw) },
    { label: 'Number (0–9)', ok: /[0-9]/.test(pw) },
    { label: 'Special symbol (!@#$...)', ok: /[^A-Za-z0-9]/.test(pw) },
  ];
}

export const AdminLoginView: React.FC = () => {
  const {
    appSettings,
    theme,
    toggleTheme,
    adminUser,
    adminAuthStatus,
    authError,
    setActiveTab,
    loginWithPassword,
    bootstrapSuperAdmin,
    requestPasswordReset,
    completePasswordReset,
    signInAsAdminWithGoogle,
    signOutAdmin,
  } = useMetro();

  const [mode, setMode] = useState<LoginMode>(() =>
    adminAuthStatus?.allowBootstrap ? 'bootstrap' : 'login'
  );

  useEffect(() => {
    if (adminAuthStatus?.allowBootstrap) {
      setMode((prev) => (prev === 'login' ? 'bootstrap' : prev));
    }
  }, [adminAuthStatus?.allowBootstrap]);

  // Form states
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [resetToken, setResetToken] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [localSuccess, setLocalSuccess] = useState<string | null>(null);

  const pwChecks = useMemo(() => getPasswordChecks(password), [password]);
  const pwStrong = pwChecks.every((c) => c.ok);
  const visibleError = localError || authError;

  const switchMode = (next: LoginMode) => {
    setMode(next);
    setLocalError(null);
    setLocalSuccess(null);
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setLocalSuccess(null);
    if (!email.trim() || !password) {
      setLocalError('Enter both administrator email and password.');
      return;
    }
    setSubmitting(true);
    try {
      await loginWithPassword(email.trim(), password, rememberMe);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBootstrapSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setLocalSuccess(null);
    if (!email.trim() || !name.trim()) {
      setLocalError('Administrator email and display name are required.');
      return;
    }
    if (!pwStrong) {
      setLocalError('Please satisfy all 5 password strength requirements.');
      return;
    }
    if (password !== confirmPassword) {
      setLocalError('Password confirmation does not match.');
      return;
    }
    setSubmitting(true);
    try {
      await bootstrapSuperAdmin(email.trim(), name.trim(), password);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Super Admin setup failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setLocalSuccess(null);
    if (!email.trim()) {
      setLocalError('Enter your administrator email address.');
      return;
    }
    setSubmitting(true);
    try {
      const result = await requestPasswordReset(email.trim());
      setLocalSuccess(
        `${result.message} Ask a Super Admin to generate a reset token if you do not have direct server access, then enter the token below.`
      );
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Failed to request password reset.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setLocalSuccess(null);
    if (!resetToken.trim()) {
      setLocalError('Enter your single-use password reset token.');
      return;
    }
    if (!pwStrong) {
      setLocalError('New password must satisfy all 5 security requirements.');
      return;
    }
    if (password !== confirmPassword) {
      setLocalError('New password confirmation does not match.');
      return;
    }
    setSubmitting(true);
    try {
      const updatedEmail = await completePasswordReset(resetToken.trim(), password);
      setResetToken('');
      switchMode('login');
      setEmail(updatedEmail || email);
      setLocalSuccess('Password updated and previous sessions revoked. Sign in with your new password.');
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl px-4 sm:px-6 py-8 sm:py-12">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111A2E] p-6 sm:p-8 shadow-sm space-y-6">
        {/* Branding Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5">
            {appSettings.logoUrl ? (
              <img
                src={appSettings.logoUrl}
                alt={appSettings.appName}
                className="h-11 w-11 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
              />
            ) : (
              <div
                className="h-11 w-11 rounded-xl text-white flex items-center justify-center shrink-0"
                style={{ backgroundColor: appSettings.primaryColor || '#0B2545' }}
              >
                <Lock className="h-5 w-5" aria-hidden="true" />
              </div>
            )}
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                {appSettings.appName} · Restricted Access
              </div>
              <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                {mode === 'bootstrap'
                  ? 'Initial Super Admin Setup'
                  : mode === 'forgot'
                  ? 'Recover Admin Access'
                  : mode === 'reset'
                  ? 'Complete Password Reset'
                  : 'Administrator Sign-In'}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>

        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {mode === 'bootstrap'
            ? 'No password administrator exists yet. Claim the first Super Admin account below—this one-time setup closes automatically as soon as it is completed.'
            : 'Public commuters never need an account to plan routes, calculate fares, or browse the metro map. Authorized administrators sign in below.'}
        </p>

        {/* Mode switch when first-run bootstrap is available */}
        {adminAuthStatus?.allowBootstrap && (
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 dark:bg-slate-900 p-1">
            <button
              type="button"
              onClick={() => switchMode('bootstrap')}
              className={`min-h-[36px] rounded-lg text-xs font-semibold transition-colors ${
                mode === 'bootstrap'
                  ? 'bg-white dark:bg-[#111A2E] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              First-Run Super Admin
            </button>
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`min-h-[36px] rounded-lg text-xs font-semibold transition-colors ${
                mode === 'login'
                  ? 'bg-white dark:bg-[#111A2E] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Password Login
            </button>
          </div>
        )}

        {localSuccess && (
          <div
            role="status"
            className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-xs font-medium text-emerald-800 dark:text-emerald-300 flex items-start gap-2"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{localSuccess}</span>
          </div>
        )}

        {visibleError && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs font-medium text-red-800 dark:text-red-300 flex items-start gap-2"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{visibleError}</span>
          </div>
        )}

        {adminUser && (
          <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-800 dark:text-amber-300 flex flex-wrap items-center justify-between gap-2">
            <span>Google account {adminUser.email} is not on the admin allowlist.</span>
            <button
              type="button"
              onClick={() => void signOutAdmin()}
              className="inline-flex items-center gap-1 font-semibold underline"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        )}

        {/* LOGIN FORM */}
        {mode === 'login' && (
          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="admin-login-email"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Administrator Email
              </label>
              <input
                id="admin-login-email"
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@example.com"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label
                htmlFor="admin-login-password"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="admin-login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-3.5 pr-11 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 dark:border-slate-600"
                />
                <span>Remember me on this device (14 days)</span>
              </label>

              <button
                type="button"
                onClick={() => switchMode('forgot')}
                className="font-semibold text-blue-700 dark:text-blue-400 hover:underline"
              >
                Forgot password?
              </button>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B2545] dark:bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <LogIn className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{submitting ? 'Verifying Credentials...' : 'Sign In to Control Center'}</span>
            </button>
          </form>
        )}

        {/* FIRST-RUN BOOTSTRAP SUPER ADMIN */}
        {mode === 'bootstrap' && (
          <form onSubmit={handleBootstrapSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="bootstrap-email"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Super Admin Email
                </label>
                <input
                  id="bootstrap-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="superadmin@dmrc.local"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="bootstrap-name"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Display Name
                </label>
                <input
                  id="bootstrap-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Lead Transit Admin"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="bootstrap-password"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Strong Password
              </label>
              <div className="relative">
                <input
                  id="bootstrap-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 10 characters with symbols"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-3 pr-11 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-500"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="bootstrap-confirm"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Confirm Password
              </label>
              <input
                id="bootstrap-confirm"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-3 text-[11px]">
              {pwChecks.map((rule) => (
                <div
                  key={rule.label}
                  className={`flex items-center gap-1.5 ${
                    rule.ok
                      ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                  <span>{rule.label}</span>
                </div>
              ))}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B2545] dark:bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <UserPlus className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{submitting ? 'Creating Super Admin...' : 'Create Super Admin & Sign In'}</span>
            </button>
          </form>
        )}

        {/* FORGOT PASSWORD FORM */}
        {mode === 'forgot' && (
          <form onSubmit={handleForgotSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="forgot-email"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Registered Administrator Email
              </label>
              <input
                id="forgot-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@example.com"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B2545] dark:bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
              <span>Request Single-Use Reset Token</span>
            </button>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1">
              <button
                type="button"
                onClick={() => switchMode('reset')}
                className="font-semibold text-blue-700 dark:text-blue-400 hover:underline"
              >
                I already have a reset token
              </button>
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="text-slate-600 dark:text-slate-300 hover:underline"
              >
                Back to Sign-In
              </button>
            </div>
          </form>
        )}

        {/* RESET PASSWORD WITH TOKEN FORM */}
        {mode === 'reset' && (
          <form onSubmit={handleResetSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="reset-token"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Single-Use Reset Token (expires in 15 min)
              </label>
              <input
                id="reset-token"
                type="text"
                required
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
                placeholder="Paste reset token"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono"
              />
            </div>

            <div>
              <label
                htmlFor="reset-password"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                New Password
              </label>
              <div className="relative">
                <input
                  id="reset-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-3 pr-11 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-500"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="reset-confirm"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Confirm New Password
              </label>
              <input
                id="reset-confirm"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-3 text-[11px]">
              {pwChecks.map((rule) => (
                <div
                  key={rule.label}
                  className={`flex items-center gap-1.5 ${
                    rule.ok
                      ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                  <span>{rule.label}</span>
                </div>
              ))}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B2545] dark:bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
              <span>Update Password &amp; Revoke Old Sessions</span>
            </button>

            <button
              type="button"
              onClick={() => switchMode('login')}
              className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:underline"
            >
              Back to Sign-In
            </button>
          </form>
        )}

        {/* Secondary actions */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          {adminAuthStatus?.googleAdminSignInEnabled && !adminUser && (
            <button
              type="button"
              onClick={() => void signInAsAdminWithGoogle()}
              className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <ShieldCheck className="h-4 w-4 text-blue-600" />
              <span>Authorized Google Admin SSO</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Return to Journey Planner</span>
          </button>
        </div>
      </div>
    </div>
  );
};
