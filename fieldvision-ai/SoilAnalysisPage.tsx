import React, { useRef, useState } from 'react';
import {
  Camera,
  MapPin,
  FlaskConical,
  AlertTriangle,
  Trash2,
  X,
  CheckCircle2,
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import type {
  CropGrowthStage,
  CropType,
  FieldLocation,
  SoilAnalysisRecord,
  SoilFertilityStatus,
  SoilTypeCategory,
} from '../types/fieldvision';
import { useLanguage } from '../contexts/LanguageContext';
import { prepareCropImageForUpload, ImagePrepError } from '../utils/imageProcessor';
import {
  evaluateSoilFertilityFromLab,
  getFertilityBadgeClass,
  getSoilTypeBadgeClass,
} from '../utils/soilAnalysis';
import { CropSelectDropdown } from '../components/CropSelectDropdown';

interface SoilAnalysisPageProps {
  records: SoilAnalysisRecord[];
  fieldLocation: FieldLocation | null;
  onOpenLocationModal: () => void;
  onSaveRecord: (record: SoilAnalysisRecord) => void;
  onDeleteRecord: (id: string) => void;
}

const GROWTH_STAGES: CropGrowthStage[] = ['initial', 'vegetative', 'flowering', 'maturity'];

export const SoilAnalysisPage: React.FC<SoilAnalysisPageProps> = ({
  records,
  fieldLocation,
  onOpenLocationModal,
  onSaveRecord,
  onDeleteRecord,
}) => {
  const { language, t, translateCropName } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cropType, setCropType] = useState<CropType>('Paddy (Rice)');
  const [growthStage, setGrowthStage] = useState<CropGrowthStage>('vegetative');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [photoMime, setPhotoMime] = useState<string>('image/jpeg');
  const [photoName, setPhotoName] = useState<string>('');
  const [preparingPhoto, setPreparingPhoto] = useState(false);

  // Optional real lab/sensor values — never fabricated
  const [ph, setPh] = useState('');
  const [nitrogen, setNitrogen] = useState('');
  const [phosphorus, setPhosphorus] = useState('');
  const [potassium, setPotassium] = useState('');
  const [organicMatter, setOrganicMatter] = useState('');
  const [labUnit, setLabUnit] = useState('kg/ha');

  const [analyzing, setAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [savedNotice, setSavedNotice] = useState('');
  const [latestResult, setLatestResult] = useState<SoilAnalysisRecord | null>(
    records[0] ?? null,
  );

  const cropLabel = (crop: CropType): string => translateCropName(crop);

  const stageLabel = (stage: CropGrowthStage): string => {
    switch (stage) {
      case 'initial':
        return t('waterStageInitial');
      case 'vegetative':
        return t('waterStageVegetative');
      case 'flowering':
        return t('waterStageFlowering');
      case 'maturity':
        return t('waterStageMaturity');
    }
  };

  const soilTypeLabel = (type: SoilTypeCategory): string => {
    switch (type) {
      case 'Sandy':
        return t('soilTypeSandy');
      case 'Clay':
        return t('soilTypeClay');
      case 'Silt':
        return t('soilTypeSilt');
      case 'Loamy':
        return t('soilTypeLoamy');
      default:
        return t('soilTypeUnknown');
    }
  };

  const fertilityLabel = (status: SoilFertilityStatus): string => {
    switch (status) {
      case 'Fertile':
        return t('soilFertFertile');
      case 'Moderately Fertile':
        return t('soilFertModerate');
      case 'Low Fertility':
        return t('soilFertLow');
      default:
        return t('soilFertTestReq');
    }
  };

  const parseOptNum = (val: string, min: number, max: number): number | null => {
    const trimmed = val.trim();
    if (!trimmed) return null;
    const n = Number(trimmed);
    if (!Number.isFinite(n) || n < min || n > max) return null;
    return n;
  };

  const locationDisplay = fieldLocation
    ? [fieldLocation.village, fieldLocation.district, fieldLocation.state]
        .filter(Boolean)
        .join(', ') || `${fieldLocation.latitude.toFixed(4)}, ${fieldLocation.longitude.toFixed(4)}`
    : '';

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg('');
    setPreparingPhoto(true);
    try {
      const prepared = await prepareCropImageForUpload(file);
      setPreviewUrl(prepared.dataUrl);
      setPhotoMime(prepared.mimeType);
      setPhotoName(prepared.fileName);
    } catch (err) {
      if (err instanceof ImagePrepError && err.code === 'INVALID_TYPE') {
        setErrorMsg(t('photoErrorType'));
      } else if (err instanceof ImagePrepError && err.code === 'TOO_LARGE') {
        setErrorMsg(t('photoErrorSize'));
      } else {
        setErrorMsg(t('photoErrorRead'));
      }
    } finally {
      setPreparingPhoto(false);
    }
  };

  const clearPhoto = () => {
    setPreviewUrl(null);
    setPhotoName('');
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (analyzing) return;
    setErrorMsg('');
    setSavedNotice('');

    const parsedPh = parseOptNum(ph, 0, 14);
    const parsedN = parseOptNum(nitrogen, 0, 10000);
    const parsedP = parseOptNum(phosphorus, 0, 10000);
    const parsedK = parseOptNum(potassium, 0, 10000);
    const parsedOm = parseOptNum(organicMatter, 0, 100);

    const hasLab =
      parsedPh !== null ||
      parsedN !== null ||
      parsedP !== null ||
      parsedK !== null ||
      parsedOm !== null;

    if (!previewUrl && !hasLab) {
      setErrorMsg(t('soilNeedInputErr'));
      return;
    }

    setAnalyzing(true);
    try {
      const response = await fetch('/api/analyze-soil', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: previewUrl || '',
          mimeType: previewUrl ? photoMime : '',
          cropType,
          growthStage,
          locationLabel: locationDisplay,
          ph: parsedPh,
          nitrogen: parsedN,
          phosphorus: parsedP,
          potassium: parsedK,
          organicMatterPercent: parsedOm,
          labUnit,
          targetLanguage: language.englishName,
          targetNativeName: language.nativeName,
          languageCode: language.code,
        }),
      });

      const payload = (await response.json()) as {
        result?: {
          soilType: SoilTypeCategory;
          soilTypeSource: 'visual_estimate' | 'lab_measured' | 'unknown';
          fertilityStatus: SoilFertilityStatus;
          dataSource: 'photo_only' | 'lab_test' | 'combined';
          visualObservations: string[];
          recommendations: string[];
          uncertaintyNote: string;
          ph: number | null;
          nitrogen: number | null;
          phosphorus: number | null;
          potassium: number | null;
          organicMatterPercent: number | null;
          labUnit: string;
          analyzedAt: string;
        };
        error?: string;
      };

      if (!response.ok || !payload.result) {
        setErrorMsg(payload.error || t('soilErrorGeneric'));
        return;
      }

      // Double-check fertility locally to guarantee no fabricated photo-only fertility ever slips through
      const localEval = evaluateSoilFertilityFromLab({
        ph: parsedPh,
        nitrogen: parsedN,
        phosphorus: parsedP,
        potassium: parsedK,
        organicMatterPercent: parsedOm,
      });

      const defaultRecs = [
        t('soilDefaultRec1'),
        t('soilDefaultRec2'),
        t('soilDefaultRec3'),
        t('soilDefaultRec4'),
      ];

      const now = new Date().toISOString();
      const newRecord: SoilAnalysisRecord = {
        id: `soil_${Date.now().toString(36)}`,
        cropType,
        growthStage,
        locationLabel: locationDisplay || undefined,
        latitude: fieldLocation?.latitude ?? null,
        longitude: fieldLocation?.longitude ?? null,
        fileName: photoName || undefined,
        previewDataUrl: previewUrl || undefined,
        soilType: payload.result.soilType,
        soilTypeSource: payload.result.soilTypeSource,
        fertilityStatus: localEval.status,
        dataSource: payload.result.dataSource,
        visualObservations: payload.result.visualObservations,
        recommendations:
          payload.result.recommendations.length > 0
            ? payload.result.recommendations
            : defaultRecs,
        uncertaintyNote: payload.result.uncertaintyNote || t('soilDisclaimerBody'),
        ph: parsedPh,
        nitrogen: parsedN,
        phosphorus: parsedP,
        potassium: parsedK,
        organicMatterPercent: parsedOm,
        labUnit,
        languageCode: language.code,
        analyzedAt: now,
        createdAt: now,
      };

      setLatestResult(newRecord);
      onSaveRecord(newRecord);
      setSavedNotice(t('soilSavedMsg'));
    } catch {
      setErrorMsg(t('soilErrorGeneric'));
    } finally {
      setAnalyzing(false);
    }
  };

  const inputClass =
    'w-full rounded-xl border border-[#d6e2d9] dark:border-[#244432] bg-white dark:bg-[#0d1f16] px-3.5 py-2.5 text-sm text-[#102418] dark:text-[#ecf4ef] placeholder:text-[#7c9485] focus:border-[#1a5632] focus:outline-none focus:ring-2 focus:ring-[#22c55e]/25';

  return (
    <div className="space-y-6">
      {/* Honest Measurement Banner */}
      <div className="rounded-2xl border border-amber-300/80 dark:border-amber-700/50 bg-amber-50/90 dark:bg-amber-950/35 p-4 flex items-start gap-3">
        <ShieldAlert className="h-5 w-5 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5" />
        <div className="text-sm">
          <p className="font-semibold text-amber-950 dark:text-amber-200">
            {t('soilDisclaimerTitle')}
          </p>
          <p className="text-amber-900/90 dark:text-amber-100/85 mt-0.5">
            {t('soilDisclaimerBody')}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Form column */}
        <form
          onSubmit={handleAnalyze}
          className="xl:col-span-6 rounded-2xl border border-[#dce6de] dark:border-[#1e3a2b] bg-white dark:bg-[#112419] p-5 sm:p-6 space-y-5 shadow-sm"
        >
          <div>
            <h2 className="text-lg font-bold text-[#0e281b] dark:text-[#ecf4ef]">
              {t('soilPageTitle')}
            </h2>
            <p className="text-sm text-[#567060] dark:text-[#a2bda9] mt-0.5">
              {t('soilPageSub')}
            </p>
          </div>

          {/* Soil photo upload */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[#2e4a39] dark:text-[#b9d4c2]">
              {t('soilUploadLabel')}
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              className="hidden"
            />
            {previewUrl ? (
              <div className="relative rounded-xl overflow-hidden border border-[#d6e2d9] dark:border-[#244432]">
                <img
                  src={previewUrl}
                  alt={photoName || t('soilUploadLabel')}
                  className="w-full h-48 object-cover"
                />
                <button
                  type="button"
                  onClick={clearPhoto}
                  className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-lg bg-[#0e281b]/85 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0e281b]"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>{t('soilRemovePhoto')}</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={preparingPhoto}
                className="w-full rounded-xl border-2 border-dashed border-[#b9d2bf] dark:border-[#2c533c] bg-[#f5faf6] dark:bg-[#0c1d14] hover:border-[#166534] dark:hover:border-[#4ade80] px-4 py-6 flex flex-col items-center gap-2 text-center transition-colors"
              >
                {preparingPhoto ? (
                  <Loader2 className="h-6 w-6 animate-spin text-[#166534] dark:text-[#86efac]" />
                ) : (
                  <Camera className="h-6 w-6 text-[#166534] dark:text-[#86efac]" />
                )}
                <span className="text-sm font-semibold text-[#0e281b] dark:text-[#ecf4ef]">
                  {t('soilUploadLabel')}
                </span>
                <span className="text-xs text-[#567060] dark:text-[#98b5a3] max-w-sm">
                  {t('soilUploadHint')}
                </span>
              </button>
            )}
          </div>

          {/* Location picker */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-[#dce6de] dark:border-[#1e3a2b] bg-[#f7faf8] dark:bg-[#0c1d14] p-3.5">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#2e4a39] dark:text-[#b9d4c2]">
                {t('soilLocationLabel')}
              </p>
              <p className="text-sm text-[#0e281b] dark:text-[#ecf4ef] truncate mt-0.5">
                {locationDisplay || t('soilNotMeasured')}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenLocationModal}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#b7dfc0] dark:border-[#245937] bg-white dark:bg-[#143020] px-3 py-2 text-xs font-semibold text-[#14532d] dark:text-[#86efac] hover:bg-[#e9f7ed] shrink-0 whitespace-nowrap"
            >
              <MapPin className="h-3.5 w-3.5" />
              <span>{t('soilSelectLocationBtn')}</span>
            </button>
          </div>

          {/* Crop & growth stage */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#2e4a39] dark:text-[#b9d4c2] mb-1.5">
                {t('soilCropLabel')}
              </label>
              <CropSelectDropdown
                value={cropType}
                onChange={setCropType}
                ariaLabel={t('soilCropLabel')}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#2e4a39] dark:text-[#b9d4c2] mb-1.5">
                {t('soilGrowthStageLabel')}
              </label>
              <select
                value={growthStage}
                onChange={(e) => setGrowthStage(e.target.value as CropGrowthStage)}
                className={inputClass}
              >
                {GROWTH_STAGES.map((stage) => (
                  <option key={stage} value={stage}>
                    {stageLabel(stage)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Optional Lab Test Values */}
          <div className="rounded-xl border border-[#dce6de] dark:border-[#1e3a2b] p-4 space-y-3 bg-[#f9fbf9] dark:bg-[#0d1f16]">
            <div className="flex items-start gap-2.5">
              <FlaskConical className="h-4 w-4 text-[#166534] dark:text-[#86efac] shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-[#0e281b] dark:text-[#ecf4ef]">
                  {t('soilLabSectionTitle')}
                </p>
                <p className="text-xs text-[#567060] dark:text-[#98b5a3] mt-0.5">
                  {t('soilLabSectionSub')}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#2e4a39] dark:text-[#b9d4c2] mb-1">
                  {t('soilPhLabel')}
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max="14"
                  value={ph}
                  onChange={(e) => setPh(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#2e4a39] dark:text-[#b9d4c2] mb-1">
                  {t('soilNLabel')}
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={nitrogen}
                  onChange={(e) => setNitrogen(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#2e4a39] dark:text-[#b9d4c2] mb-1">
                  {t('soilPLabel')}
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={phosphorus}
                  onChange={(e) => setPhosphorus(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#2e4a39] dark:text-[#b9d4c2] mb-1">
                  {t('soilKLabel')}
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={potassium}
                  onChange={(e) => setPotassium(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#2e4a39] dark:text-[#b9d4c2] mb-1">
                  {t('soilOmLabel')}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  value={organicMatter}
                  onChange={(e) => setOrganicMatter(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#2e4a39] dark:text-[#b9d4c2] mb-1">
                  {t('soilUnitLabel')}
                </label>
                <select
                  value={labUnit}
                  onChange={(e) => setLabUnit(e.target.value)}
                  className={inputClass}
                >
                  <option value="kg/ha">kg/ha</option>
                  <option value="ppm">ppm</option>
                </select>
              </div>
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 p-3 text-sm text-red-900 dark:text-red-200 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {savedNotice && (
            <div className="rounded-xl border border-[#b7dfc0] dark:border-[#245937] bg-[#e9f7ed] dark:bg-[#133321] p-3 text-sm text-[#14532d] dark:text-[#86efac] flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{savedNotice}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={analyzing}
            className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#166534] hover:bg-[#14532d] dark:bg-[#22c55e] dark:hover:bg-[#4ade80] text-white dark:text-[#091c12] font-semibold text-sm transition-colors disabled:opacity-60"
          >
            {analyzing && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{analyzing ? t('soilAnalyzingBtn') : t('soilAnalyzeBtn')}</span>
          </button>
        </form>

        {/* Results column */}
        <div className="xl:col-span-6 space-y-5">
          {latestResult && (
            <div className="rounded-2xl border border-[#dce6de] dark:border-[#1e3a2b] bg-white dark:bg-[#112419] p-5 sm:p-6 space-y-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-bold text-[#0e281b] dark:text-[#ecf4ef]">
                  {t('soilResultTitle')}
                </h3>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-md border border-[#cfe0d3] dark:border-[#264b36] bg-[#f3f8f4] dark:bg-[#0d1f16] text-[#274c36] dark:text-[#b7dec2]">
                  {latestResult.dataSource === 'combined'
                    ? t('soilSourceCombined')
                    : latestResult.dataSource === 'lab_test'
                      ? t('soilSourceLab')
                      : t('soilSourcePhotoOnly')}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-[#e3ece5] dark:border-[#1e3a2b] p-3.5 bg-[#f9fbf9] dark:bg-[#0d1f16]">
                  <p className="text-xs text-[#567060] dark:text-[#98b5a3] mb-1.5">
                    {t('soilTypeLabel')}
                  </p>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex px-2.5 py-1 rounded-md border text-xs font-semibold ${getSoilTypeBadgeClass(latestResult.soilType)}`}
                    >
                      {soilTypeLabel(latestResult.soilType)}
                    </span>
                    <span className="text-[11px] font-medium text-[#567060] dark:text-[#98b5a3]">
                      {latestResult.soilTypeSource === 'lab_measured'
                        ? t('soilLabMeasuredTag')
                        : latestResult.soilTypeSource === 'visual_estimate'
                          ? t('soilVisualEstimateTag')
                          : ''}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl border border-[#e3ece5] dark:border-[#1e3a2b] p-3.5 bg-[#f9fbf9] dark:bg-[#0d1f16]">
                  <p className="text-xs text-[#567060] dark:text-[#98b5a3] mb-1.5">
                    {t('soilFertilityLabel')}
                  </p>
                  <span
                    className={`inline-flex px-2.5 py-1 rounded-md border text-xs font-semibold ${getFertilityBadgeClass(latestResult.fertilityStatus)}`}
                  >
                    {fertilityLabel(latestResult.fertilityStatus)}
                  </span>
                </div>
              </div>

              {latestResult.fertilityStatus === 'Soil Testing Required' && (
                <div className="rounded-xl border border-sky-300 dark:border-sky-800/60 bg-sky-50 dark:bg-sky-950/35 p-3.5 text-xs text-sky-900 dark:text-sky-200">
                  {t('soilTestRecommendedBanner')}
                </div>
              )}

              {/* Lab Measurements Grid */}
              <div>
                <p className="text-xs font-semibold text-[#2e4a39] dark:text-[#b9d4c2] mb-2">
                  {t('soilMeasuredValuesTitle')}
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  {[
                    { label: 'pH', val: latestResult.ph !== null ? String(latestResult.ph) : null },
                    {
                      label: 'N',
                      val:
                        latestResult.nitrogen !== null
                          ? `${latestResult.nitrogen} ${latestResult.labUnit}`
                          : null,
                    },
                    {
                      label: 'P',
                      val:
                        latestResult.phosphorus !== null
                          ? `${latestResult.phosphorus} ${latestResult.labUnit}`
                          : null,
                    },
                    {
                      label: 'K',
                      val:
                        latestResult.potassium !== null
                          ? `${latestResult.potassium} ${latestResult.labUnit}`
                          : null,
                    },
                    {
                      label: 'OM',
                      val:
                        latestResult.organicMatterPercent !== null
                          ? `${latestResult.organicMatterPercent}%`
                          : null,
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-lg border border-[#e3ece5] dark:border-[#1e3a2b] bg-[#f7faf8] dark:bg-[#0c1d14] p-2.5 text-center"
                    >
                      <p className="text-[11px] font-semibold text-[#567060] dark:text-[#98b5a3]">
                        {item.label}
                      </p>
                      <p className="text-xs font-bold text-[#0e281b] dark:text-[#ecf4ef] mt-1 tabular-nums">
                        {item.val ?? t('soilNotMeasured')}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {latestResult.visualObservations.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-[#2e4a39] dark:text-[#b9d4c2] mb-1.5">
                    {t('soilObsTitle')}
                  </p>
                  <ul className="space-y-1.5 text-sm text-[#243d2e] dark:text-[#d6e8dc] list-disc pl-5">
                    {latestResult.visualObservations.map((obs, idx) => (
                      <li key={idx}>{obs}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div>
                <p className="text-xs font-semibold text-[#2e4a39] dark:text-[#b9d4c2] mb-1.5">
                  {t('soilRecsTitle')}
                </p>
                <ul className="space-y-1.5 text-sm text-[#243d2e] dark:text-[#d6e8dc] list-disc pl-5">
                  {latestResult.recommendations.map((rec, idx) => (
                    <li key={idx}>{rec}</li>
                  ))}
                </ul>
              </div>

              {latestResult.uncertaintyNote && (
                <div className="rounded-xl bg-[#f3f6f4] dark:bg-[#0c1d14] border border-[#dce6de] dark:border-[#1e3a2b] p-3 text-xs text-[#4b6355] dark:text-[#9ebaa7]">
                  <span className="font-semibold">{t('soilUncertaintyTitle')}: </span>
                  {latestResult.uncertaintyNote}
                </div>
              )}
            </div>
          )}

          {/* History list */}
          <div className="rounded-2xl border border-[#dce6de] dark:border-[#1e3a2b] bg-white dark:bg-[#112419] p-5 shadow-sm">
            <h3 className="text-base font-bold text-[#0e281b] dark:text-[#ecf4ef] mb-3">
              {t('soilHistoryTitle')}
            </h3>
            {records.length === 0 ? (
              <p className="text-sm text-[#567060] dark:text-[#98b5a3]">
                {t('soilHistoryEmpty')}
              </p>
            ) : (
              <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                {records.map((rec) => (
                  <div
                    key={rec.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-[#e3ece5] dark:border-[#1e3a2b] p-3 bg-[#f9fbf9] dark:bg-[#0d1f16]"
                  >
                    <button
                      type="button"
                      onClick={() => setLatestResult(rec)}
                      className="text-left min-w-0 flex-1"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[#0e281b] dark:text-[#ecf4ef]">
                          {cropLabel(rec.cropType)}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${getFertilityBadgeClass(rec.fertilityStatus)}`}
                        >
                          {fertilityLabel(rec.fertilityStatus)}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${getSoilTypeBadgeClass(rec.soilType)}`}
                        >
                          {soilTypeLabel(rec.soilType)}
                        </span>
                      </div>
                      <p className="text-xs text-[#567060] dark:text-[#98b5a3] mt-1">
                        {new Date(rec.createdAt).toLocaleDateString()}
                        {rec.locationLabel ? ` · ${rec.locationLabel}` : ''}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteRecord(rec.id);
                        if (latestResult?.id === rec.id) {
                          setLatestResult(records.find((r) => r.id !== rec.id) ?? null);
                        }
                      }}
                      className="p-1.5 rounded-lg text-[#6f8577] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                      aria-label={t('soilDeleteBtn')}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
