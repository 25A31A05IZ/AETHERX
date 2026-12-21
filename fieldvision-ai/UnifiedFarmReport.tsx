import { useRef, useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Droplets,
  FileDown,
  FlaskConical,
  HelpCircle,
  Layers,
  Loader2,
  MapPin,
  ShieldAlert,
  Sprout,
  Upload,
  UserRound,
  X,
} from 'lucide-react';
import type {
  AnalyzedPhotoRecord,
  ConfidenceLevel,
  CropGrowthStage,
  FarmerProfile,
  FieldLocation,
  IrrigationMethod,
  ProblemCategory,
  SeverityLevel,
  SoilAnalysisRecord,
  SoilAnalysisResult,
  SoilTypeCategory,
  WaterManagementRecord,
} from '../types/fieldvision';
import { useLanguage } from '../contexts/LanguageContext';
import { useSettings } from '../contexts/SettingsContext';
import { CropHealthStatusBar } from './CropHealthStatusBar';
import { getCropHealthStatusMeta } from '../utils/cropHealthStatus';
import { prepareCropImageForUpload } from '../utils/imageProcessor';

export type UnifiedSectionStatusCode =
  | 'available'
  | 'info_required'
  | 'expert_required'
  | 'inconclusive';

interface UnifiedFarmReportProps {
  record: AnalyzedPhotoRecord;
  farmerProfile: FarmerProfile | null;
  fieldLocation: FieldLocation | null;
  onOpenDetails: (record: AnalyzedPhotoRecord) => void;
  onOpenLocationModal: () => void;
  onUpdateSoil: (photoId: string, soil: SoilAnalysisRecord) => void;
  onUpdateWater: (photoId: string, water: WaterManagementRecord) => void;
  onDownloadCompletePdf: () => void;
  pdfBusy: boolean;
  pdfNotice: { type: 'ok' | 'err'; text: string } | null;
}

const IRRIGATION_METHODS: IrrigationMethod[] = [
  'drip',
  'sprinkler',
  'furrow',
  'flood',
  'rainfed',
  'other',
];

const SOIL_TYPES: SoilTypeCategory[] = ['Unknown', 'Sandy', 'Clay', 'Silt', 'Loamy'];

function statusBadgeStyle(code: UnifiedSectionStatusCode): string {
  switch (code) {
    case 'available':
      return 'bg-[#e8f6ec] dark:bg-[#133321] border-[#a7dfc0] dark:border-[#245937] text-[#14532d] dark:text-[#86efac]';
    case 'info_required':
      return 'bg-[#fffbeb] dark:bg-amber-950/35 border-[#fde68a] dark:border-amber-800/50 text-[#92400e] dark:text-amber-300';
    case 'expert_required':
      return 'bg-[#fef2f2] dark:bg-red-950/35 border-[#fecaca] dark:border-red-800/50 text-[#991b1b] dark:text-red-300';
    case 'inconclusive':
      return 'bg-[#f1f5f2] dark:bg-white/10 border-[#cfd8d1] dark:border-white/15 text-[#41574b] dark:text-[#cbd8cf]';
  }
}

function StatusBadgeIcon({ code }: { code: UnifiedSectionStatusCode }) {
  switch (code) {
    case 'available':
      return <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
    case 'info_required':
      return <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
    case 'expert_required':
      return <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
    case 'inconclusive':
      return <HelpCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
  }
}

