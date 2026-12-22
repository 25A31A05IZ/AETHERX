import React, { useEffect, useRef, useState } from 'react';
import {
  Eye,
  EyeOff,
  Lock,
  Mail,
  UserRound,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import { useAuth, type AuthErrorCode } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { SUPPORTED_LANGUAGES } from '../data/languages';
import type { TranslationKey } from '../data/translations';

interface AuthPageProps {
  onSuccess: () => void;
  onSyncLanguage?: (code: string) => void;
  initialTab?: 'login' | 'register' | 'reset';
  initialEmail?: string;
}

type AuthTab = 'login' | 'register' | 'reset';

const ERROR_KEY_MAP: Record<AuthErrorCode, TranslationKey> = {
  EMAIL_IN_USE: 'authErrEmailInUse',
  INVALID_CREDENTIALS: 'authErrInvalidCreds',
  WEAK_PASSWORD: 'authErrWeakPass',
  INVALID_EMAIL: 'authErrInvalidEmail',
  PROVIDER_DISABLED: 'authErrProviderDisabled',
  UNAUTHORIZED_DOMAIN: 'authErrUnauthorizedDomain',
  USER_DISABLED: 'authErrUserDisabled',
  USER_NOT_FOUND: 'authErrUserNotFound',
  EXPIRED_ACTION_CODE: 'authErrExpiredActionCode',
  INVALID_ACTION_CODE: 'authErrInvalidActionCode',
  INVALID_API_KEY: 'authErrInvalidApiKey',
  PROFILE_SAVE_FAILED: 'authErrProfileSaveFailed',
  TOO_MANY_REQUESTS: 'authErrTooMany',
  NETWORK_ERROR: 'authErrNetwork',
  UNKNOWN: 'authErrUnknown',
};

export const AuthPage: React.FC<AuthPageProps> = ({
  onSuccess,
  onSyncLanguage,
  initialTab = 'login',
  initialEmail = '',
}) => {
  const { login, register, resetPassword } = useAuth();
  const { language, setLanguageCode, t } = useLanguage();

  const [tab, setTab] = useState<AuthTab>(initialTab);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [lastErrorCode, setLastErrorCode] = useState<AuthErrorCode | null>(null);
  const [successMsg, setSuccessMsg] = useState('');
  const [resetEmailSentTo, setResetEmailSentTo] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Form states
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState(initialEmail);
  const [mobileNumber, setMobileNumber] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [stateName, setStateName] = useState('');
  const [district, setDistrict] = useState('');
  const [village, setVillage] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState(language.code);

  const resetEmailInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (tab === 'reset') {
      const timer = window.setTimeout(() => {
        resetEmailInputRef.current?.focus();
      }, 40);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [tab]);

  const clearFeedback = () => {
    setErrorMsg('');
    setLastErrorCode(null);
    setSuccessMsg('');
    setResetEmailSentTo('');
  };

  const switchTab = (next: AuthTab) => {
    setTab(next);
    clearFeedback();
  };

  const isValidEmail = (val: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim());

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!email.trim() || !password) {
      setErrorMsg(t('authValidationRequired'));
      return;
    }
    if (!isValidEmail(email)) {
      setErrorMsg(t('authValidationEmail'));
      return;
    }

    const formatAuthError = (errorCode: AuthErrorCode, rawCode?: string) => {
      const base = t(ERROR_KEY_MAP[errorCode]);
      return rawCode ? `${base} (${rawCode})` : base;
    };

    setSubmitting(true);
    setLastErrorCode(null);
    try {
      const { errorCode, rawCode } = await login(email, password);
      if (errorCode) {
        setLastErrorCode(errorCode);
        setErrorMsg(formatAuthError(errorCode, rawCode));
      } else {
        onSuccess();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setLastErrorCode(null);
    setSuccessMsg('');

    if (!fullName.trim() || !email.trim() || !password || !confirmPassword) {
      setErrorMsg(t('authValidationRequired'));
      return;
    }
    if (!isValidEmail(email)) {
      setErrorMsg(t('authValidationEmail'));
      return;
    }
    if (mobileNumber.trim() && !/^[6-9]\d{9}$|^\+?\d{10,13}$/.test(mobileNumber.trim().replace(/\s+/g, ''))) {
      setErrorMsg(t('authValidationMobile'));
      return;
    }
    if (password.length < 6) {
      setErrorMsg(t('authValidationPassLen'));
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg(t('authValidationPassMatch'));
      return;
    }

    setSubmitting(true);
    try {
      const { errorCode, rawCode } = await register({
        fullName,
        email,
        mobileNumber,
        password,
        state: stateName,
        district,
        village,
        preferredLanguage,
      });
      if (errorCode) {
        setLastErrorCode(errorCode);
        const base = t(ERROR_KEY_MAP[errorCode]);
        setErrorMsg(rawCode ? `${base} (${rawCode})` : base);
      } else {
        if (preferredLanguage !== language.code) {
          setLanguageCode(preferredLanguage);
          onSyncLanguage?.(preferredLanguage);
        }
        setSuccessMsg(t('authRegisterSuccess'));
        onSuccess();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setLastErrorCode(null);
    setSuccessMsg('');
    setResetEmailSentTo('');

    if (!email.trim() || !isValidEmail(email)) {
      setErrorMsg(t('authValidationEmail'));
      return;
    }

    setSubmitting(true);
    try {
      const targetEmail = email.trim();
      const { errorCode, rawCode } = await resetPassword(targetEmail);
      if (errorCode) {
        // Never display the login invalid-credential message during password reset
        const safeCode: AuthErrorCode =
          errorCode === 'INVALID_CREDENTIALS' ? 'USER_NOT_FOUND' : errorCode;
        setLastErrorCode(safeCode);
        const base = t(ERROR_KEY_MAP[safeCode]);
        setErrorMsg(rawCode ? `${base} (${rawCode})` : base);
      } else {
        setResetEmailSentTo(targetEmail);
        setSuccessMsg(t('authResetSent'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    'w-full rounded-xl border border-[#d6e2d9] dark:border-[#244432] bg-white dark:bg-[#0d1f16] px-3.5 py-2.5 text-sm text-[#102418] dark:text-[#ecf4ef] placeholder:text-[#7c9485] focus:border-[#1a5632] focus:outline-none focus:ring-2 focus:ring-[#22c55e]/25';

  return (
    <div className="max-w-xl mx-auto space-y-6">
      <div className="rounded-2xl border border-[#dce6de] dark:border-[#1e3a2b] bg-white dark:bg-[#112419] p-6 sm:p-8 shadow-sm">
        <div className="flex items-start gap-3 mb-6">
          <div className="h-11 w-11 rounded-xl bg-[#e9f7ed] dark:bg-[#173a26] flex items-center justify-center text-[#166534] dark:text-[#86efac] shrink-0">
            <UserRound className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-[#0e281b] dark:text-[#ecf4ef]">
              {t('authPageTitle')}
            </h2>
            <p className="text-sm text-[#567060] dark:text-[#a2bda9] mt-0.5">
              {t('authPageSub')}
            </p>
          </div>
        </div>

        {/* Mode tabs */}
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#f1f6f2] dark:bg-[#0a1811] mb-6">
          {(['login', 'register', 'reset'] as AuthTab[]).map((item) => {
            const active = tab === item;
            const label =
              item === 'login'
                ? t('authTabLogin')
                : item === 'register'
                  ? t('authTabRegister')
                  : t('authTabReset');
            return (
              <button
                key={item}
                type="button"
                onClick={() => switchTab(item)}
                className={`py-2 px-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap truncate ${
                  active
                    ? 'bg-white dark:bg-[#173a26] text-[#0e281b] dark:text-white shadow-sm'
                    : 'text-[#4e6958] dark:text-[#98b5a3] hover:text-[#0e281b] dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {errorMsg && !(tab === 'reset' && lastErrorCode === 'INVALID_CREDENTIALS') && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-red-300 dark:border-red-800/70 bg-red-50 dark:bg-red-950/40 p-3.5 space-y-2.5 text-sm text-red-900 dark:text-red-200"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
            {(lastErrorCode === 'EMAIL_IN_USE' || (tab === 'login' && lastErrorCode === 'INVALID_CREDENTIALS')) && (
              <div className="flex flex-wrap items-center gap-2 pl-6">
                {lastErrorCode === 'EMAIL_IN_USE' && (
                  <button
                    type="button"
                    onClick={() => switchTab('login')}
                    className="px-3 py-1.5 rounded-lg bg-[#166534] hover:bg-[#14532d] text-white text-xs font-semibold transition-colors"
                  >
                    {t('authActionGoSignIn')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => switchTab('reset')}
                  className="px-3 py-1.5 rounded-lg border border-red-400/70 dark:border-red-600 bg-white dark:bg-[#1a1111] text-red-900 dark:text-red-100 hover:bg-red-100 dark:hover:bg-red-900/40 text-xs font-semibold transition-colors"
                >
                  {t('authActionGoReset')}
                </button>
              </div>
            )}
          </div>
        )}

        {successMsg && (
          <div
            role="status"
            className="mb-4 rounded-xl border border-[#b7dfc0] dark:border-[#245937] bg-[#e9f7ed] dark:bg-[#133321] p-3.5 space-y-2 text-sm text-[#14532d] dark:text-[#86efac]"
          >
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold">{successMsg}</p>
                {resetEmailSentTo && (
                  <>
                    <p className="text-xs opacity-90">
                      {t('authResetSentTo')} <strong className="font-mono">{resetEmailSentTo}</strong>
                    </p>
                    <p className="text-xs opacity-85">{t('authResetCheckSpam')}</p>
                  </>
                )}
              </div>
            </div>
            {resetEmailSentTo && (
              <div className="pl-6">
                <button
                  type="button"
                  onClick={() => switchTab('login')}
                  className="px-3 py-1.5 rounded-lg bg-[#166534] hover:bg-[#14532d] text-white text-xs font-semibold transition-colors"
                >
                  {t('authBackToSignIn')}
                </button>
              </div>
            )}
          </div>
        )}

        {tab === 'login' && (
          <form onSubmit={handleLogin} noValidate className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#2e4a39] dark:text-[#b9d4c2] mb-1.5">
                {t('authEmail')} *
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-[#7c9485] absolute left-3.5 top-3" />
                <input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={`${inputClass} pl-10`}
                  required
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-[#2e4a39] dark:text-[#b9d4c2]">
                  {t('authPassword')} *
                </label>
                <button
                  type="button"
                  onClick={() => switchTab('reset')}
                  className="text-xs font-medium text-[#166534] dark:text-[#86efac] hover:underline"
                >
                  {t('authForgotLink')}
                </button>
              </div>
              <div className="relative">
                <Lock className="h-4 w-4 text-[#7c9485] absolute left-3.5 top-3" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={`${inputClass} pl-10 pr-10`}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-2.5 p-0.5 text-[#668070] dark:text-[#98b5a3] hover:text-[#102418] dark:hover:text-white"
                  aria-label={showPassword ? t('authHidePass') : t('authShowPass')}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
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
              <span>{submitting ? t('authLoginLoading') : t('authLoginBtn')}</span>
            </button>
          </form>
        )}

        {tab === 'register' && (
          <form onSubmit={handleRegister} noValidate className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#2e4a39] dark:text-[#b9d4c2] mb-1.5">
                  {t('authFullName')} *
                </label>
                <input
                  type="text"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className={inputClass}
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#2e4a39] dark:text-[#b9d4c2] mb-1.5">
                  {t('authMobile')}
                </label>
                <input
                  type="tel"
                  autoComplete="tel"
                  value={mobileNumber}
                  onChange={(e) => setMobileNumber(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2e4a39] dark:text-[#b9d4c2] mb-1.5">
                {t('authEmail')} *
              </label>
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputClass}
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#2e4a39] dark:text-[#b9d4c2] mb-1.5">
                  {t('authPassword')} *
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={`${inputClass} pr-10`}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-2.5 p-0.5 text-[#668070] dark:text-[#98b5a3]"
                    aria-label={showPassword ? t('authHidePass') : t('authShowPass')}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#2e4a39] dark:text-[#b9d4c2] mb-1.5">
                  {t('authConfirmPassword')} *
                </label>
                <div className="relative">
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className={`${inputClass} pr-10`}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((v) => !v)}
                    className="absolute right-3 top-2.5 p-0.5 text-[#668070] dark:text-[#98b5a3]"
                    aria-label={showConfirmPassword ? t('authHidePass') : t('authShowPass')}
                  >
                    {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#2e4a39] dark:text-[#b9d4c2] mb-1.5">
                  {t('authState')}
                </label>
                <input
                  type="text"
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#2e4a39] dark:text-[#b9d4c2] mb-1.5">
                  {t('authDistrict')}
                </label>
                <input
                  type="text"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#2e4a39] dark:text-[#b9d4c2] mb-1.5">
                  {t('authVillage')}
                </label>
                <input
                  type="text"
                  value={village}
                  onChange={(e) => setVillage(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2e4a39] dark:text-[#b9d4c2] mb-1.5">
                {t('authPreferredLang')}
              </label>
              <select
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value)}
                className={inputClass}
              >
                {SUPPORTED_LANGUAGES.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.nativeName}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={submitting}
              aria-busy={submitting}
              className="w-full min-h-[44px] rounded-xl bg-[#166534] hover:bg-[#14532d] dark:bg-[#22c55e] dark:hover:bg-[#4ade80] text-white dark:text-[#091c12] font-semibold text-sm transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{submitting ? t('authRegisterLoading') : t('authRegisterBtn')}</span>
            </button>
          </form>
        )}

        {tab === 'reset' && (
          <form onSubmit={handleReset} noValidate className="space-y-4">
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-[#0e281b] dark:text-[#ecf4ef]">
                {t('authResetTitle')}
              </h3>
              <p className="text-xs text-[#4e6958] dark:text-[#98b5a3]">
                {t('authResetHelper')}
              </p>
            </div>
            <div>
              <label
                htmlFor="reset-email-input"
                className="block text-xs font-semibold text-[#2e4a39] dark:text-[#b9d4c2] mb-1.5"
              >
                {t('authEmail')} *
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-[#7c9485] absolute left-3.5 top-3" />
                <input
                  id="reset-email-input"
                  ref={resetEmailInputRef}
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errorMsg || lastErrorCode) {
                      setErrorMsg('');
                      setLastErrorCode(null);
                    }
                  }}
                  className={`${inputClass} pl-10`}
                  placeholder="farmer@example.com"
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              aria-busy={submitting}
              className="w-full min-h-[44px] rounded-xl bg-[#166534] hover:bg-[#14532d] dark:bg-[#22c55e] dark:hover:bg-[#4ade80] text-white dark:text-[#091c12] font-semibold text-sm transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{submitting ? t('authResetSending') : t('authResetBtn')}</span>
            </button>

            <button
              type="button"
              onClick={() => switchTab('login')}
              className="w-full py-2 text-xs font-semibold text-[#166534] dark:text-[#86efac] hover:underline"
            >
              {t('authBackToSignIn')}
            </button>
          </form>
        )}

        <div className="mt-6 pt-4 border-t border-[#e5ede7] dark:border-[#1c3628] flex items-start gap-2.5 text-xs text-[#567060] dark:text-[#98b5a3]">
          <ShieldCheck className="h-4 w-4 text-[#166534] dark:text-[#86efac] shrink-0 mt-0.5" />
          <span>{t('authPrivacyNote')}</span>
        </div>
      </div>
    </div>
  );
};
