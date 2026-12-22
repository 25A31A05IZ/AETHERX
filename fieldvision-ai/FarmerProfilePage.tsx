import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Loader2,
  LogIn,
  LogOut,
  MapPin,
  Settings,
  ShieldCheck,
  Trash2,
  UserRound,
} from 'lucide-react';
import type {
  CropType,
  FarmerProfile,
  FieldLocation,
  PageId,
  SavedFieldRecord,
} from '../types/fieldvision';
import { SUPPORTED_LANGUAGES } from '../data/languages';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import type { SpeechController } from '../utils/speechPlayer';
import { AudioGuideButton } from '../components/AudioGuideButton';

interface FarmerProfilePageProps {
  profile: FarmerProfile | null;
  onSaveProfile: (profile: FarmerProfile) => void;
  onDeleteProfile: () => void;
  speech: SpeechController;
  fieldLocation?: FieldLocation | null;
  savedFields?: SavedFieldRecord[];
  onSaveCurrentField?: () => void;
  onDeleteSavedField?: (id: string) => void;
  cropCount?: number;
  soilCount?: number;
  waterCount?: number;
  satelliteCount?: number;
  onNavigate?: (page: PageId) => void;
}

const CROP_CHOICES: CropType[] = [
  'Paddy (Rice)',
  'Chili',
  'Cotton',
  'Maize',
  'Other Crop',
];

const MAX_AVATAR_BYTES = 4 * 1024 * 1024;
const ALLOWED_AVATAR_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png']);

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('read_failed'));
    };
    reader.onerror = () => reject(new Error('read_failed'));
    reader.readAsDataURL(file);
  });
}

