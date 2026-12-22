import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  MailCheck,
  ShieldCheck,
} from 'lucide-react';
import { useAuth, type AuthErrorCode } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import type { TranslationKey } from '../data/translations';
import { FieldVisionLogo } from '../components/Logo';
import { LanguageSelector } from '../components/LanguageSelector';
import { useSettings } from '../contexts/SettingsContext';
import { Moon, Sun } from 'lucide-react';

export interface FirebaseActionParams {
  mode: string;
  oobCode: string;
  continueUrl?: string;
}

interface AuthActionPageProps {
  params: FirebaseActionParams;
  onGoLogin: (prefillEmail?: string) => void;
  onGoResetRequest: (prefillEmail?: string) => void;
  onGoDashboard: () => void;
  onGoProfile: () => void;
}

interface CachedActionResult {
  status: 'success' | 'error';
  email?: string;
  errorCode?: AuthErrorCode;
  rawCode?: string;
}

// Module-level caches guarantee the same one-time oobCode is NEVER processed more than once,
// even across React StrictMode double-mounts or component re-renders.
const verifyInFlight = new Map<string, Promise<CachedActionResult>>();
const verifyCompleted = new Map<string, CachedActionResult>();
const resetCheckInFlight = new Map<string, Promise<CachedActionResult>>();
const resetCheckCompleted = new Map<string, CachedActionResult>();

const ACTION_ERROR_KEY_MAP: Partial<Record<AuthErrorCode, TranslationKey>> = {
  EXPIRED_ACTION_CODE: 'authErrExpiredActionCode',
  INVALID_ACTION_CODE: 'authErrInvalidActionCode',
  WEAK_PASSWORD: 'authErrWeakPass',
  USER_DISABLED: 'authErrUserDisabled',
  USER_NOT_FOUND: 'authErrUserNotFound',
  TOO_MANY_REQUESTS: 'authErrTooMany',
  NETWORK_ERROR: 'authErrNetwork',
  UNAUTHORIZED_DOMAIN: 'authErrUnauthorizedDomain',
  INVALID_API_KEY: 'authErrInvalidApiKey',
};

function clearUrlActionParams() {
  try {
    if (window.location.search || window.location.pathname === '/auth/action') {
      window.history.replaceState({}, document.title, '/');
    }
  } catch {
    // Ignore history API errors inside restricted frames
  }
}