export function UnifiedFarmReport({
  record,
  farmerProfile,
  fieldLocation,
  onOpenDetails,
  onOpenLocationModal,
  onUpdateSoil,
  onUpdateWater,
  onDownloadCompletePdf,
  pdfBusy,
  pdfNotice,
}: UnifiedFarmReportProps) {
  const { language, t, translatePlotName, translateCropName } = useLanguage();
  const { formatDateTime } = useSettings();
  const soilFileRef = useRef<HTMLInputElement | null>(null);

  // Inline soil update form state
  const [showSoilForm, setShowSoilForm] = useState(false);
  const [soilPhotoDataUrl, setSoilPhotoDataUrl] = useState<string>('');
  const [soilPhotoName, setSoilPhotoName] = useState<string>('');
  const [soilPhotoMime, setSoilPhotoMime] = useState<string>('image/jpeg');
  const [phInput, setPhInput] = useState('');
  const [nInput, setNInput] = useState('');
  const [pInput, setPInput] = useState('');
  const [kInput, setKInput] = useState('');
  const [omInput, setOmInput] = useState('');
  const [labUnit, setLabUnit] = useState('kg/ha');
  const [soilBusy, setSoilBusy] = useState(false);
  const [soilErr, setSoilErr] = useState<string | null>(null);

  // Inline water update form state
  const [showWaterForm, setShowWaterForm] = useState(false);
  const [areaAcresInput, setAreaAcresInput] = useState(
    farmerProfile?.landAreaAcres && farmerProfile.landAreaAcres > 0
      ? String(farmerProfile.landAreaAcres)
      : '',
  );
  const [waterSoilType, setWaterSoilType] = useState<SoilTypeCategory>(
    record.soilResult?.soilType || record.analysis.visibleSoilTypeGuess || 'Unknown',
  );
  const [waterMethod, setWaterMethod] = useState<IrrigationMethod>('drip');
  const [waterLastDate, setWaterLastDate] = useState('');
  const [waterSuppliedValue, setWaterSuppliedValue] = useState('');
  const [waterSuppliedUnit, setWaterSuppliedUnit] = useState<'litres' | 'mm'>('litres');
  const [waterMoisture, setWaterMoisture] = useState('');
  const [waterRainfall, setWaterRainfall] = useState('');
  const [waterBusy, setWaterBusy] = useState(false);
  const [waterErr, setWaterErr] = useState<string | null>(null);

  const { analysis, soilResult, waterResult } = record;
  const chdMeta = getCropHealthStatusMeta(analysis);

  const stageLabel = (stage?: CropGrowthStage): string => {
    switch (stage) {
      case 'initial':
        return t('waterStageInitial');
      case 'vegetative':
        return t('waterStageVegetative');
      case 'flowering':
        return t('waterStageFlowering');
      case 'maturity':
        return t('waterStageMaturity');
      default:
        return t('unifiedUnknownStage');
    }
  };

  const soilTypeLabel = (st?: SoilTypeCategory): string => {
    switch (st) {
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

  const fertilityLabel = (status?: SoilAnalysisRecord['fertilityStatus']): string => {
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

  const waterStatusLabel = (status?: WaterManagementRecord['supplyStatus']): string => {
    switch (status) {
      case 'Water Supplied':
        return t('waterStatusSupplied');
      case 'No Irrigation Recorded':
        return t('waterStatusNone');
      case 'Monitoring Required':
        return t('waterStatusMonitor');
      default:
        return t('waterStatusInsufficient');
    }
  };

  const methodLabel = (m: IrrigationMethod): string => {
    switch (m) {
      case 'drip':
        return t('waterMethodDrip');
      case 'sprinkler':
        return t('waterMethodSprinkler');
      case 'furrow':
        return t('waterMethodFurrow');
      case 'flood':
        return t('waterMethodFlood');
      case 'rainfed':
        return t('waterMethodRainfed');
      default:
        return t('waterMethodOther');
    }
  };

  const confLabel = (lvl?: ConfidenceLevel) => {
    if (lvl === 'high') return t('confHigh');
    if (lvl === 'medium') return t('confMedium');
    return t('confLow');
  };

  const sevLabel = (lvl?: SeverityLevel) => {
    if (lvl === 'high') return t('sevHigh');
    if (lvl === 'medium') return t('sevMedium');
    if (lvl === 'low') return t('sevLow');
    return t('sevNone');
  };

  const probLabel = (cat?: ProblemCategory) => {
    switch (cat) {
      case 'none':
        return t('probNone');
      case 'disease':
        return t('probDisease');
      case 'pest':
        return t('probPest');
      case 'nutrient_deficiency':
        return t('probNutrient');
      case 'environmental_stress':
        return t('probStress');
      default:
        return t('probUnclear');
    }
  };

  const statusTextFor = (code: UnifiedSectionStatusCode): string => {
    switch (code) {
      case 'available':
        return t('unifiedStatusAvailable');
      case 'info_required':
        return t('unifiedStatusInfoReq');
      case 'expert_required':
        return t('unifiedStatusExpertReq');
      case 'inconclusive':
        return t('unifiedStatusInconclusive');
    }
  };

  // Compute honest section statuses
  const expertNeeded = Boolean(
    analysis.expertVerificationRequired || chdMeta.code === 'expert_verification',
  );
  const cropStatusCode: UnifiedSectionStatusCode = !analysis.isPhotoClear
    ? 'inconclusive'
    : expertNeeded
      ? 'expert_required'
      : chdMeta.code === 'inconclusive'
        ? 'inconclusive'
        : 'available';

  const hasLabSoil = Boolean(
    soilResult && (soilResult.dataSource === 'lab_test' || soilResult.dataSource === 'combined'),
  );
  const soilStatusCode: UnifiedSectionStatusCode = hasLabSoil
    ? 'available'
    : 'info_required';

  const waterStatusCode: UnifiedSectionStatusCode = waterResult
    ? waterResult.supplyStatus === 'Insufficient Data'
      ? 'info_required'
      : 'available'
    : 'info_required';

  const locDisplay = record.location
    ? [
        record.location.village,
        record.location.mandal,
        record.location.district,
        record.location.state,
      ]
        .filter(Boolean)
        .join(', ') ||
      `${record.location.latitude.toFixed(5)}°, ${record.location.longitude.toFixed(5)}°`
    : fieldLocation
      ? [fieldLocation.village, fieldLocation.district, fieldLocation.state]
          .filter(Boolean)
          .join(', ') ||
        `${fieldLocation.latitude.toFixed(5)}°, ${fieldLocation.longitude.toFixed(5)}°`
      : t('gpsNotSet');

  const confirmedList =
    analysis.confirmedObservations?.length
      ? analysis.confirmedObservations
      : analysis.visibleObservations || [];
  const predictedList =
    analysis.possiblePredictions?.length
      ? analysis.possiblePredictions
      : analysis.possibleSymptoms || [];
  const visualSoilObs = analysis.visibleSoilCharacteristics || [];
  const visualWaterCues = analysis.visibleWaterStressSigns || [];

  const handleSoilPhotoSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setSoilErr(null);
    try {
      const prepared = await prepareCropImageForUpload(file);
      setSoilPhotoDataUrl(prepared.dataUrl);
      setSoilPhotoName(prepared.fileName);
      setSoilPhotoMime(prepared.mimeType);
    } catch {
      setSoilErr(t('photoErrorRead'));
    }
  };

  const handleSubmitSoilUpdate = async () => {
    setSoilErr(null);
    const parseOpt = (val: string): number | null => {
      const trimmed = val.trim();
      if (!trimmed) return null;
      const n = Number(trimmed);
      return Number.isFinite(n) ? n : null;
    };
    const ph = parseOpt(phInput);
    const nitrogen = parseOpt(nInput);
    const phosphorus = parseOpt(pInput);
    const potassium = parseOpt(kInput);
    const organicMatterPercent = parseOpt(omInput);

    const hasLab =
      ph !== null ||
      nitrogen !== null ||
      phosphorus !== null ||
      potassium !== null ||
      organicMatterPercent !== null;

    if (!soilPhotoDataUrl && !hasLab) {
      setSoilErr(t('soilNeedInputErr'));
      return;
    }

    setSoilBusy(true);
    try {
      const res = await fetch('/api/analyze-soil', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cropType: record.cropType,
          growthStage: record.growthStage || 'vegetative',
          locationLabel: locDisplay === t('gpsNotSet') ? '' : locDisplay,
          ph,
          nitrogen,
          phosphorus,
          potassium,
          organicMatterPercent,
          labUnit,
          imageBase64: soilPhotoDataUrl || undefined,
          mimeType: soilPhotoDataUrl ? soilPhotoMime : undefined,
          targetLanguage: language.englishName,
          targetNativeName: language.nativeName,
          languageCode: language.code,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        result?: SoilAnalysisResult;
        error?: string;
      } | null;
      if (!res.ok || !data?.result) {
        setSoilErr(data?.error || t('soilErrorGeneric'));
        return;
      }
      const nextSoil: SoilAnalysisRecord = {
        ...data.result,
        id: `soil-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        cropType: record.cropType,
        growthStage: record.growthStage || 'vegetative',
        locationLabel: locDisplay === t('gpsNotSet') ? undefined : locDisplay,
        latitude: record.location?.latitude ?? fieldLocation?.latitude ?? null,
        longitude: record.location?.longitude ?? fieldLocation?.longitude ?? null,
        fileName: soilPhotoName || undefined,
        previewDataUrl: soilPhotoDataUrl || undefined,
        createdAt: new Date().toISOString(),
      };
      onUpdateSoil(record.id, nextSoil);
      setWaterSoilType(nextSoil.soilType);
      setShowSoilForm(false);
    } catch {
      setSoilErr(t('soilErrorGeneric'));
    } finally {
      setSoilBusy(false);
    }
  };

  const handleSubmitWaterUpdate = async () => {
    setWaterErr(null);
    const area = Number(areaAcresInput);
    if (!Number.isFinite(area) || area <= 0) {
      setWaterErr(t('waterInvalidAreaErr'));
      return;
    }
    const parseOpt = (val: string): number | null => {
      const trimmed = val.trim();
      if (!trimmed) return null;
      const n = Number(trimmed);
      return Number.isFinite(n) ? n : null;
    };

    setWaterBusy(true);
    try {
      const res = await fetch('/api/water-estimate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cropType: record.cropType,
          fieldAreaAcres: area,
          soilType: waterSoilType,
          growthStage: record.growthStage || 'vegetative',
          irrigationMethod: waterMethod,
          lastIrrigationDate: waterLastDate || undefined,
          waterSuppliedUnit,
          waterSuppliedValue: parseOpt(waterSuppliedValue),
          soilMoisturePercent: parseOpt(waterMoisture),
          rainfallMm: parseOpt(waterRainfall),
          latitude: record.location?.latitude ?? fieldLocation?.latitude ?? undefined,
          longitude: record.location?.longitude ?? fieldLocation?.longitude ?? undefined,
          targetLanguage: language.englishName,
          targetNativeName: language.nativeName,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        estimate?: Partial<WaterManagementRecord>;
        error?: string;
      } | null;
      if (!res.ok || !data?.estimate) {
        setWaterErr(data?.error || t('waterErrorGeneric'));
        return;
      }
      const est = data.estimate;
      const suppliedNum = parseOpt(waterSuppliedValue);
      const nextWater: WaterManagementRecord = {
        id: `water-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        cropType: record.cropType,
        fieldAreaAcres: area,
        soilType: waterSoilType,
        growthStage: record.growthStage || 'vegetative',
        irrigationMethod: waterMethod,
        lastIrrigationDate: waterLastDate || undefined,
        waterSuppliedUnit,
        waterSuppliedValue: suppliedNum,
        waterSuppliedMm: est.waterSuppliedMm ?? null,
        waterSuppliedLitres: est.waterSuppliedLitres ?? null,
        estimatedRequiredMm: est.estimatedRequiredMm ?? null,
        estimatedRequiredLitres: est.estimatedRequiredLitres ?? null,
        differenceMm: est.differenceMm ?? null,
        differenceLitres: est.differenceLitres ?? null,
        soilMoisturePercent: parseOpt(waterMoisture),
        rainfallMm: est.rainfallMm ?? parseOpt(waterRainfall),
        supplyStatus: est.supplyStatus || 'Insufficient Data',
        requirementSource: est.requirementSource || 'estimated_baseline',
        recommendations: Array.isArray(est.recommendations) ? est.recommendations : [],
        languageCode: language.code,
        createdAt: new Date().toISOString(),
      };
      onUpdateWater(record.id, nextWater);
      setShowWaterForm(false);
    } catch {
      setWaterErr(t('waterErrorGeneric'));
    } finally {
      setWaterBusy(false);
    }
  };

  // Build concise priority actions across all 3 sections
  const priorityActions: string[] = [];
  if (analysis.suggestedInspectionSteps?.length) {
    priorityActions.push(...analysis.suggestedInspectionSteps.slice(0, 2));
  }
  if (!hasLabSoil) {
    priorityActions.push(t('unifiedSoilTestingReq'));
  } else if (soilResult?.recommendations?.length) {
    priorityActions.push(soilResult.recommendations[0]);
  }
  if (!waterResult) {
    priorityActions.push(t('unifiedWaterInfoReq'));
  } else if (waterResult.recommendations?.length) {
    priorityActions.push(waterResult.recommendations[0]);
  }

  return (
    <div className="bg-white dark:bg-[#0f2419] border border-[#dde5de] dark:border-white/10 rounded-2xl overflow-hidden">
      {/* Unified Banner Header */}
      <div className="bg-[#0e281b] text-white px-5 sm:px-6 py-5 border-b-4 border-[#86efac]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#86efac]">
              {t('brandName')}
            </p>
            <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight">
              {t('unifiedReportTitle')}
            </h2>
            <p className="text-xs text-[#c7ddcf]">
              {t('unifiedCropNotConfirmed')}
            </p>
          </div>
          <button
            type="button"
            disabled={pdfBusy}
            onClick={onDownloadCompletePdf}
            className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-lg bg-[#22c55e] hover:bg-[#16a34a] text-[#052e16] text-xs font-bold transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {pdfBusy ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <FileDown className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{pdfBusy ? t('reportPdfGenerating') : t('unifiedDownloadCompletePdf')}</span>
          </button>
        </div>
      </div>

      <div className="p-5 sm:p-6 space-y-6">
        {pdfNotice && (
          <div
            className={`rounded-lg px-3.5 py-2 text-xs border ${
              pdfNotice.type === 'ok'
                ? 'bg-[#ecf8ef] dark:bg-[#122e1d] border-[#b7dfc0] dark:border-[#245937] text-[#14532d] dark:text-[#86efac]'
                : 'bg-red-50 dark:bg-red-950/35 border-red-200 dark:border-red-800/50 text-red-800 dark:text-red-300'
            }`}
          >
            {pdfNotice.text}
          </div>
        )}

        {/* Farmer & Field Information Block */}
        <section className="rounded-xl bg-[#f7faf7] dark:bg-[#0b1b13] border border-[#e3ebe4] dark:border-white/10 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-semibold text-[#0e281b] dark:text-white flex items-center gap-2">
              <UserRound className="h-4 w-4 text-[#166534] dark:text-[#86efac]" aria-hidden="true" />
              <span>{t('unifiedFarmerInfoTitle')}</span>
            </h3>
            <span className="text-[11px] font-mono text-[#5d7367] dark:text-[#96b0a1]">
              {formatDateTime(record.uploadedAt, language.bcp47, record.uploadedAt)}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row gap-4 items-start">
            <div className="space-y-2 shrink-0 w-full sm:w-36">
              <div className="relative">
                <img
                  src={record.previewDataUrl}
                  alt={record.fileName}
                  referrerPolicy="no-referrer"
                  className="h-24 w-full sm:w-36 rounded-xl object-cover border border-[#dde5de] dark:border-white/15"
                />
                {record.photoCount && record.photoCount > 1 && (
                  <span className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-md bg-[#0e281b]/90 text-[#86efac] text-[10px] font-semibold">
                    {t('multiCombinedBadge')} · {record.photoCount}
                  </span>
                )}
              </div>
              {record.additionalImages && record.additionalImages.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {record.additionalImages.slice(0, 5).map((imgUrl, idx) => (
                    <img
                      key={`${record.id}-extra-${idx}`}
                      src={imgUrl}
                      alt={record.sourceFileNames?.[idx + 1] || `${t('multiPhotoLabel')} ${idx + 2}`}
                      referrerPolicy="no-referrer"
                      className="h-8 w-8 rounded-md object-cover border border-[#dde5de] dark:border-white/15"
                    />
                  ))}
                  {record.additionalImages.length > 5 && (
                    <span className="h-8 w-8 rounded-md bg-[#e6f3e8] dark:bg-[#133321] border border-[#cde0d1] dark:border-[#245937] text-[#14532d] dark:text-[#86efac] text-[10px] font-semibold flex items-center justify-center">
                      +{record.additionalImages.length - 5}
                    </span>
                  )}
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs flex-1 w-full">
              <div>
                <p className="text-[#5d7367] dark:text-[#96b0a1]">{t('unifiedFarmerNameLabel')}</p>
                <p className="mt-0.5 font-semibold text-[#0e281b] dark:text-white truncate">
                  {farmerProfile?.name || t('unifiedGuestFarmer')}
                </p>
              </div>
              <div>
                <p className="text-[#5d7367] dark:text-[#96b0a1]">{t('selectCropLabel')}</p>
                <p className="mt-0.5 font-semibold text-[#0e281b] dark:text-white truncate">
                  {analysis.identifiedCrop || translateCropName(record.cropType)}
                </p>
              </div>
              <div>
                <p className="text-[#5d7367] dark:text-[#96b0a1]">{t('soilGrowthStageLabel')}</p>
                <p className="mt-0.5 font-semibold text-[#0e281b] dark:text-white truncate">
                  {stageLabel(record.growthStage)}
                </p>
              </div>
              <div>
                <p className="text-[#5d7367] dark:text-[#96b0a1]">{t('histColPlot')}</p>
                <p className="mt-0.5 font-semibold text-[#0e281b] dark:text-white truncate">
                  {translatePlotName(record.zoneId, record.zoneLabel)}
                </p>
              </div>
              <div className="col-span-2 sm:col-span-4 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#e3ebe4] dark:border-white/10">
                <div className="flex items-center gap-1.5 min-w-0">
                  <MapPin className="h-3.5 w-3.5 text-[#166534] dark:text-[#86efac] shrink-0" aria-hidden="true" />
                  <span className="text-[#5d7367] dark:text-[#96b0a1]">{t('unifiedLocationLabel')}:</span>
                  <span className="font-medium text-[#0e281b] dark:text-white truncate">
                    {locDisplay}
                  </span>
                </div>
                {(!record.location || record.location.source === 'field_default') && (
                  <button
                    type="button"
                    onClick={onOpenLocationModal}
                    className="text-[11px] font-semibold text-[#166534] dark:text-[#86efac] hover:underline whitespace-nowrap"
                  >
                    {t('gpsUseMyLocationBtn')}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* 3-Section Status Overview Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-[#e3ebe4] dark:border-white/10">
            <div className={`rounded-lg border px-3 py-2 text-xs flex items-center justify-between gap-2 ${statusBadgeStyle(cropStatusCode)}`}>
              <span className="font-semibold truncate">{t('histTabCrop')}</span>
              <span className="inline-flex items-center gap-1 font-medium whitespace-nowrap">
                <StatusBadgeIcon code={cropStatusCode} />
                <span>{statusTextFor(cropStatusCode)}</span>
              </span>
            </div>
            <div className={`rounded-lg border px-3 py-2 text-xs flex items-center justify-between gap-2 ${statusBadgeStyle(soilStatusCode)}`}>
              <span className="font-semibold truncate">{t('histTabSoil')}</span>
              <span className="inline-flex items-center gap-1 font-medium whitespace-nowrap">
                <StatusBadgeIcon code={soilStatusCode} />
                <span>{statusTextFor(soilStatusCode)}</span>
              </span>
            </div>
            <div className={`rounded-lg border px-3 py-2 text-xs flex items-center justify-between gap-2 ${statusBadgeStyle(waterStatusCode)}`}>
              <span className="font-semibold truncate">{t('histTabWater')}</span>
              <span className="inline-flex items-center gap-1 font-medium whitespace-nowrap">
                <StatusBadgeIcon code={waterStatusCode} />
                <span>{statusTextFor(waterStatusCode)}</span>
              </span>
            </div>
          </div>
        </section>

        {/* SECTION 1 – CROP HEALTH & DISEASE ANALYSIS */}
        <section className="rounded-xl border border-[#dce6de] dark:border-white/10 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#eaf0eb] dark:border-white/10">
            <h3 className="font-display text-base font-bold text-[#0e281b] dark:text-white flex items-center gap-2">
              <Sprout className="h-5 w-5 text-[#166534] dark:text-[#4ade80]" aria-hidden="true" />
              <span>{t('unifiedSec1Crop')}</span>
            </h3>
            <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-semibold ${statusBadgeStyle(cropStatusCode)}`}>
              <StatusBadgeIcon code={cropStatusCode} />
              <span>{statusTextFor(cropStatusCode)}</span>
            </span>
          </div>

          {/* Unclear Photo Banner */}
          {analysis.isPhotoClear === false && (
            <div
              role="alert"
              className="rounded-xl bg-[#fef2f2] border border-[#fecaca] p-3.5 flex items-start gap-2.5 text-xs text-[#991b1b]"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-0.5">
                <p className="font-semibold">{t('unclearPhotoTitle')}</p>
                <p>{analysis.clarityMessage || t('unclearPhotoBody')}</p>
              </div>
            </div>
          )}

          <div className="space-y-1">
            <h4 className="font-display text-lg font-bold text-[#0e281b] dark:text-white leading-snug">
              {chdMeta.code === 'inconclusive'
                ? t('chdStatusInconclusive')
                : analysis.likelyProblem || record.fileName}
            </h4>
            <p className="text-xs text-[#5d7367] dark:text-[#96b0a1]">
              {chdMeta.code === 'inconclusive'
                ? t('chdInconclusiveNote')
                : t('chdNotConfirmedNote')}
            </p>
          </div>

          <CropHealthStatusBar
            analysis={analysis}
            onOpenDetails={() => onOpenDetails(record)}
          />

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#f7faf7] dark:bg-[#0b1b13] border border-[#e3ebe4] dark:border-white/10 rounded-xl p-3.5 text-xs">
            <div>
              <p className="text-[#5d7367] dark:text-[#96b0a1]">{t('identifiedCropLabel')}</p>
              <p className="mt-0.5 font-semibold text-[#0e281b] dark:text-white">
                {analysis.identifiedCrop || translateCropName(record.cropType)}
              </p>
            </div>
            <div>
              <p className="text-[#5d7367] dark:text-[#96b0a1]">{t('likelyProblemLabel')}</p>
              <p className="mt-0.5 font-semibold text-[#0e281b] dark:text-white">
                {probLabel(analysis.problemType)}
              </p>
            </div>
            <div>
              <p className="text-[#5d7367] dark:text-[#96b0a1]">{t('severityLabel')}</p>
              <p className="mt-0.5 font-semibold text-[#0e281b] dark:text-white">
                {sevLabel(analysis.severity)}
              </p>
            </div>
            <div>
              <p className="text-[#5d7367] dark:text-[#96b0a1]">{t('reportConfidencePct')}</p>
              <p className="mt-0.5 font-mono font-semibold text-[#0e281b] dark:text-white tabular-nums">
                {typeof analysis.confidencePercent === 'number'
                  ? `${analysis.confidencePercent}% · ${confLabel(analysis.confidenceLevel)}`
                  : confLabel(analysis.confidenceLevel)}
              </p>
            </div>
          </div>

          {analysis.summary && (
            <p className="text-sm leading-relaxed text-[#33483c] dark:text-[#dbeee1]">
              {analysis.summary}
            </p>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {confirmedList.length > 0 && (
              <div className="space-y-2">
                <h5 className="text-xs font-semibold uppercase tracking-wide text-[#4f6559] dark:text-[#96b0a1]">
                  {t('confirmedObsLabel')}
                </h5>
                <ul className="space-y-1.5 text-sm text-[#33483c] dark:text-[#dbeee1]">
                  {confirmedList.map((obs, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 text-[#166534] dark:text-[#4ade80] shrink-0 mt-0.5" aria-hidden="true" />
                      <span className="leading-snug">{obs}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {predictedList.length > 0 && (
              <div className="space-y-2">
                <h5 className="text-xs font-semibold uppercase tracking-wide text-[#4f6559] dark:text-[#96b0a1]">
                  {t('possiblePredLabel')}
                </h5>
                <div className="space-y-2">
                  {predictedList.map((sym, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg bg-[#f6f9f6] dark:bg-[#0b1b13] border border-[#e3ebe4] dark:border-white/10 p-2.5 text-xs"
                    >
                      <p className="font-semibold text-[#0e281b] dark:text-white">{sym.label}</p>
                      <p className="text-[#4f6559] dark:text-[#96b0a1] mt-0.5 leading-relaxed">
                        {sym.likelihoodNote}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {(expertNeeded || analysis.expertVerificationReason) && (
            <div className="rounded-lg bg-[#fef2f2] dark:bg-red-950/30 border border-[#fecaca] dark:border-red-800/45 p-3 text-xs text-[#991b1b] dark:text-red-300 flex items-start gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-semibold">{t('unifiedExpertReqTitle')}</p>
                <p className="mt-0.5 leading-relaxed">
                  {analysis.expertVerificationReason || t('unifiedExpertReqYes')}
                </p>
              </div>
            </div>
          )}

          {analysis.uncertainty && (
            <div className="rounded-lg bg-[#fffbeb] dark:bg-amber-950/30 border border-[#fde68a] dark:border-amber-800/45 p-3 text-xs text-[#78350f] dark:text-amber-200">
              <span className="font-semibold">{t('uncertaintyLabel')}: </span>
              {analysis.uncertainty}
            </div>
          )}
        </section>

        {/* SECTION 2 – SOIL HEALTH */}
        <section className="rounded-xl border border-[#dce6de] dark:border-white/10 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#eaf0eb] dark:border-white/10">
            <h3 className="font-display text-base font-bold text-[#0e281b] dark:text-white flex items-center gap-2">
              <Layers className="h-5 w-5 text-[#92400e] dark:text-amber-400" aria-hidden="true" />
              <span>{t('unifiedSec2Soil')}</span>
            </h3>
            <div className="flex items-center gap-2">
              <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-semibold ${statusBadgeStyle(soilStatusCode)}`}>
                <StatusBadgeIcon code={soilStatusCode} />
                <span>{statusTextFor(soilStatusCode)}</span>
              </span>
            </div>
          </div>

          {!hasLabSoil && (
            <div className="rounded-xl bg-[#fffbeb] dark:bg-amber-950/30 border border-[#fde68a] dark:border-amber-800/45 p-3.5 text-xs text-[#78350f] dark:text-amber-200 flex items-start gap-2.5">
              <FlaskConical className="h-4 w-4 shrink-0 mt-0.5 text-[#b45309] dark:text-amber-400" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-bold">{t('unifiedSoilTestingReq')}</p>
                <p className="leading-relaxed">{t('soilDisclaimerBody')}</p>
              </div>
            </div>
          )}

          {/* Visual soil observations from crop photo */}
          {analysis.soilVisibleInPhoto && visualSoilObs.length > 0 ? (
            <div className="rounded-lg bg-[#f7faf7] dark:bg-[#0b1b13] border border-[#e3ebe4] dark:border-white/10 p-3.5 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-[#0e281b] dark:text-white">
                  {t('unifiedSoilVisibleFromPhoto')}
                </p>
                <span className="px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 font-semibold text-[10px]">
                  {t('unifiedVisualEstimateBadge')}
                </span>
              </div>
              {analysis.visibleSoilTypeGuess && analysis.visibleSoilTypeGuess !== 'Unknown' && (
                <p className="text-[#33483c] dark:text-[#dbeee1]">
                  <strong>{t('soilTypeLabel')}:</strong> {soilTypeLabel(analysis.visibleSoilTypeGuess)} ({t('soilVisualEstimateTag')})
                </p>
              )}
              <ul className="list-disc list-inside space-y-1 text-[#33483c] dark:text-[#dbeee1]">
                {visualSoilObs.map((obs, idx) => (
                  <li key={idx}>{obs}</li>
                ))}
              </ul>
            </div>
          ) : !soilResult ? (
            <p className="text-xs text-[#5d7367] dark:text-[#96b0a1] leading-relaxed">
              {t('unifiedSoilNotVisibleInPhoto')}
            </p>
          ) : null}

          {/* Soil summary grid (strictly never fabricates pH/NPK/OM/fertility) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5 text-xs">
            <div className="rounded-lg bg-[#f7faf7] dark:bg-[#0b1b13] border border-[#e3ebe4] dark:border-white/10 p-2.5">
              <p className="text-[#5d7367] dark:text-[#96b0a1]">{t('soilTypeLabel')}</p>
              <p className="mt-1 font-semibold text-[#0e281b] dark:text-white">
                {soilTypeLabel(soilResult?.soilType || (analysis.soilVisibleInPhoto ? analysis.visibleSoilTypeGuess : 'Unknown'))}
              </p>
            </div>
            <div className="rounded-lg bg-[#f7faf7] dark:bg-[#0b1b13] border border-[#e3ebe4] dark:border-white/10 p-2.5">
              <p className="text-[#5d7367] dark:text-[#96b0a1]">{t('soilFertilityLabel')}</p>
              <p className="mt-1 font-semibold text-[#0e281b] dark:text-white">
                {fertilityLabel(soilResult?.fertilityStatus)}
              </p>
            </div>
            <div className="rounded-lg bg-[#f7faf7] dark:bg-[#0b1b13] border border-[#e3ebe4] dark:border-white/10 p-2.5">
              <p className="text-[#5d7367] dark:text-[#96b0a1]">{t('soilPhLabel')}</p>
              <p className="mt-1 font-mono font-semibold text-[#0e281b] dark:text-white">
                {soilResult?.ph !== null && soilResult?.ph !== undefined
                  ? soilResult.ph
                  : t('soilNotMeasured')}
              </p>
            </div>
            <div className="rounded-lg bg-[#f7faf7] dark:bg-[#0b1b13] border border-[#e3ebe4] dark:border-white/10 p-2.5">
              <p className="text-[#5d7367] dark:text-[#96b0a1]">N / P / K</p>
              <p className="mt-1 font-mono font-semibold text-[#0e281b] dark:text-white">
                {soilResult &&
                (soilResult.nitrogen !== null ||
                  soilResult.phosphorus !== null ||
                  soilResult.potassium !== null)
                  ? `${soilResult.nitrogen ?? '–'} / ${soilResult.phosphorus ?? '–'} / ${soilResult.potassium ?? '–'}`
                  : t('soilNotMeasured')}
              </p>
            </div>
            <div className="rounded-lg bg-[#f7faf7] dark:bg-[#0b1b13] border border-[#e3ebe4] dark:border-white/10 p-2.5 col-span-2 sm:col-span-2">
              <p className="text-[#5d7367] dark:text-[#96b0a1]">{t('soilOmLabel')}</p>
              <p className="mt-1 font-mono font-semibold text-[#0e281b] dark:text-white">
                {soilResult?.organicMatterPercent !== null &&
                soilResult?.organicMatterPercent !== undefined
                  ? `${soilResult.organicMatterPercent}%`
                  : t('soilNotMeasured')}
              </p>
            </div>
          </div>

          {soilResult && (
            <div className="space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-[#e8f6ec] dark:bg-[#133321] text-[#14532d] dark:text-[#86efac] font-semibold text-[10px]">
                  {hasLabSoil ? t('unifiedLabMeasuredBadge') : t('unifiedVisualEstimateBadge')}
                </span>
                <span className="text-[#166534] dark:text-[#86efac] font-medium">
                  {t('unifiedSoilSavedBanner')}
                </span>
              </div>
              {soilResult.visualObservations?.length > 0 && (
                <ul className="list-disc list-inside space-y-1 text-[#33483c] dark:text-[#dbeee1]">
                  {soilResult.visualObservations.map((obs, idx) => (
                    <li key={idx}>{obs}</li>
                  ))}
                </ul>
              )}
              {soilResult.recommendations?.length > 0 && (
                <div className="rounded-lg bg-[#f7faf7] dark:bg-[#0b1b13] border border-[#e3ebe4] dark:border-white/10 p-3 space-y-1">
                  <p className="font-semibold text-[#0e281b] dark:text-white">{t('soilRecsTitle')}</p>
                  <ul className="list-disc list-inside space-y-1 text-[#33483c] dark:text-[#dbeee1]">
                    {soilResult.recommendations.map((rec, idx) => (
                      <li key={idx}>{rec}</li>
                    ))}
                  </ul>
                </div>
              )}
              {soilResult.uncertaintyNote && (
                <p className="text-[#5d7367] dark:text-[#96b0a1] leading-relaxed">
                  {soilResult.uncertaintyNote}
                </p>
              )}
            </div>
          )}

          {/* Inline toggle to add/update soil photo or lab test without restarting */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowSoilForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#c8d8cb] dark:border-white/15 bg-white dark:bg-[#132c1f] text-xs font-semibold text-[#14532d] dark:text-[#86efac] hover:bg-[#f0f7f2] dark:hover:bg-[#193827] transition-colors"
            >
              <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{showSoilForm ? t('cancel') : t('unifiedSoilAddFormTitle')}</span>
            </button>
          </div>

          {showSoilForm && (
            <div className="rounded-xl bg-[#f7faf7] dark:bg-[#0b1b13] border border-[#c8d8cb] dark:border-white/15 p-4 space-y-3 text-xs">
              <p className="text-[#4f6559] dark:text-[#96b0a1]">{t('soilLabSectionSub')}</p>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={soilFileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                  onChange={handleSoilPhotoSelect}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => soilFileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#b9d0be] bg-white dark:bg-[#132c1f] text-[#0e281b] dark:text-white font-semibold"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{soilPhotoName || t('unifiedSoilPhotoPick')}</span>
                </button>
                {soilPhotoDataUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setSoilPhotoDataUrl('');
                      setSoilPhotoName('');
                    }}
                    className="inline-flex items-center gap-1 text-[#991b1b] hover:underline"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                    <span>{t('soilRemovePhoto')}</span>
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
                <label className="space-y-1">
                  <span className="text-[#4f6559] dark:text-[#96b0a1]">{t('soilPhLabel')}</span>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="14"
                    value={phInput}
                    onChange={(e) => setPhInput(e.target.value)}
                    placeholder="—"
                    className="w-full rounded-lg border border-[#c8d8cb] dark:border-white/15 bg-white dark:bg-[#0f2419] px-2.5 py-1.5 text-xs text-[#0e281b] dark:text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#4f6559] dark:text-[#96b0a1]">N</span>
                  <input
                    type="number"
                    min="0"
                    value={nInput}
                    onChange={(e) => setNInput(e.target.value)}
                    placeholder="—"
                    className="w-full rounded-lg border border-[#c8d8cb] dark:border-white/15 bg-white dark:bg-[#0f2419] px-2.5 py-1.5 text-xs text-[#0e281b] dark:text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#4f6559] dark:text-[#96b0a1]">P</span>
                  <input
                    type="number"
                    min="0"
                    value={pInput}
                    onChange={(e) => setPInput(e.target.value)}
                    placeholder="—"
                    className="w-full rounded-lg border border-[#c8d8cb] dark:border-white/15 bg-white dark:bg-[#0f2419] px-2.5 py-1.5 text-xs text-[#0e281b] dark:text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#4f6559] dark:text-[#96b0a1]">K</span>
                  <input
                    type="number"
                    min="0"
                    value={kInput}
                    onChange={(e) => setKInput(e.target.value)}
                    placeholder="—"
                    className="w-full rounded-lg border border-[#c8d8cb] dark:border-white/15 bg-white dark:bg-[#0f2419] px-2.5 py-1.5 text-xs text-[#0e281b] dark:text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#4f6559] dark:text-[#96b0a1]">OM %</span>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    value={omInput}
                    onChange={(e) => setOmInput(e.target.value)}
                    placeholder="—"
                    className="w-full rounded-lg border border-[#c8d8cb] dark:border-white/15 bg-white dark:bg-[#0f2419] px-2.5 py-1.5 text-xs text-[#0e281b] dark:text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#4f6559] dark:text-[#96b0a1]">{t('soilUnitLabel')}</span>
                  <select
                    value={labUnit}
                    onChange={(e) => setLabUnit(e.target.value)}
                    className="w-full rounded-lg border border-[#c8d8cb] dark:border-white/15 bg-white dark:bg-[#0f2419] px-2 py-1.5 text-xs text-[#0e281b] dark:text-white"
                  >
                    <option value="kg/ha">kg/ha</option>
                    <option value="ppm">ppm</option>
                    <option value="mg/kg">mg/kg</option>
                  </select>
                </label>
              </div>
              {soilErr && (
                <p className="text-[#991b1b] dark:text-red-300 flex items-center gap-1.5">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{soilErr}</span>
                </p>
              )}
              <button
                type="button"
                disabled={soilBusy}
                onClick={() => void handleSubmitSoilUpdate()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#14532d] dark:bg-[#22c55e] text-white dark:text-[#052e16] font-semibold hover:bg-[#0e281b] disabled:opacity-60"
              >
                {soilBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                <span>{soilBusy ? t('unifiedUpdatingSoilBtn') : t('unifiedUpdateSoilBtn')}</span>
              </button>
            </div>
          )}
        </section>

        {/* SECTION 3 – WATER MANAGEMENT */}
        <section className="rounded-xl border border-[#dce6de] dark:border-white/10 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#eaf0eb] dark:border-white/10">
            <h3 className="font-display text-base font-bold text-[#0e281b] dark:text-white flex items-center gap-2">
              <Droplets className="h-5 w-5 text-[#0369a1] dark:text-sky-400" aria-hidden="true" />
              <span>{t('unifiedSec3Water')}</span>
            </h3>
            <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-semibold ${statusBadgeStyle(waterStatusCode)}`}>
              <StatusBadgeIcon code={waterStatusCode} />
              <span>{statusTextFor(waterStatusCode)}</span>
            </span>
          </div>

          {!waterResult && (
            <div className="rounded-xl bg-[#fffbeb] dark:bg-amber-950/30 border border-[#fde68a] dark:border-amber-800/45 p-3.5 text-xs text-[#78350f] dark:text-amber-200 flex items-start gap-2.5">
              <Droplets className="h-4 w-4 shrink-0 mt-0.5 text-[#b45309] dark:text-amber-400" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-bold">{t('unifiedWaterInfoReq')}</p>
                <p className="leading-relaxed">{t('waterEstimateDisclaimer')}</p>
              </div>
            </div>
          )}

          {/* Visual water stress cues from crop photo */}
          {(visualWaterCues.length > 0 ||
            analysis.possibleUnderwatering ||
            analysis.possibleOverwatering) ? (
            <div className="rounded-lg bg-[#f0f9ff] dark:bg-sky-950/25 border border-[#bae6fd] dark:border-sky-800/40 p-3.5 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-[#0c4a6e] dark:text-sky-200">
                  {t('unifiedWaterVisualCuesTitle')}
                </p>
                <span className="px-2 py-0.5 rounded bg-sky-100 dark:bg-sky-900/40 text-sky-900 dark:text-sky-200 font-semibold text-[10px]">
                  {t('unifiedVisualEstimateBadge')}
                </span>
              </div>
              {visualWaterCues.length > 0 && (
                <ul className="list-disc list-inside space-y-1 text-[#0c4a6e] dark:text-sky-100">
                  {visualWaterCues.map((cue, idx) => (
                    <li key={idx}>{cue}</li>
                  ))}
                </ul>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                {analysis.possibleUnderwatering && (
                  <p className="text-[#33483c] dark:text-[#dbeee1]">
                    <strong>{t('unifiedUnderwateringLabel')}:</strong> {analysis.possibleUnderwatering}
                  </p>
                )}
                {analysis.possibleOverwatering && (
                  <p className="text-[#33483c] dark:text-[#dbeee1]">
                    <strong>{t('unifiedOverwateringLabel')}:</strong> {analysis.possibleOverwatering}
                  </p>
                )}
              </div>
            </div>
          ) : !waterResult ? (
            <p className="text-xs text-[#5d7367] dark:text-[#96b0a1] leading-relaxed">
              {t('unifiedWaterNoVisualCues')}
            </p>
          ) : null}

          {waterResult && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-lg bg-[#f7faf7] dark:bg-[#0b1b13] border border-[#e3ebe4] dark:border-white/10 p-2.5">
                  <p className="text-[#5d7367] dark:text-[#96b0a1]">{t('waterStatusLabel')}</p>
                  <p className="mt-1 font-semibold text-[#0e281b] dark:text-white">
                    {waterStatusLabel(waterResult.supplyStatus)}
                  </p>
                </div>
                <div className="rounded-lg bg-[#f7faf7] dark:bg-[#0b1b13] border border-[#e3ebe4] dark:border-white/10 p-2.5">
                  <p className="text-[#5d7367] dark:text-[#96b0a1]">{t('waterSuppliedCard')}</p>
                  <p className="mt-1 font-mono font-semibold text-[#0e281b] dark:text-white">
                    {waterResult.waterSuppliedMm !== null
                      ? `${waterResult.waterSuppliedMm} mm`
                      : t('waterNotRecorded')}
                  </p>
                </div>
                <div className="rounded-lg bg-[#f7faf7] dark:bg-[#0b1b13] border border-[#e3ebe4] dark:border-white/10 p-2.5">
                  <p className="text-[#5d7367] dark:text-[#96b0a1]">{t('waterRequiredCard')}</p>
                  <p className="mt-1 font-mono font-semibold text-[#0e281b] dark:text-white">
                    {waterResult.estimatedRequiredMm !== null
                      ? `${waterResult.estimatedRequiredMm} mm`
                      : t('waterNotRecorded')}
                  </p>
                </div>
                <div className="rounded-lg bg-[#f7faf7] dark:bg-[#0b1b13] border border-[#e3ebe4] dark:border-white/10 p-2.5">
                  <p className="text-[#5d7367] dark:text-[#96b0a1]">{t('waterDifferenceCard')}</p>
                  <p className="mt-1 font-mono font-semibold text-[#0e281b] dark:text-white">
                    {waterResult.differenceMm !== null
                      ? `${waterResult.differenceMm > 0 ? '+' : ''}${waterResult.differenceMm} mm`
                      : '—'}
                  </p>
                </div>
              </div>
              <p className="text-[#166534] dark:text-[#86efac] font-medium">
                {t('unifiedWaterSavedBanner')} ·{' '}
                {waterResult.requirementSource === 'estimated_weather'
                  ? t('waterEstimateBadgeWeather')
                  : t('waterEstimateBadgeBaseline')}
              </p>
              {waterResult.recommendations?.length > 0 && (
                <div className="rounded-lg bg-[#f7faf7] dark:bg-[#0b1b13] border border-[#e3ebe4] dark:border-white/10 p-3 space-y-1">
                  <p className="font-semibold text-[#0e281b] dark:text-white">{t('waterRecsTitle')}</p>
                  <ul className="list-disc list-inside space-y-1 text-[#33483c] dark:text-[#dbeee1]">
                    {waterResult.recommendations.map((rec, idx) => (
                      <li key={idx}>{rec}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Inline toggle to add/update water info without restarting */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowWaterForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#c8d8cb] dark:border-white/15 bg-white dark:bg-[#132c1f] text-xs font-semibold text-[#0369a1] dark:text-sky-300 hover:bg-[#f0f9ff] dark:hover:bg-[#193827] transition-colors"
            >
              <Droplets className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{showWaterForm ? t('cancel') : t('unifiedWaterAddFormTitle')}</span>
            </button>
          </div>

          {showWaterForm && (
            <div className="rounded-xl bg-[#f7faf7] dark:bg-[#0b1b13] border border-[#c8d8cb] dark:border-white/15 p-4 space-y-3 text-xs">
              <p className="text-[#4f6559] dark:text-[#96b0a1]">{t('waterOptionalHint')}</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <label className="space-y-1">
                  <span className="text-[#4f6559] dark:text-[#96b0a1]">{t('waterAreaLabel')}</span>
                  <input
                    type="number"
                    step="0.1"
                    min="0.01"
                    value={areaAcresInput}
                    onChange={(e) => setAreaAcresInput(e.target.value)}
                    placeholder={t('waterAreaAcresHint')}
                    className="w-full rounded-lg border border-[#c8d8cb] dark:border-white/15 bg-white dark:bg-[#0f2419] px-2.5 py-1.5 text-xs text-[#0e281b] dark:text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#4f6559] dark:text-[#96b0a1]">{t('waterSoilTypeLabel')}</span>
                  <select
                    value={waterSoilType}
                    onChange={(e) => setWaterSoilType(e.target.value as SoilTypeCategory)}
                    className="w-full rounded-lg border border-[#c8d8cb] dark:border-white/15 bg-white dark:bg-[#0f2419] px-2 py-1.5 text-xs text-[#0e281b] dark:text-white"
                  >
                    {SOIL_TYPES.map((st) => (
                      <option key={st} value={st}>
                        {soilTypeLabel(st)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[#4f6559] dark:text-[#96b0a1]">{t('waterIrrigMethodLabel')}</span>
                  <select
                    value={waterMethod}
                    onChange={(e) => setWaterMethod(e.target.value as IrrigationMethod)}
                    className="w-full rounded-lg border border-[#c8d8cb] dark:border-white/15 bg-white dark:bg-[#0f2419] px-2 py-1.5 text-xs text-[#0e281b] dark:text-white"
                  >
                    {IRRIGATION_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {methodLabel(m)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[#4f6559] dark:text-[#96b0a1]">{t('waterLastDateLabel')}</span>
                  <input
                    type="date"
                    value={waterLastDate}
                    onChange={(e) => setWaterLastDate(e.target.value)}
                    className="w-full rounded-lg border border-[#c8d8cb] dark:border-white/15 bg-white dark:bg-[#0f2419] px-2.5 py-1.5 text-xs text-[#0e281b] dark:text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#4f6559] dark:text-[#96b0a1]">{t('waterSuppliedLabel')}</span>
                  <input
                    type="number"
                    min="0"
                    value={waterSuppliedValue}
                    onChange={(e) => setWaterSuppliedValue(e.target.value)}
                    placeholder="—"
                    className="w-full rounded-lg border border-[#c8d8cb] dark:border-white/15 bg-white dark:bg-[#0f2419] px-2.5 py-1.5 text-xs text-[#0e281b] dark:text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#4f6559] dark:text-[#96b0a1]">{t('soilUnitLabel')}</span>
                  <select
                    value={waterSuppliedUnit}
                    onChange={(e) => setWaterSuppliedUnit(e.target.value as 'litres' | 'mm')}
                    className="w-full rounded-lg border border-[#c8d8cb] dark:border-white/15 bg-white dark:bg-[#0f2419] px-2 py-1.5 text-xs text-[#0e281b] dark:text-white"
                  >
                    <option value="litres">{t('waterUnitLitres')}</option>
                    <option value="mm">{t('waterUnitMm')}</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[#4f6559] dark:text-[#96b0a1]">{t('waterMoistureLabel')}</span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={waterMoisture}
                    onChange={(e) => setWaterMoisture(e.target.value)}
                    placeholder="—"
                    className="w-full rounded-lg border border-[#c8d8cb] dark:border-white/15 bg-white dark:bg-[#0f2419] px-2.5 py-1.5 text-xs text-[#0e281b] dark:text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#4f6559] dark:text-[#96b0a1]">{t('waterRainfallLabel')}</span>
                  <input
                    type="number"
                    min="0"
                    value={waterRainfall}
                    onChange={(e) => setWaterRainfall(e.target.value)}
                    placeholder="—"
                    className="w-full rounded-lg border border-[#c8d8cb] dark:border-white/15 bg-white dark:bg-[#0f2419] px-2.5 py-1.5 text-xs text-[#0e281b] dark:text-white"
                  />
                </label>
              </div>
              {waterErr && (
                <p className="text-[#991b1b] dark:text-red-300 flex items-center gap-1.5">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{waterErr}</span>
                </p>
              )}
              <button
                type="button"
                disabled={waterBusy}
                onClick={() => void handleSubmitWaterUpdate()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0369a1] text-white font-semibold hover:bg-[#075985] disabled:opacity-60"
              >
                {waterBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                <span>{waterBusy ? t('unifiedUpdatingWaterBtn') : t('unifiedUpdateWaterBtn')}</span>
              </button>
            </div>
          )}
        </section>

        {/* FINAL SUMMARY */}
        <section className="rounded-xl bg-[#f2f8f3] dark:bg-[#112a1c] border border-[#b9d4bf] dark:border-[#245937] p-5 space-y-4">
          <h3 className="font-display text-base font-bold text-[#0e281b] dark:text-white flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5 text-[#14532d] dark:text-[#86efac]" aria-hidden="true" />
            <span>{t('unifiedFinalSummary')}</span>
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="rounded-lg bg-white dark:bg-[#0b1b13] border border-[#dde5de] dark:border-white/10 p-3 space-y-1">
              <p className="font-semibold text-[#14532d] dark:text-[#86efac]">{t('unifiedSummaryCropLabel')}</p>
              <p className="text-[#33483c] dark:text-[#dbeee1] leading-relaxed">
                {chdMeta.code === 'inconclusive'
                  ? t('chdStatusInconclusive')
                  : analysis.likelyProblem || t(chdMeta.labelKey)}
              </p>
            </div>
            <div className="rounded-lg bg-white dark:bg-[#0b1b13] border border-[#dde5de] dark:border-white/10 p-3 space-y-1">
              <p className="font-semibold text-[#92400e] dark:text-amber-300">{t('unifiedSummarySoilLabel')}</p>
              <p className="text-[#33483c] dark:text-[#dbeee1] leading-relaxed">
                {hasLabSoil
                  ? `${soilTypeLabel(soilResult?.soilType)} · ${fertilityLabel(soilResult?.fertilityStatus)}`
                  : t('unifiedSoilTestingReq')}
              </p>
            </div>
            <div className="rounded-lg bg-white dark:bg-[#0b1b13] border border-[#dde5de] dark:border-white/10 p-3 space-y-1">
              <p className="font-semibold text-[#0369a1] dark:text-sky-300">{t('unifiedSummaryWaterLabel')}</p>
              <p className="text-[#33483c] dark:text-[#dbeee1] leading-relaxed">
                {waterResult
                  ? `${waterStatusLabel(waterResult.supplyStatus)}${
                      waterResult.estimatedRequiredMm !== null
                        ? ` · ${waterResult.estimatedRequiredMm} mm / 7d`
                        : ''
                    }`
                  : t('unifiedWaterInfoReq')}
              </p>
            </div>
          </div>

          {priorityActions.length > 0 && (
            <div className="space-y-1.5 text-xs">
              <p className="font-semibold text-[#0e281b] dark:text-white">{t('unifiedPriorityActionsLabel')}</p>
              <ol className="list-decimal list-inside space-y-1 text-[#233d2e] dark:text-[#dbeee1]">
                {priorityActions.slice(0, 5).map((act, idx) => (
                  <li key={idx} className="leading-snug">{act}</li>
                ))}
              </ol>
            </div>
          )}

          <p className="text-xs text-[#41574b] dark:text-[#b2cbbd] pt-2 border-t border-[#d6e5d9] dark:border-white/10">
            <strong className="text-[#0e281b] dark:text-white">{t('unifiedExpertReqTitle')}: </strong>
            {expertNeeded
              ? analysis.expertVerificationReason || t('unifiedExpertReqYes')
              : t('unifiedExpertReqNo')}
          </p>
        </section>
      </div>
    </div>
  );
}