export function FarmerProfilePage({
  profile,
  onSaveProfile,
  onDeleteProfile,
  speech,
  fieldLocation,
  savedFields = [],
  onSaveCurrentField,
  onDeleteSavedField,
  cropCount = 0,
  soilCount = 0,
  waterCount = 0,
  satelliteCount = 0,
  onNavigate,
}: FarmerProfilePageProps) {
  const { language, setLanguageCode, translateCropName, t } = useLanguage();
  const { user, emailVerified, resendVerificationEmail, refreshProfile, logout } = useAuth();
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);
  const [verifyMsgTone, setVerifyMsgTone] = useState<'info' | 'success' | 'error'>('info');
  const [resendingVerify, setResendingVerify] = useState(false);
  const [checkingVerify, setCheckingVerify] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState(profile?.name ?? '');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(
    profile?.photoDataUrl,
  );
  const [stateName, setStateName] = useState(profile?.state ?? '');
  const [district, setDistrict] = useState(profile?.district ?? '');
  const [village, setVillage] = useState(profile?.village ?? '');
  const [mobileNumber, setMobileNumber] = useState(profile?.mobileNumber ?? '');
  const [landAreaStr, setLandAreaStr] = useState(
    profile && profile.landAreaAcres > 0 ? String(profile.landAreaAcres) : '',
  );
  const [mainCrops, setMainCrops] = useState<CropType[]>(
    profile?.mainCrops ?? ['Paddy (Rice)'],
  );
  const [preferredLanguage, setPreferredLanguage] = useState(
    profile?.preferredLanguage ?? language.code,
  );

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    if (!ALLOWED_AVATAR_MIMES.has(file.type.toLowerCase()) || file.size > MAX_AVATAR_BYTES) {
      setErrorMsg(t('profileErrPhoto'));
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      if (/^data:image\/(jpeg|jpg|png);base64,/i.test(dataUrl)) {
        setPhotoDataUrl(dataUrl);
      } else {
        setErrorMsg(t('profileErrPhoto'));
      }
    } catch {
      setErrorMsg(t('profileErrPhoto'));
    }
  };

  const toggleCrop = (crop: CropType) => {
    setMainCrops((prev) =>
      prev.includes(crop) ? prev.filter((c) => c !== crop) : [...prev, crop],
    );
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSavedNotice(null);

    const cleanName = name.trim();
    if (!cleanName) {
      setErrorMsg(t('profileErrName'));
      return;
    }

    const digitsOnly = mobileNumber.replace(/\D/g, '');
    if (mobileNumber.trim().length > 0 && digitsOnly.length !== 10) {
      setErrorMsg(t('profileErrMobile'));
      return;
    }

    const parsedArea = landAreaStr.trim() ? Number(landAreaStr) : 0;
    if (landAreaStr.trim() && (Number.isNaN(parsedArea) || parsedArea <= 0)) {
      setErrorMsg(t('profileErrLand'));
      return;
    }

    const nextProfile: FarmerProfile = {
      name: cleanName.slice(0, 80),
      photoDataUrl,
      state: stateName.trim().slice(0, 60),
      district: district.trim().slice(0, 60),
      village: village.trim().slice(0, 80),
      mobileNumber: digitsOnly,
      landAreaAcres: parsedArea > 0 ? Number(parsedArea.toFixed(2)) : 0,
      mainCrops: mainCrops.length > 0 ? mainCrops : ['Paddy (Rice)'],
      preferredLanguage,
      updatedAt: new Date().toISOString(),
    };

    onSaveProfile(nextProfile);
    if (preferredLanguage !== language.code) {
      setLanguageCode(preferredLanguage);
    }
    setSavedNotice(t('profileSavedToast'));
  };

  const handleConfirmDelete = () => {
    onDeleteProfile();
    setName('');
    setPhotoDataUrl(undefined);
    setStateName('');
    setDistrict('');
    setVillage('');
    setMobileNumber('');
    setLandAreaStr('');
    setMainCrops(['Paddy (Rice)']);
    setPreferredLanguage(language.code);
    setConfirmDelete(false);
    setErrorMsg(null);
    setSavedNotice(t('profileDeletedToast'));
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Intro & Audio Guide */}
      <div className="bg-[#f0f7f2] border border-[#cde0d1] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-base font-semibold text-[#0e281b]">
            {t('profileIntroTitle')}
          </h2>
          <p className="text-sm text-[#355041] leading-relaxed">
            {t('profileIntroBody')}
          </p>
        </div>
        <AudioGuideButton
          id="guide-profile"
          text={t('guideProfile')}
          speech={speech}
          size="sm"
        />
      </div>

      {/* Form Card */}
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-[#dde5de] rounded-xl p-6 space-y-6"
      >
        {/* Optional Profile Photo */}
        <div className="flex flex-wrap items-center gap-5 pb-5 border-b border-[#eaf0eb]">
          <div className="h-20 w-20 rounded-full overflow-hidden border border-[#cde0d1] bg-[#eef5ef] flex items-center justify-center shrink-0">
            {photoDataUrl ? (
              <img
                src={photoDataUrl}
                alt={name || t('profileNameLabel')}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <UserRound className="h-9 w-9 text-[#4f6f5b]" aria-hidden="true" />
            )}
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium text-[#0e281b]">
              {t('profilePhotoLabel')}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#c8d8cb] bg-white text-xs font-medium text-[#0e281b] hover:bg-[#f1f6f2] transition-colors"
              >
                <Camera className="h-3.5 w-3.5 text-[#166534]" aria-hidden="true" />
                <span>{t('profilePhotoUploadBtn')}</span>
              </button>
              {photoDataUrl && (
                <button
                  type="button"
                  onClick={() => setPhotoDataUrl(undefined)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#fecaca] bg-[#fef2f2] text-xs font-medium text-[#991b1b] hover:bg-[#fee2e2] transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('profilePhotoRemoveBtn')}</span>
                </button>
              )}
              <input
                ref={fileRef}
                type="file"
                accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                onChange={(e) => void handlePhotoUpload(e)}
                className="hidden"
              />
            </div>
          </div>
        </div>

        {/* Text Fields */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block space-y-1.5 text-sm font-medium text-[#2c4436]">
            <span>{t('profileNameLabel')} *</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('profileNamePlaceholder')}
              className="w-full min-h-[46px] rounded-lg border border-[#c8d8cb] bg-[#f9fbf9] px-3.5 text-sm text-[#0e281b] focus:outline-none focus:ring-2 focus:ring-[#166534]"
              maxLength={80}
            />
          </label>

          <label className="block space-y-1.5 text-sm font-medium text-[#2c4436]">
            <span>{t('profileMobileLabel')}</span>
            <input
              type="tel"
              inputMode="numeric"
              value={mobileNumber}
              onChange={(e) => setMobileNumber(e.target.value)}
              placeholder={t('profileMobilePlaceholder')}
              className="w-full min-h-[46px] rounded-lg border border-[#c8d8cb] bg-[#f9fbf9] px-3.5 text-sm font-mono text-[#0e281b] focus:outline-none focus:ring-2 focus:ring-[#166534]"
              maxLength={14}
            />
          </label>

          <label className="block space-y-1.5 text-sm font-medium text-[#2c4436]">
            <span>{t('profileStateLabel')}</span>
            <input
              type="text"
              value={stateName}
              onChange={(e) => setStateName(e.target.value)}
              placeholder={t('profileStatePlaceholder')}
              className="w-full min-h-[46px] rounded-lg border border-[#c8d8cb] bg-[#f9fbf9] px-3.5 text-sm text-[#0e281b] focus:outline-none focus:ring-2 focus:ring-[#166534]"
              maxLength={60}
            />
          </label>

          <label className="block space-y-1.5 text-sm font-medium text-[#2c4436]">
            <span>{t('profileDistrictLabel')}</span>
            <input
              type="text"
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              placeholder={t('profileDistrictPlaceholder')}
              className="w-full min-h-[46px] rounded-lg border border-[#c8d8cb] bg-[#f9fbf9] px-3.5 text-sm text-[#0e281b] focus:outline-none focus:ring-2 focus:ring-[#166534]"
              maxLength={60}
            />
          </label>

          <label className="block space-y-1.5 text-sm font-medium text-[#2c4436]">
            <span>{t('profileVillageLabel')}</span>
            <input
              type="text"
              value={village}
              onChange={(e) => setVillage(e.target.value)}
              placeholder={t('profileVillagePlaceholder')}
              className="w-full min-h-[46px] rounded-lg border border-[#c8d8cb] bg-[#f9fbf9] px-3.5 text-sm text-[#0e281b] focus:outline-none focus:ring-2 focus:ring-[#166534]"
              maxLength={80}
            />
          </label>

          <label className="block space-y-1.5 text-sm font-medium text-[#2c4436]">
            <span>{t('profileLandLabel')}</span>
            <input
              type="number"
              min="0"
              step="0.1"
              value={landAreaStr}
              onChange={(e) => setLandAreaStr(e.target.value)}
              placeholder={t('profileLandPlaceholder')}
              className="w-full min-h-[46px] rounded-lg border border-[#c8d8cb] bg-[#f9fbf9] px-3.5 text-sm font-mono text-[#0e281b] focus:outline-none focus:ring-2 focus:ring-[#166534]"
            />
          </label>
        </div>

        {/* Main Crops Multi-select */}
        <div className="space-y-2">
          <p className="text-sm font-medium text-[#2c4436]">{t('profileCropsLabel')}</p>
          <div className="flex flex-wrap gap-2">
            {CROP_CHOICES.map((crop) => {
              const active = mainCrops.includes(crop);
              return (
                <button
                  key={crop}
                  type="button"
                  onClick={() => toggleCrop(crop)}
                  aria-pressed={active}
                  className={`min-h-[42px] px-4 py-2 rounded-lg border text-sm font-medium transition-colors ${
                    active
                      ? 'bg-[#14532d] text-white border-[#14532d]'
                      : 'bg-white text-[#2c4436] border-[#c8d8cb] hover:bg-[#f1f6f2]'
                  }`}
                >
                  {translateCropName(crop)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Preferred Language */}
        <label className="block space-y-1.5 text-sm font-medium text-[#2c4436] max-w-sm">
          <span>{t('profileLangLabel')}</span>
          <select
            value={preferredLanguage}
            onChange={(e) => setPreferredLanguage(e.target.value)}
            className="w-full min-h-[46px] rounded-lg border border-[#c8d8cb] bg-[#f9fbf9] px-3.5 text-sm text-[#0e281b] focus:outline-none focus:ring-2 focus:ring-[#166534]"
          >
            {SUPPORTED_LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.nativeName} ({lang.englishName})
              </option>
            ))}
          </select>
        </label>

        {errorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg bg-[#fef2f2] border border-[#fecaca] p-3.5 text-xs text-[#991b1b]"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        {savedNotice && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-lg bg-[#f0fdf4] border border-[#bbf7d0] p-3.5 text-xs text-[#166534]"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{savedNotice}</span>
          </div>
        )}

        {/* Actions */}
        <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
          <button
            type="submit"
            className="min-h-[48px] px-6 py-2.5 rounded-lg bg-[#0e281b] text-white text-sm font-semibold hover:bg-[#1a4b32] transition-colors"
          >
            {t('profileSaveBtn')}
          </button>

          {profile && !confirmDelete && (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-lg border border-[#fecaca] bg-[#fef2f2] text-[#991b1b] text-xs font-medium hover:bg-[#fee2e2] transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('profileDeleteBtn')}</span>
            </button>
          )}

          {profile && confirmDelete && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg bg-[#fef2f2] border border-[#fecaca] p-2.5">
              <span className="text-xs text-[#991b1b]">{t('profileDeleteConfirm')}</span>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-3 py-1.5 rounded-md bg-[#991b1b] text-white text-xs font-semibold hover:bg-[#7f1d1d]"
              >
                {t('confirm')}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-3 py-1.5 rounded-md bg-white border border-[#d6e0d8] text-[#0e281b] text-xs font-medium"
              >
                {t('cancel')}
              </button>
            </div>
          )}
        </div>
      </form>

      {/* Account & Cloud Sync Card */}
      <div className="bg-white dark:bg-[#112419] border border-[#dde5de] dark:border-[#1e3a2b] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-semibold text-[#0e281b] dark:text-[#ecf4ef]">
              {user ? t('profAccountTitle') : t('profSignInCardTitle')}
            </h3>
            <p className="text-xs text-[#4f6559] dark:text-[#98b5a3] mt-0.5">
              {user ? user.email : t('profSignInCardBody')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {user ? (
              <>
                <span
                  className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold ${
                    emailVerified
                      ? 'bg-[#e9f7ed] text-[#14532d] border-[#b7dfc0] dark:bg-[#133321] dark:text-[#86efac] dark:border-[#245937]'
                      : 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/55 dark:text-amber-200 dark:border-amber-700/60'
                  }`}
                >
                  {emailVerified ? t('authVerifiedBadge') : t('authUnverifiedBadge')}
                </span>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#d6e0d8] dark:border-[#264b36] text-xs font-semibold text-[#1e3528] dark:text-[#dbeee1] hover:bg-[#f0f7f2] dark:hover:bg-white/10"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>{t('authSignOutBtn')}</span>
                </button>
              </>
            ) : (
              onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('auth')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#166534] dark:bg-[#22c55e] text-white dark:text-[#052e16] text-xs font-semibold hover:bg-[#14532d]"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span>{t('profSignInBtn')}</span>
                </button>
              )
            )}
          </div>
        </div>

        {user && !emailVerified && (
          <div
            className={`rounded-lg border p-3 flex flex-wrap items-center justify-between gap-2 text-xs ${
              verifyMsgTone === 'error'
                ? 'bg-red-50 dark:bg-red-950/35 border-red-200 dark:border-red-800/60 text-red-900 dark:text-red-100'
                : 'bg-amber-50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-100'
            }`}
          >
            <span>{verifyMsg || t('authVerifyBannerBody')}</span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={resendingVerify || checkingVerify}
                onClick={async () => {
                  setResendingVerify(true);
                  setVerifyMsg(null);
                  try {
                    const res = await resendVerificationEmail();
                    if (res.ok) {
                      setVerifyMsgTone('success');
                      setVerifyMsg(t('authResendSent'));
                    } else {
                      setVerifyMsgTone('error');
                      const msg =
                        res.errorCode === 'TOO_MANY_REQUESTS'
                          ? t('authErrTooMany')
                          : t('authErrUnknown');
                      setVerifyMsg(res.rawCode ? `${msg} (${res.rawCode})` : msg);
                    }
                  } finally {
                    setResendingVerify(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-amber-700 text-white font-semibold hover:bg-amber-800 disabled:opacity-60"
              >
                {resendingVerify && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{t('authResendBtn')}</span>
              </button>
              <button
                type="button"
                disabled={checkingVerify || resendingVerify}
                onClick={async () => {
                  setCheckingVerify(true);
                  try {
                    const res = await refreshProfile();
                    if (!res.ok) {
                      setVerifyMsgTone('error');
                      setVerifyMsg(
                        res.rawCode ? `${t('authErrNetwork')} (${res.rawCode})` : t('authErrUnknown'),
                      );
                    } else if (res.emailVerified) {
                      setVerifyMsgTone('success');
                      setVerifyMsg(t('authVerifyCheckedSuccess'));
                    } else {
                      setVerifyMsgTone('info');
                      setVerifyMsg(t('authVerifyStillPending'));
                    }
                  } finally {
                    setCheckingVerify(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-amber-400 text-amber-900 dark:text-amber-100 font-semibold hover:bg-amber-100/70 dark:hover:bg-amber-900/30 disabled:opacity-60"
              >
                {checkingVerify && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>
                  {checkingVerify ? t('authVerifyChecking') : t('authRefreshStatusBtn')}
                </span>
              </button>
            </div>
          </div>
        )}

        {user && emailVerified && verifyMsg && verifyMsgTone === 'success' && (
          <div
            role="status"
            className="rounded-lg bg-[#e9f7ed] dark:bg-[#133321] border border-[#b7dfc0] dark:border-[#245937] p-3 flex items-center gap-2 text-xs font-medium text-[#14532d] dark:text-[#86efac]"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{verifyMsg}</span>
          </div>
        )}

        {/* Farm Records Summary */}
        <div className="pt-2 border-t border-[#eaf0eb] dark:border-[#1e3a2b]">
          <div className="flex items-center justify-between mb-2.5">
            <p className="text-xs font-semibold text-[#2c4436] dark:text-[#b9d4c2]">
              {t('profActivitySummaryTitle')}
            </p>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#166534] dark:text-[#86efac] hover:underline"
              >
                <Settings className="h-3.5 w-3.5" />
                <span>{t('profOpenSettingsBtn')}</span>
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {[
              { label: t('profCountCrop'), value: cropCount },
              { label: t('profCountSoil'), value: soilCount },
              { label: t('profCountWater'), value: waterCount },
              { label: t('profCountSat'), value: satelliteCount },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-lg border border-[#e3ece5] dark:border-[#1e3a2b] bg-[#f7faf8] dark:bg-[#0c1d14] p-2.5 text-center"
              >
                <p className="text-lg font-bold text-[#0e281b] dark:text-white tabular-nums">
                  {item.value}
                </p>
                <p className="text-[11px] text-[#567060] dark:text-[#98b5a3] mt-0.5">
                  {item.label}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Saved Field Locations */}
        <div className="pt-2 border-t border-[#eaf0eb] dark:border-[#1e3a2b] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#2c4436] dark:text-[#b9d4c2]">
              {t('profSavedFieldsTitle')}
            </p>
            {fieldLocation && onSaveCurrentField && (
              <button
                type="button"
                onClick={onSaveCurrentField}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#b7dfc0] dark:border-[#245937] bg-[#e9f7ed] dark:bg-[#133321] text-[11px] font-semibold text-[#14532d] dark:text-[#86efac]"
              >
                <MapPin className="h-3 w-3" />
                <span>{t('profSaveCurrentFieldBtn')}</span>
              </button>
            )}
          </div>
          {savedFields.length === 0 ? (
            <p className="text-xs text-[#567060] dark:text-[#98b5a3]">
              {t('profSavedFieldsEmpty')}
            </p>
          ) : (
            <div className="space-y-1.5">
              {savedFields.map((fld) => (
                <div
                  key={fld.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[#e3ece5] dark:border-[#1e3a2b] px-3 py-2 text-xs bg-[#f9fbf9] dark:bg-[#0d1f16]"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#0e281b] dark:text-white truncate">
                      {fld.name}
                    </p>
                    <p className="text-[#567060] dark:text-[#98b5a3] tabular-nums">
                      {fld.latitude.toFixed(4)}°, {fld.longitude.toFixed(4)}°
                    </p>
                  </div>
                  {onDeleteSavedField && (
                    <button
                      type="button"
                      onClick={() => onDeleteSavedField(fld.id)}
                      className="p-1 text-[#6f8577] hover:text-red-600"
                      aria-label={t('soilDeleteBtn')}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Privacy Card */}
      <div className="bg-white dark:bg-[#112419] border border-[#dde5de] dark:border-[#1e3a2b] rounded-xl p-5 flex items-start gap-3">
        <ShieldCheck className="h-5 w-5 text-[#166534] dark:text-[#86efac] shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-1">
          <h3 className="font-display text-sm font-semibold text-[#0e281b] dark:text-[#ecf4ef]">
            {t('profilePrivacyTitle')}
          </h3>
          <p className="text-xs leading-relaxed text-[#4f6559] dark:text-[#98b5a3]">
            {t('profilePrivacyBody')}
          </p>
        </div>
      </div>
    </div>
  );
}
