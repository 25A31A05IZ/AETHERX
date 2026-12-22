import React, { useState } from 'react';
import {
  Droplets,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Info,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import type {
  CropGrowthStage,
  CropType,
  FieldLocation,
  IrrigationMethod,
  SoilTypeCategory,
  WaterManagementRecord,
  WaterSupplyStatus,
} from '../types/fieldvision';
import { useLanguage } from '../contexts/LanguageContext';
import {
  calculateWaterBalance,
  getWaterStatusBadgeClass,
  parseNumericInput,
} from '../utils/waterManagement';
import { CropSelectDropdown } from '../components/CropSelectDropdown';

interface WaterManagementPageProps {
  records: WaterManagementRecord[];
  fieldLocation: FieldLocation | null;
  onSaveRecord: (record: WaterManagementRecord) => void;
  onDeleteRecord: (id: string) => void;
}

const SOIL_TYPES: SoilTypeCategory[] = ['Unknown', 'Loamy', 'Clay', 'Sandy', 'Silt'];
const STAGES: CropGrowthStage[] = ['initial', 'vegetative', 'flowering', 'maturity'];
const METHODS: IrrigationMethod[] = [
  'drip',
  'sprinkler',
  'furrow',
  'flood',
  'rainfed',
  'other',
];

export const WaterManagementPage: React.FC<WaterManagementPageProps> = ({
  records,
  fieldLocation,
  onSaveRecord,
  onDeleteRecord,
}) => {
  const { language, t, translateCropName } = useLanguage();

  const [cropType, setCropType] = useState<CropType>('Paddy (Rice)');
  const [fieldAreaAcres, setFieldAreaAcres] = useState('2');
  const [soilType, setSoilType] = useState<SoilTypeCategory>('Loamy');
  const [growthStage, setGrowthStage] = useState<CropGrowthStage>('vegetative');
  const [irrigationMethod, setIrrigationMethod] = useState<IrrigationMethod>('drip');
  const [lastIrrigationDate, setLastIrrigationDate] = useState('');
  const [waterSuppliedValue, setWaterSuppliedValue] = useState('');
  const [waterSuppliedUnit, setWaterSuppliedUnit] = useState<'litres' | 'mm'>('mm');
  const [soilMoisturePercent, setSoilMoisturePercent] = useState('');
  const [rainfallMm, setRainfallMm] = useState('');

  const [calculating, setCalculating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [savedNotice, setSavedNotice] = useState('');
  const [usedLocalFallback, setUsedLocalFallback] = useState(false);
  const [latestResult, setLatestResult] = useState<WaterManagementRecord | null>(
    records[0] ?? null,
  );

  const cropLabel = (crop: CropType) => translateCropName(crop);

  const soilLabel = (s: SoilTypeCategory) => {
    switch (s) {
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

  const stageLabel = (st: CropGrowthStage) => {
    switch (st) {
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

  const methodLabel = (m: IrrigationMethod) => {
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

  const statusLabel = (s: WaterSupplyStatus) => {
    switch (s) {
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

  const missingFieldLabel = (key: string): string => {
    switch (key) {
      case 'waterSupplied':
        return t('waterMissingSupplied');
      case 'lastIrrigationDate':
        return t('waterMissingLastDate');
      case 'rainfallMm':
        return t('waterMissingRainfall');
      case 'soilMoisturePercent':
        return t('waterMissingMoisture');
      case 'fieldAreaAcres':
        return t('waterMissingArea');
      default:
        return key;
    }
  };

  const handleCalculate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (calculating) return;
    setErrorMsg('');
    setSavedNotice('');
    setUsedLocalFallback(false);

    const area = parseNumericInput(fieldAreaAcres, 0.01, 100000);
    if (area === null) {
      setErrorMsg(t('waterInvalidAreaErr'));
      return;
    }

    const suppliedNum = parseNumericInput(waterSuppliedValue, 0, 100000000);
    const moistureNum = parseNumericInput(soilMoisturePercent, 0, 100);
    const rainNum = parseNumericInput(rainfallMm, 0, 2000);

    setCalculating(true);
    try {
      const localCalc = calculateWaterBalance({
        cropType,
        fieldAreaAcres: area,
        soilType,
        growthStage,
        irrigationMethod,
        lastIrrigationDate: lastIrrigationDate || undefined,
        waterSuppliedValue: suppliedNum,
        waterSuppliedUnit,
        soilMoisturePercent: moistureNum,
        rainfallMm: rainNum,
      });

      let resultData: Omit<WaterManagementRecord, 'id' | 'createdAt'> = {
        cropType,
        fieldAreaAcres: area,
        soilType,
        growthStage,
        irrigationMethod,
        lastIrrigationDate: lastIrrigationDate || undefined,
        waterSuppliedUnit,
        waterSuppliedValue: suppliedNum,
        waterSuppliedMm: localCalc.waterSuppliedMm,
        waterSuppliedLitres: localCalc.waterSuppliedLitres,
        estimatedRequiredMm: localCalc.estimatedRequiredMm,
        estimatedRequiredLitres: localCalc.estimatedRequiredLitres,
        differenceMm: localCalc.differenceMm,
        differenceLitres: localCalc.differenceLitres,
        soilMoisturePercent: moistureNum,
        rainfallMm: rainNum,
        supplyStatus: localCalc.supplyStatus,
        requirementSource: localCalc.requirementSource,
        missingFields: localCalc.missingFields,
        daysSinceLastIrrigation: localCalc.daysSinceLastIrrigation,
        recommendations: [
          t('waterDefaultRec1'),
          t('waterDefaultRec2'),
          t('waterDefaultRec3'),
        ],
        languageCode: language.code,
      };

      // Enrich with server weather-adjusted calculation and localized advice without dropping local result on network issues
      let syncedWithServer = false;
      try {
        const resp = await fetch('/api/water-estimate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            cropType,
            fieldAreaAcres: area,
            soilType,
            growthStage,
            irrigationMethod,
            lastIrrigationDate: lastIrrigationDate || undefined,
            waterSuppliedValue: suppliedNum,
            waterSuppliedUnit,
            soilMoisturePercent: moistureNum,
            rainfallMm: rainNum,
            latitude: fieldLocation?.latitude,
            longitude: fieldLocation?.longitude,
            targetLanguage: language.englishName,
            targetNativeName: language.nativeName,
          }),
        });

        if (resp.ok) {
          const json = (await resp.json()) as {
            estimate?: {
              waterSuppliedMm: number | null;
              waterSuppliedLitres: number | null;
              estimatedRequiredMm: number | null;
              estimatedRequiredLitres: number | null;
              differenceMm: number | null;
              differenceLitres: number | null;
              rainfallMm: number | null;
              maxTempC?: number | null;
              humidityPercent?: number | null;
              supplyStatus: WaterSupplyStatus;
              requirementSource: 'estimated_weather' | 'estimated_baseline' | 'insufficient_data';
              missingFields?: string[];
              daysSinceLastIrrigation?: number | null;
              recommendations: string[];
            };
          };
          if (json.estimate) {
            syncedWithServer = true;
            resultData = {
              ...resultData,
              waterSuppliedMm: json.estimate.waterSuppliedMm,
              waterSuppliedLitres: json.estimate.waterSuppliedLitres,
              estimatedRequiredMm: json.estimate.estimatedRequiredMm,
              estimatedRequiredLitres: json.estimate.estimatedRequiredLitres,
              differenceMm: json.estimate.differenceMm,
              differenceLitres: json.estimate.differenceLitres,
              rainfallMm: rainNum ?? json.estimate.rainfallMm,
              maxTempC: json.estimate.maxTempC ?? null,
              humidityPercent: json.estimate.humidityPercent ?? null,
              supplyStatus: json.estimate.supplyStatus,
              requirementSource: json.estimate.requirementSource,
              missingFields: json.estimate.missingFields ?? localCalc.missingFields,
              daysSinceLastIrrigation:
                json.estimate.daysSinceLastIrrigation ?? localCalc.daysSinceLastIrrigation,
              recommendations:
                json.estimate.recommendations.length > 0
                  ? json.estimate.recommendations
                  : resultData.recommendations,
            };
          }
        }
      } catch {
        syncedWithServer = false;
      }

      if (!syncedWithServer) {
        setUsedLocalFallback(true);
      }

      const record: WaterManagementRecord = {
        id: `water_${Date.now().toString(36)}`,
        ...resultData,
        createdAt: new Date().toISOString(),
      };

      setLatestResult(record);
      onSaveRecord(record);
      setSavedNotice(t('waterSavedMsg'));
    } catch {
      setErrorMsg(t('waterErrorGeneric'));
    } finally {
      setCalculating(false);
    }
  };

  const chartData = latestResult
    ? [
        {
          name: t('waterSuppliedCard'),
          mm: latestResult.waterSuppliedMm ?? 0,
        },
        {
          name: t('waterRequiredCard'),
          mm: latestResult.estimatedRequiredMm ?? 0,
        },
      ]
    : [];

  const inputClass =
    'w-full rounded-xl border border-[#d6e2d9] dark:border-[#244432] bg-white dark:bg-[#0d1f16] px-3.5 py-2.5 text-sm text-[#102418] dark:text-[#ecf4ef] placeholder:text-[#7c9485] focus:border-[#1a5632] focus:outline-none focus:ring-2 focus:ring-[#22c55e]/25';

  return (
    <div className="space-y-6">
      {/* Transparent Estimate Disclaimer */}
      <div className="rounded-2xl border border-sky-300/80 dark:border-sky-800/60 bg-sky-50/90 dark:bg-sky-950/35 p-4 flex items-start gap-3">
        <Info className="h-5 w-5 text-sky-700 dark:text-sky-300 shrink-0 mt-0.5" />
        <p className="text-sm text-sky-950 dark:text-sky-100">
          {t('waterEstimateDisclaimer')}
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Form */}
        <form
          onSubmit={handleCalculate}
          className="xl:col-span-5 rounded-2xl border border-[#dce6de] dark:border-[#1e3a2b] bg-white dark:bg-[#112419] p-5 sm:p-6 space-y-4 shadow-sm"
        >
          <div className="flex items-start gap-2.5">
            <Droplets className="h-5 w-5 text-[#0284c7] dark:text-[#38bdf8] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-lg font-bold text-[#0e281b] dark:text-[#ecf4ef]">
                {t('waterPageTitle')}
              </h2>
              <p className="text-xs text-[#567060] dark:text-[#a2bda9] mt-0.5">
                {t('waterPageSub')}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#2e4a39] dark:text-[#b9d4c2] mb-1">
                {t('waterCropLabel')}
              </label>
              <CropSelectDropdown
                value={cropType}
                onChange={setCropType}
                ariaLabel={t('waterCropLabel')}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2e4a39] dark:text-[#b9d4c2] mb-1">
                {t('waterAreaLabel')} *
              </label>
              <input
                type="number"
                step="0.1"
                min="0.01"
                value={fieldAreaAcres}
                onChange={(e) => setFieldAreaAcres(e.target.value)}
                placeholder={t('waterAreaAcresHint')}
                className={inputClass}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2e4a39] dark:text-[#b9d4c2] mb-1">
                {t('waterSoilTypeLabel')}
              </label>
              <select
                value={soilType}
                onChange={(e) => setSoilType(e.target.value as SoilTypeCategory)}
                className={inputClass}
              >
                {SOIL_TYPES.map((s) => (
                  <option key={s} value={s}>
                    {soilLabel(s)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2e4a39] dark:text-[#b9d4c2] mb-1">
                {t('waterGrowthStageLabel')}
              </label>
              <select
                value={growthStage}
                onChange={(e) => setGrowthStage(e.target.value as CropGrowthStage)}
                className={inputClass}
              >
                {STAGES.map((st) => (
                  <option key={st} value={st}>
                    {stageLabel(st)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2e4a39] dark:text-[#b9d4c2] mb-1">
                {t('waterIrrigMethodLabel')}
              </label>
              <select
                value={irrigationMethod}
                onChange={(e) => setIrrigationMethod(e.target.value as IrrigationMethod)}
                className={inputClass}
              >
                {METHODS.map((m) => (
                  <option key={m} value={m}>
                    {methodLabel(m)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2e4a39] dark:text-[#b9d4c2] mb-1">
                {t('waterLastDateLabel')}
              </label>
              <input
                type="date"
                value={lastIrrigationDate}
                onChange={(e) => setLastIrrigationDate(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          <div className="rounded-xl border border-[#dce6de] dark:border-[#1e3a2b] bg-[#f9fbf9] dark:bg-[#0d1f16] p-3.5 space-y-3">
            <p className="text-[11px] text-[#567060] dark:text-[#98b5a3]">
              {t('waterOptionalHint')}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#2e4a39] dark:text-[#b9d4c2] mb-1">
                  {t('waterSuppliedLabel')}
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={waterSuppliedValue}
                  onChange={(e) => setWaterSuppliedValue(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#2e4a39] dark:text-[#b9d4c2] mb-1">
                  {t('soilUnitLabel')}
                </label>
                <select
                  value={waterSuppliedUnit}
                  onChange={(e) => setWaterSuppliedUnit(e.target.value as 'litres' | 'mm')}
                  className={inputClass}
                >
                  <option value="mm">{t('waterUnitMm')}</option>
                  <option value="litres">{t('waterUnitLitres')}</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#2e4a39] dark:text-[#b9d4c2] mb-1">
                  {t('waterMoistureLabel')}
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max="100"
                  value={soilMoisturePercent}
                  onChange={(e) => setSoilMoisturePercent(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#2e4a39] dark:text-[#b9d4c2] mb-1">
                  {t('waterRainfallLabel')}
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={rainfallMm}
                  onChange={(e) => setRainfallMm(e.target.value)}
                  className={inputClass}
                />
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
            disabled={calculating}
            className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#166534] hover:bg-[#14532d] dark:bg-[#22c55e] dark:hover:bg-[#4ade80] text-white dark:text-[#091c12] font-semibold text-sm transition-colors disabled:opacity-60"
          >
            {calculating && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{calculating ? t('waterCalculatingBtn') : t('waterCalculateBtn')}</span>
          </button>
        </form>

        {/* Results & Comparison */}
        <div className="xl:col-span-7 space-y-5">
          {latestResult && (
            <div className="rounded-2xl border border-[#dce6de] dark:border-[#1e3a2b] bg-white dark:bg-[#112419] p-5 sm:p-6 space-y-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="text-xs font-semibold text-[#567060] dark:text-[#98b5a3]">
                    {t('waterStatusLabel')}:
                  </span>
                  <span
                    className={`px-2.5 py-1 rounded-md border text-xs font-semibold ${getWaterStatusBadgeClass(latestResult.supplyStatus)}`}
                  >
                    {statusLabel(latestResult.supplyStatus)}
                  </span>
                </div>
                <span className="text-[11px] font-semibold px-2.5 py-1 rounded-md border border-[#cfe0d3] dark:border-[#264b36] bg-[#f3f8f4] dark:bg-[#0d1f16] text-[#274c36] dark:text-[#b7dec2]">
                  {latestResult.requirementSource === 'estimated_weather'
                    ? t('waterEstimateBadgeWeather')
                    : t('waterEstimateBadgeBaseline')}
                </span>
              </div>

              {usedLocalFallback && (
                <div className="rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/35 p-3 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                  <Info className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{t('waterFallbackNotice')}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl border border-[#e3ece5] dark:border-[#1e3a2b] bg-[#f7faf8] dark:bg-[#0c1d14] p-3.5">
                  <div className="flex items-center justify-between gap-1">
                    <p className="text-xs text-[#567060] dark:text-[#98b5a3]">
                      {t('waterSuppliedCard')}
                    </p>
                    {latestResult.waterSuppliedMm !== null && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#e9f7ed] dark:bg-[#143020] text-[#14532d] dark:text-[#86efac]">
                        {t('waterMeasuredBadge')}
                      </span>
                    )}
                  </div>
                  <p className="text-lg font-bold text-[#0e281b] dark:text-[#ecf4ef] mt-1 tabular-nums">
                    {latestResult.waterSuppliedMm !== null
                      ? `${latestResult.waterSuppliedMm} mm`
                      : t('waterNotRecorded')}
                  </p>
                  {latestResult.waterSuppliedLitres !== null &&
                  latestResult.waterSuppliedLitres !== undefined ? (
                    <p className="text-[11px] text-[#567060] dark:text-[#98b5a3] mt-0.5 tabular-nums">
                      ≈ {latestResult.waterSuppliedLitres.toLocaleString()} L
                    </p>
                  ) : (
                    <p className="text-[11px] text-[#567060] dark:text-[#98b5a3] mt-0.5">
                      {latestResult.irrigationMethod === 'rainfed'
                        ? t('waterRainfedZeroNote')
                        : t('waterSupplyNote')}
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-[#e3ece5] dark:border-[#1e3a2b] bg-[#f7faf8] dark:bg-[#0c1d14] p-3.5">
                  <div className="flex items-center justify-between gap-1">
                    <p className="text-xs text-[#567060] dark:text-[#98b5a3]">
                      {t('waterRequiredCard')}
                    </p>
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-950/50 text-sky-800 dark:text-sky-200">
                      {t('waterEstimatedBadge')}
                    </span>
                  </div>
                  <p className="text-lg font-bold text-[#0e281b] dark:text-[#ecf4ef] mt-1 tabular-nums">
                    {latestResult.estimatedRequiredMm !== null
                      ? `${latestResult.estimatedRequiredMm} mm`
                      : '—'}
                  </p>
                  {latestResult.estimatedRequiredLitres !== null && (
                    <p className="text-[11px] text-[#567060] dark:text-[#98b5a3] mt-0.5 tabular-nums">
                      ≈ {latestResult.estimatedRequiredLitres.toLocaleString()} L
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-[#e3ece5] dark:border-[#1e3a2b] bg-[#f7faf8] dark:bg-[#0c1d14] p-3.5">
                  <p className="text-xs text-[#567060] dark:text-[#98b5a3]">
                    {t('waterDifferenceCard')}
                  </p>
                  <p
                    className={`text-lg font-bold mt-1 tabular-nums ${
                      latestResult.differenceMm === null
                        ? 'text-[#567060] dark:text-[#98b5a3]'
                        : latestResult.differenceMm >= 0
                          ? 'text-[#166534] dark:text-[#86efac]'
                          : 'text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {latestResult.differenceMm !== null
                      ? `${latestResult.differenceMm > 0 ? '+' : ''}${latestResult.differenceMm} mm`
                      : '—'}
                  </p>
                  {latestResult.differenceMm !== null && (
                    <p className="text-[11px] text-[#567060] dark:text-[#98b5a3] mt-0.5 tabular-nums">
                      {latestResult.differenceMm >= 0
                        ? t('waterSurplusLabel')
                        : t('waterDeficitLabel')}
                      {typeof latestResult.differenceLitres === 'number'
                        ? ` (${latestResult.differenceLitres > 0 ? '+' : ''}${latestResult.differenceLitres.toLocaleString()} L)`
                        : ''}
                    </p>
                  )}
                  {typeof latestResult.daysSinceLastIrrigation === 'number' && (
                    <p className="text-[11px] text-[#567060] dark:text-[#98b5a3] mt-0.5 tabular-nums">
                      {latestResult.daysSinceLastIrrigation} {t('waterDaysAgoSuffix')}
                    </p>
                  )}
                </div>
              </div>

              {/* Explicit missing optional inputs guidance (does not block estimation) */}
              {latestResult.missingFields && latestResult.missingFields.length > 0 && (
                <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/25 p-3.5 text-xs text-amber-950 dark:text-amber-100 space-y-1">
                  <p className="font-semibold flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-700 dark:text-amber-300 shrink-0" />
                    <span>{t('waterMissingFieldsTitle')}</span>
                  </p>
                  <ul className="list-disc pl-5 space-y-0.5 leading-relaxed">
                    {latestResult.missingFields.map((fieldKey) => (
                      <li key={fieldKey}>{missingFieldLabel(fieldKey)}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Comparison Chart */}
              <div>
                <p className="text-xs font-semibold text-[#2e4a39] dark:text-[#b9d4c2] mb-2">
                  {t('waterChartTitle')}
                </p>
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 8, right: 16, left: -12, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#d5e2d8" opacity={0.4} />
                      <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                      <YAxis tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="mm" fill="#0284c7" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-[#2e4a39] dark:text-[#b9d4c2] mb-1.5">
                  {t('waterRecsTitle')}
                </p>
                <ul className="space-y-1.5 text-sm text-[#243d2e] dark:text-[#d6e8dc] list-disc pl-5">
                  {latestResult.recommendations.map((rec, idx) => (
                    <li key={idx}>{rec}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* Water History */}
          <div className="rounded-2xl border border-[#dce6de] dark:border-[#1e3a2b] bg-white dark:bg-[#112419] p-5 shadow-sm">
            <h3 className="text-base font-bold text-[#0e281b] dark:text-[#ecf4ef] mb-3">
              {t('waterHistoryTitle')}
            </h3>
            {records.length === 0 ? (
              <p className="text-sm text-[#567060] dark:text-[#98b5a3]">
                {t('waterHistoryEmpty')}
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
                          {cropLabel(rec.cropType)} · {rec.fieldAreaAcres} {t('acresUnit')}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${getWaterStatusBadgeClass(rec.supplyStatus)}`}
                        >
                          {statusLabel(rec.supplyStatus)}
                        </span>
                      </div>
                      <p className="text-xs text-[#567060] dark:text-[#98b5a3] mt-1 tabular-nums">
                        {new Date(rec.createdAt).toLocaleDateString()} · {methodLabel(rec.irrigationMethod)} · {rec.estimatedRequiredMm ?? '—'} mm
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
                      aria-label={t('waterDeleteBtn')}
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