export const AuthActionPage: React.FC<AuthActionPageProps> = ({
  params,
  onGoLogin,
  onGoResetRequest,
  onGoDashboard,
  onGoProfile,
}) => {
  const {
    user,
    validateResetCode,
    completePasswordReset,
    inspectEmailActionCode,
    consumeEmailActionCode,
    refreshProfile,
  } = useAuth();
  const { t } = useLanguage();
  const { updateSettings, isDarkActive } = useSettings();

  const { mode, oobCode } = params;
  const startedRef = useRef<string | null>(null);

  const [phase, setPhase] = useState<
    'checking' | 'reset_form' | 'success' | 'error' | 'unsupported'
  >('checking');
  const [accountEmail, setAccountEmail] = useState<string>('');
  const [errorCode, setErrorCode] = useState<AuthErrorCode | null>(null);
  const [rawCode, setRawCode] = useState<string>('');

  // Reset password form states
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const formatErrorText = (code: AuthErrorCode | null, raw?: string) => {
    const key = (code && ACTION_ERROR_KEY_MAP[code]) || 'authErrUnknown';
    const base = t(key);
    return raw ? `${base} (${raw})` : base;
  };

  useEffect(() => {
    const key = `${mode}:${oobCode}`;
    if (!oobCode || (mode !== 'resetPassword' && mode !== 'verifyEmail' && mode !== 'recoverEmail')) {
      setPhase('unsupported');
      return;
    }
    if (startedRef.current === key) return;
    startedRef.current = key;

    let active = true;

    const runResetCheck = async () => {
      const cached = resetCheckCompleted.get(oobCode);
      let result: CachedActionResult;
      if (cached) {
        result = cached;
      } else {
        let promise = resetCheckInFlight.get(oobCode);
        if (!promise) {
          promise = (async (): Promise<CachedActionResult> => {
            const res = await validateResetCode(oobCode);
            if (res.ok) {
              return { status: 'success', email: res.email };
            }
            return {
              status: 'error',
              errorCode: res.errorCode ?? 'INVALID_ACTION_CODE',
              rawCode: res.rawCode,
            };
          })();
          resetCheckInFlight.set(oobCode, promise);
        }
        result = await promise;
        resetCheckCompleted.set(oobCode, result);
        resetCheckInFlight.delete(oobCode);
      }

      if (!active) return;
      if (result.status === 'success') {
        setAccountEmail(result.email ?? '');
        setPhase('reset_form');
      } else {
        setErrorCode(result.errorCode ?? 'INVALID_ACTION_CODE');
        setRawCode(result.rawCode ?? '');
        setPhase('error');
        clearUrlActionParams();
      }
    };

    const runVerifyOrRecover = async () => {
      const cached = verifyCompleted.get(oobCode);
      let result: CachedActionResult;
      if (cached) {
        result = cached;
      } else {
        let promise = verifyInFlight.get(oobCode);
        if (!promise) {
          promise = (async (): Promise<CachedActionResult> => {
            // 1. Inspect action code first (non-destructive)
            const checkRes = await inspectEmailActionCode(oobCode);
            if (!checkRes.ok) {
              return {
                status: 'error',
                errorCode: checkRes.errorCode ?? 'INVALID_ACTION_CODE',
                rawCode: checkRes.rawCode,
              };
            }
            const emailFromInfo = checkRes.info?.data?.email ?? undefined;
            // 2. Apply the one-time action code exactly once
            const applyRes = await consumeEmailActionCode(oobCode);
            if (applyRes.errorCode) {
              return {
                status: 'error',
                email: emailFromInfo,
                errorCode: applyRes.errorCode,
                rawCode: applyRes.rawCode,
              };
            }
            return { status: 'success', email: emailFromInfo };
          })();
          verifyInFlight.set(oobCode, promise);
        }
        result = await promise;
        verifyCompleted.set(oobCode, result);
        verifyInFlight.delete(oobCode);
      }

      if (result.status === 'success') {
        // 3. Refresh current Firebase user status & token claims if signed in
        await refreshProfile();
        if (!active) return;
        setAccountEmail(result.email ?? '');
        setPhase('success');
        clearUrlActionParams();
      } else {
        if (!active) return;
        setAccountEmail(result.email ?? '');
        setErrorCode(result.errorCode ?? 'INVALID_ACTION_CODE');
        setRawCode(result.rawCode ?? '');
        setPhase('error');
        clearUrlActionParams();
      }
    };

    if (mode === 'resetPassword') {
      void runResetCheck();
    } else {
      void runVerifyOrRecover();
    }

    return () => {
      active = false;
    };
  }, [
    mode,
    oobCode,
    validateResetCode,
    inspectEmailActionCode,
    consumeEmailActionCode,
    refreshProfile,
  ]);

  const handleSubmitNewPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!newPassword || !confirmPassword) {
      setFormError(t('authValidationRequired'));
      return;
    }
    if (newPassword.length < 6) {
      setFormError(t('authValidationPassLen'));
      return;
    }
    if (newPassword !== confirmPassword) {
      setFormError(t('authValidationPassMatch'));
      return;
    }

    setSubmitting(true);
    try {
      const res = await completePasswordReset(oobCode, newPassword);
      if (res.errorCode) {
        if (
          res.errorCode === 'EXPIRED_ACTION_CODE' ||
          res.errorCode === 'INVALID_ACTION_CODE'
        ) {
          setErrorCode(res.errorCode);
          setRawCode(res.rawCode ?? '');
          setPhase('error');
          clearUrlActionParams();
        } else {
          setFormError(formatErrorText(res.errorCode, res.rawCode));
        }
      } else {
        setPhase('success');
        clearUrlActionParams();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleNav = (fn: () => void) => {
    clearUrlActionParams();
    fn();
  };

  const inputClass =
    'w-full rounded-xl border border-[#d6e2d9] dark:border-[#244432] bg-white dark:bg-[#0d1f16] px-3.5 py-2.5 text-sm text-[#102418] dark:text-[#ecf4ef] placeholder:text-[#7c9485] focus:border-[#1a5632] focus:outline-none focus:ring-2 focus:ring-[#22c55e]/25';

  return (
    <div className="min-h-screen bg-[#f5f8f5] dark:bg-[#09150f] text-[#13221a] dark:text-[#ecf5ef] flex flex-col">
      <header className="h-16 border-b border-[#dde5de] dark:border-white/10 bg-white/95 dark:bg-[#0c1e15]/95 backdrop-blur-sm px-4 sm:px-6 flex items-center justify-between gap-3">
        <FieldVisionLogo inverted={isDarkActive} />
        <div className="flex items-center gap-2">
          <LanguageSelector compact />
          <button
            type="button"
            onClick={() => updateSettings({ theme: isDarkActive ? 'light' : 'dark' })}
            className="h-8 w-8 rounded-lg border border-[#c8d8cb] dark:border-white/15 bg-white dark:bg-[#0f2419] text-[#1e3528] dark:text-[#dbeee1] hover:bg-[#f0f7f2] dark:hover:bg-white/10 flex items-center justify-center transition-colors"
            aria-label={t('uiToggleTheme')}
          >
            {isDarkActive ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-lg rounded-2xl border border-[#dce6de] dark:border-[#1e3a2b] bg-white dark:bg-[#112419] p-6 sm:p-8 shadow-sm space-y-5">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-xl bg-[#e9f7ed] dark:bg-[#173a26] flex items-center justify-center text-[#166534] dark:text-[#86efac] shrink-0">
              {mode === 'verifyEmail' ? (
                <MailCheck className="h-5 w-5" />
              ) : (
                <ShieldCheck className="h-5 w-5" />
              )}
            </div>
            <div>
              <h1 className="text-lg font-bold text-[#0e281b] dark:text-[#ecf4ef]">
                {t('authActionPageTitle')}
              </h1>
              {accountEmail && (
                <p className="text-xs text-[#567060] dark:text-[#a2bda9] font-mono break-all">
                  {accountEmail}
                </p>
              )}
            </div>
          </div>

          {phase === 'checking' && (
            <div className="py-8 flex flex-col items-center justify-center gap-3 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-[#166534] dark:text-[#86efac]" />
              <p className="text-sm font-medium text-[#2e4a39] dark:text-[#b9d4c2]">
                {mode === 'verifyEmail'
                  ? t('authActionVerifyTitle')
                  : t('authActionChecking')}
              </p>
            </div>
          )}

          {phase === 'reset_form' && (
            <form onSubmit={handleSubmitNewPassword} noValidate className="space-y-4">
              <div className="space-y-1">
                <h2 className="text-base font-bold text-[#0e281b] dark:text-[#ecf4ef]">
                  {t('authActionResetTitle')}
                </h2>
                <p className="text-xs text-[#4e6958] dark:text-[#98b5a3]">
                  {t('authActionResetSub')}{' '}
                  {accountEmail && <strong className="font-mono">{accountEmail}</strong>}
                </p>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-300 dark:border-red-800/70 bg-red-50 dark:bg-red-950/40 p-3 flex items-start gap-2 text-xs text-red-900 dark:text-red-200"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="action-new-password"
                  className="block text-xs font-semibold text-[#2e4a39] dark:text-[#b9d4c2] mb-1.5"
                >
                  {t('authActionNewPass')} *
                </label>
                <div className="relative">
                  <Lock className="h-4 w-4 text-[#7c9485] absolute left-3.5 top-3" />
                  <input
                    id="action-new-password"
                    type={showPass ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      if (formError) setFormError('');
                    }}
                    className={`${inputClass} pl-10 pr-10`}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    className="absolute right-3 top-2.5 p-0.5 text-[#668070] dark:text-[#98b5a3]"
                    aria-label={showPass ? t('authHidePass') : t('authShowPass')}
                  >
                    {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="action-confirm-password"
                  className="block text-xs font-semibold text-[#2e4a39] dark:text-[#b9d4c2] mb-1.5"
                >
                  {t('authActionConfirmPass')} *
                </label>
                <div className="relative">
                  <Lock className="h-4 w-4 text-[#7c9485] absolute left-3.5 top-3" />
                  <input
                    id="action-confirm-password"
                    type={showConfirmPass ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (formError) setFormError('');
                    }}
                    className={`${inputClass} pl-10 pr-10`}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPass((v) => !v)}
                    className="absolute right-3 top-2.5 p-0.5 text-[#668070] dark:text-[#98b5a3]"
                    aria-label={showConfirmPass ? t('authHidePass') : t('authShowPass')}
                  >
                    {showConfirmPass ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                aria-busy={submitting}
                className="w-full min-h-[44px] rounded-xl bg-[#166534] hover:bg-[#14532d] dark:bg-[#22c55e] dark:hover:bg-[#4ade80] text-white dark:text-[#091c12] font-semibold text-sm transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>
                  {submitting ? t('authActionSavingPass') : t('authActionSavePassBtn')}
                </span>
              </button>
            </form>
          )}

          {phase === 'success' && (
            <div className="space-y-4">
              <div
                role="status"
                className="rounded-xl border border-[#b7dfc0] dark:border-[#245937] bg-[#e9f7ed] dark:bg-[#133321] p-4 flex items-start gap-3 text-sm text-[#14532d] dark:text-[#86efac]"
              >
                <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold">
                    {mode === 'resetPassword'
                      ? t('authActionResetSuccessTitle')
                      : mode === 'verifyEmail'
                        ? t('authActionVerifySuccessTitle')
                        : t('authActionRecoverSuccessTitle')}
                  </p>
                  <p className="text-xs leading-relaxed opacity-90">
                    {mode === 'resetPassword'
                      ? t('authActionResetSuccessBody')
                      : mode === 'verifyEmail'
                        ? t('authActionVerifySuccessBody')
                        : t('authActionRecoverSuccessBody')}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5">
                {mode === 'resetPassword' ? (
                  <button
                    type="button"
                    onClick={() => handleNav(() => onGoLogin(accountEmail || undefined))}
                    className="flex-1 min-h-[44px] rounded-xl bg-[#166534] hover:bg-[#14532d] dark:bg-[#22c55e] text-white dark:text-[#052e16] font-semibold text-sm transition-colors"
                  >
                    {t('authActionSignInNewPassBtn')}
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => handleNav(user ? onGoDashboard : () => onGoLogin(accountEmail || undefined))}
                      className="flex-1 min-h-[44px] rounded-xl bg-[#166534] hover:bg-[#14532d] dark:bg-[#22c55e] text-white dark:text-[#052e16] font-semibold text-sm transition-colors"
                    >
                      {user ? t('authActionGoDashboardBtn') : t('authTabLogin')}
                    </button>
                    {user && (
                      <button
                        type="button"
                        onClick={() => handleNav(onGoProfile)}
                        className="min-h-[44px] px-4 rounded-xl border border-[#c8d8cb] dark:border-[#264b36] text-sm font-semibold text-[#1e3528] dark:text-[#dbeee1] hover:bg-[#f0f7f2] dark:hover:bg-white/10"
                      >
                        {t('authActionGoProfileBtn')}
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          )}

          {(phase === 'error' || phase === 'unsupported') && (
            <div className="space-y-4">
              <div
                role="alert"
                className="rounded-xl border border-red-300 dark:border-red-800/70 bg-red-50 dark:bg-red-950/40 p-4 flex items-start gap-3 text-sm text-red-900 dark:text-red-200"
              >
                <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
                <div className="space-y-1.5">
                  <p className="font-bold">
                    {phase === 'unsupported'
                      ? t('authActionUnsupportedTitle')
                      : mode === 'resetPassword'
                        ? t('authActionResetErrorTitle')
                        : t('authActionVerifyErrorTitle')}
                  </p>
                  <p className="text-xs leading-relaxed">
                    {phase === 'unsupported'
                      ? t('authActionUnsupportedBody')
                      : formatErrorText(errorCode, rawCode)}
                  </p>
                  {phase === 'error' && (
                    <p className="text-xs opacity-85">{t('authActionOlderLinkHint')}</p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5">
                {mode === 'resetPassword' ? (
                  <button
                    type="button"
                    onClick={() => handleNav(() => onGoResetRequest(accountEmail || undefined))}
                    className="flex-1 min-h-[44px] rounded-xl bg-[#166534] hover:bg-[#14532d] dark:bg-[#22c55e] text-white dark:text-[#052e16] font-semibold text-sm transition-colors"
                  >
                    {t('authActionRequestNewResetBtn')}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleNav(user ? onGoProfile : () => onGoLogin(accountEmail || undefined))}
                    className="flex-1 min-h-[44px] rounded-xl bg-[#166534] hover:bg-[#14532d] dark:bg-[#22c55e] text-white dark:text-[#052e16] font-semibold text-sm transition-colors"
                  >
                    {user ? t('authActionGoProfileBtn') : t('authTabLogin')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleNav(onGoDashboard)}
                  className="min-h-[44px] px-4 rounded-xl border border-[#c8d8cb] dark:border-[#264b36] text-sm font-semibold text-[#1e3528] dark:text-[#dbeee1] hover:bg-[#f0f7f2] dark:hover:bg-white/10"
                >
                  {t('authActionGoDashboardBtn')}
                </button>
              </div>
            </div>
          )}

          <div className="pt-4 border-t border-[#e5ede7] dark:border-[#1c3628] flex items-start gap-2.5 text-xs text-[#567060] dark:text-[#98b5a3]">
            <ShieldCheck className="h-4 w-4 text-[#166534] dark:text-[#86efac] shrink-0 mt-0.5" />
            <span>{t('authPrivacyNote')}</span>
          </div>
        </div>
      </main>
    </div>
  );
};
