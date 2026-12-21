import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Loader2,
  MapPin,
  Navigation,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type { FieldLocation } from '../types/fieldvision';
import { useLanguage } from '../contexts/LanguageContext';
import { reverseGeocodeCoords } from '../services/satelliteProvider';

interface LocationConsentModalProps {
  open: boolean;
  currentLocation: FieldLocation | null;
  onClose: () => void;
  onSaveLocation: (loc: FieldLocation) => void;
  onClearLocation?: () => void;
}

export function LocationConsentModal({
  open,
  currentLocation,
  onClose,
  onSaveLocation,
  onClearLocation,
}: LocationConsentModalProps) {
  const { language, t } = useLanguage();
  const [mode, setMode] = useState<'consent' | 'manual'>('consent');
  const [locating, setLocating] = useState(false);
  const [savingManual, setSavingManual] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [latStr, setLatStr] = useState('');
  const [lngStr, setLngStr] = useState('');
  const [village, setVillage] = useState('');
  const [mandal, setMandal] = useState('');
  const [district, setDistrict] = useState('');
  const [stateName, setStateName] = useState('');

  // Sync form strictly with the user's saved location (or empty if unset — never hardcoded Guntur!)
  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setMode('consent');
    if (currentLocation) {
      setLatStr(String(currentLocation.latitude.toFixed(6)));
      setLngStr(String(currentLocation.longitude.toFixed(6)));
      setVillage(currentLocation.village ?? '');
      setMandal(currentLocation.mandal ?? '');
      setDistrict(currentLocation.district ?? '');
      setStateName(currentLocation.state ?? '');
    } else {
      setLatStr('');
      setLngStr('');
      setVillage('');
      setMandal('');
      setDistrict('');
      setStateName('');
    }
  }, [open, currentLocation]);

  if (!open) return null;

  const handleRequestGps = () => {
    setErrorMsg(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setErrorMsg(t('gpsUnsupportedMsg'));
      setMode('manual');
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const accuracy =
          typeof pos.coords.accuracy === 'number' && Number.isFinite(pos.coords.accuracy)
            ? Math.round(pos.coords.accuracy)
            : undefined;

        const geo = await reverseGeocodeCoords(lat, lng, language.code).catch(
          () => ({} as { village?: string; mandal?: string; district?: string; state?: string }),
        );

        const nextLoc: FieldLocation = {
          latitude: lat,
          longitude: lng,
          accuracyMeters: accuracy,
          village: geo.village || undefined,
          mandal: geo.mandal || undefined,
          district: geo.district || undefined,
          state: geo.state || undefined,
          source: 'gps',
          consentGranted: true,
          updatedAt: new Date().toISOString(),
        };
        setLocating(false);
        onSaveLocation(nextLoc);
        onClose();
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setErrorMsg(t('gpsDeniedMsg'));
        } else if (err.code === err.TIMEOUT) {
          setErrorMsg(t('gpsTimeoutMsg'));
        } else {
          setErrorMsg(t('gpsUnavailableMsg'));
        }
        setMode('manual');
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      },
    );
  };

  const handleSaveManual = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const lat = Number(latStr);
    const lng = Number(lngStr);
    if (
      !latStr.trim() ||
      !lngStr.trim() ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      setErrorMsg(t('gpsInvalidCoordsErr'));
      return;
    }

    setSavingManual(true);
    try {
      let resolvedVillage = village.trim();
      let resolvedMandal = mandal.trim();
      let resolvedDistrict = district.trim();
      let resolvedState = stateName.trim();

      if (!resolvedVillage || !resolvedMandal || !resolvedDistrict || !resolvedState) {
        const geo = await reverseGeocodeCoords(lat, lng, language.code).catch(
          () => ({} as { village?: string; mandal?: string; district?: string; state?: string }),
        );
        resolvedVillage = resolvedVillage || geo.village || '';
        resolvedMandal = resolvedMandal || geo.mandal || '';
        resolvedDistrict = resolvedDistrict || geo.district || '';
        resolvedState = resolvedState || geo.state || '';
      }

      onSaveLocation({
        latitude: Number(lat.toFixed(6)),
        longitude: Number(lng.toFixed(6)),
        village: resolvedVillage || undefined,
        mandal: resolvedMandal || undefined,
        district: resolvedDistrict || undefined,
        state: resolvedState || undefined,
        source: 'manual',
        consentGranted: true,
        updatedAt: new Date().toISOString(),
      });
      onClose();
    } finally {
      setSavingManual(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#07150e]/60 backdrop-blur-[1px] p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t('gpsConsentTitle')}
    >
      <div className="w-full max-w-lg bg-white rounded-2xl border border-[#dde5de] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 py-4 bg-[#0e281b] text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <MapPin className="h-5 w-5 text-[#86efac] shrink-0" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold truncate">
              {mode === 'consent' ? t('gpsConsentTitle') : t('gpsManualHeading')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#d7e8dc] hover:bg-white/10 hover:text-white transition-colors"
            aria-label={t('obsModalClose')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {mode === 'consent' ? (
            <>
              <p className="text-sm leading-relaxed text-[#2c4436]">
                {t('gpsConsentBody')}
              </p>

              <div className="rounded-xl bg-[#f0f7f2] border border-[#cde0d1] p-3.5 flex items-start gap-2.5 text-xs text-[#1e3d2b]">
                <ShieldCheck className="h-4 w-4 text-[#166534] shrink-0 mt-0.5" aria-hidden="true" />
                <p className="leading-relaxed">{t('gpsConsentPrivacy')}</p>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-lg bg-[#fef2f2] border border-[#fecaca] p-3 flex items-start gap-2 text-xs text-[#991b1b]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleRequestGps}
                  disabled={locating}
                  className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#14532d] text-white text-sm font-semibold hover:bg-[#0e281b] disabled:opacity-60 transition-colors"
                >
                  {locating ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>{t('gpsLocating')}</span>
                    </>
                  ) : (
                    <>
                      <Navigation className="h-4 w-4 text-[#86efac]" aria-hidden="true" />
                      <span>{t('gpsUseMyLocationBtn')}</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setMode('manual');
                  }}
                  disabled={locating}
                  className="flex-1 min-h-[48px] px-4 py-2.5 rounded-xl border border-[#c8d8cb] bg-white text-[#0e281b] text-sm font-medium hover:bg-[#f1f6f2] transition-colors"
                >
                  {t('gpsManualInsteadBtn')}
                </button>
              </div>

              {currentLocation && onClearLocation && (
                <div className="pt-2 border-t border-[#eaf0eb] flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      onClearLocation();
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#991b1b] hover:underline"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('gpsClearLocationBtn')}</span>
                  </button>
                </div>
              )}
            </>
          ) : (
            <form onSubmit={(e) => void handleSaveManual(e)} className="space-y-4">
              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-lg bg-[#fffbeb] border border-[#fde68a] p-3 flex items-start gap-2 text-xs text-[#78350f]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#b45309]" aria-hidden="true" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <p className="text-xs text-[#4f6559] leading-relaxed">
                {t('gpsManualHint')}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1 text-xs font-medium text-[#2c4436]">
                  <span>{t('gpsLatLabel')} *</span>
                  <input
                    type="number"
                    step="0.000001"
                    value={latStr}
                    onChange={(e) => setLatStr(e.target.value)}
                    placeholder="e.g., 17.385044"
                    className="w-full min-h-[44px] rounded-lg border border-[#c8d8cb] bg-[#f9fbf9] px-3 text-sm font-mono text-[#0e281b] focus:outline-none focus:ring-2 focus:ring-[#166534]"
                    required
                  />
                </label>
                <label className="block space-y-1 text-xs font-medium text-[#2c4436]">
                  <span>{t('gpsLngLabel')} *</span>
                  <input
                    type="number"
                    step="0.000001"
                    value={lngStr}
                    onChange={(e) => setLngStr(e.target.value)}
                    placeholder="e.g., 78.486671"
                    className="w-full min-h-[44px] rounded-lg border border-[#c8d8cb] bg-[#f9fbf9] px-3 text-sm font-mono text-[#0e281b] focus:outline-none focus:ring-2 focus:ring-[#166534]"
                    required
                  />
                </label>
                <label className="block space-y-1 text-xs font-medium text-[#2c4436]">
                  <span>{t('gpsVillageLabel')}</span>
                  <input
                    type="text"
                    value={village}
                    onChange={(e) => setVillage(e.target.value)}
                    maxLength={80}
                    className="w-full min-h-[44px] rounded-lg border border-[#c8d8cb] bg-[#f9fbf9] px-3 text-sm text-[#0e281b] focus:outline-none focus:ring-2 focus:ring-[#166534]"
                  />
                </label>
                <label className="block space-y-1 text-xs font-medium text-[#2c4436]">
                  <span>{t('gpsMandalLabel')}</span>
                  <input
                    type="text"
                    value={mandal}
                    onChange={(e) => setMandal(e.target.value)}
                    maxLength={80}
                    className="w-full min-h-[44px] rounded-lg border border-[#c8d8cb] bg-[#f9fbf9] px-3 text-sm text-[#0e281b] focus:outline-none focus:ring-2 focus:ring-[#166534]"
                  />
                </label>
                <label className="block space-y-1 text-xs font-medium text-[#2c4436]">
                  <span>{t('gpsDistrictLabel')}</span>
                  <input
                    type="text"
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    maxLength={60}
                    className="w-full min-h-[44px] rounded-lg border border-[#c8d8cb] bg-[#f9fbf9] px-3 text-sm text-[#0e281b] focus:outline-none focus:ring-2 focus:ring-[#166534]"
                  />
                </label>
                <label className="block space-y-1 text-xs font-medium text-[#2c4436]">
                  <span>{t('gpsStateLabel')}</span>
                  <input
                    type="text"
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    maxLength={60}
                    className="w-full min-h-[44px] rounded-lg border border-[#c8d8cb] bg-[#f9fbf9] px-3 text-sm text-[#0e281b] focus:outline-none focus:ring-2 focus:ring-[#166534]"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setMode('consent');
                  }}
                  className="text-xs font-medium text-[#166534] hover:underline"
                >
                  {t('gpsUseMyLocationBtn')}
                </button>
                <button
                  type="submit"
                  disabled={savingManual}
                  className="min-h-[46px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0e281b] text-white text-sm font-semibold hover:bg-[#1a4b32] disabled:opacity-60 transition-colors"
                >
                  {savingManual && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  <span>{t('gpsSaveManualBtn')}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
