import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  ClipboardCheck,
  CloudSun,
  Droplets,
  Eye,
  EyeOff,
  MapPin,
  Mic,
  Navigation,
  RefreshCw,
  Satellite,
  Sprout,
  UserRound,
  Wind,
} from 'lucide-react';
import type {
  ActivityLogItem,
  AnalyzedPhotoRecord,
  CombinedZoneEvaluation,
  FarmProfile,
  FarmerProfile,
  FieldLocation,
  GeeConfigStatus,
  GeeNdviResponse,
  LocalWeatherData,
  PageId,
  PhotoAnalysisResult,
  SatelliteObservation,
} from '../types/fieldvision';
import { DEMO_FARM_ASSETS, buildFieldHealthTimeline } from '../data/demoData';
import { useLanguage } from '../contexts/LanguageContext';
import { useSettings } from '../contexts/SettingsContext';
import { computeWeatherCropRisks, getWeatherCodeKey } from '../utils/weatherRisk';
import type { SpeechController } from '../utils/speechPlayer';
import { StatusIndicator } from '../components/StatusText';
import { LanguageSelector } from '../components/LanguageSelector';
import { AudioGuideButton } from '../components/AudioGuideButton';
import { SatelliteFieldMap } from '../components/SatelliteFieldMap';
import { PhotoObservationModal } from '../components/PhotoObservationModal';
import { CropHealthDetailsPanel } from '../components/CropHealthDetailsPanel';
import { getCropHealthStatusMeta } from '../utils/cropHealthStatus';

interface DashboardPageProps {
  farm: FarmProfile;
  farmerProfile: FarmerProfile | null;
  fieldLocation: FieldLocation | null;
  onOpenLocationModal: () => void;
  currentObservation: SatelliteObservation;
  evaluations: CombinedZoneEvaluation[];
  photos: AnalyzedPhotoRecord[];
  activities?: ActivityLogItem[];
  weather?: LocalWeatherData | null;
  weatherLoading?: boolean;
  onRefreshWeather?: () => void;
  onNavigate: (page: PageId) => void;
  onSelectZone: (zoneId: string, goToPage?: PageId) => void;
  onUpdatePhotoAnalysis?: (
    photoId: string,
    analysis: PhotoAnalysisResult,
    languageCode: string,
  ) => void;
  onDeletePhoto: (id: string) => void;
  speech: SpeechController;
  onOpenVoice: (prompt?: string) => void;
  geeStatus: GeeConfigStatus | null;
  geeResult: GeeNdviResponse | null;
  geeLoading: boolean;
}

function maskMobileNumber(digits: string): string {
  if (digits.length <= 4) return digits;
  return `${'•'.repeat(Math.max(0, digits.length - 4))}${digits.slice(-4)}`;
}

export function DashboardPage({
  farm,
  farmerProfile,
  fieldLocation,
  onOpenLocationModal,
  currentObservation,
  evaluations,
  photos,
  activities = [],
  weather = null,
  weatherLoading = false,
  onRefreshWeather,
  onNavigate,
  onSelectZone,
  onUpdatePhotoAnalysis,
  onDeletePhoto,
  speech,
  onOpenVoice,
  geeStatus,
  geeResult,
  geeLoading,
}: DashboardPageProps) {
  const {
    language,
    t,
    translatePlotName,
    translateCropName,
    formatShortDate,
    formatLongDate,
  } = useLanguage();
  const { settings, formatTemperature, formatDateTime, isDarkActive } = useSettings();

  const [chartMode, setChartMode] = useState<'ndvi' | 'zones'>('zones');
  const [aerialError, setAerialError] = useState(false);
  const [showMobile, setShowMobile] = useState(false);
  const [activePhotoModal, setActivePhotoModal] = useState<AnalyzedPhotoRecord | null>(null);
  const [detailsPhoto, setDetailsPhoto] = useState<AnalyzedPhotoRecord | null>(null);

  const timeline = useMemo(
    () =>
      buildFieldHealthTimeline().map((point) => ({
        ...point,
        label: formatShortDate(point.date, point.label),
      })),
    [formatShortDate],
  );

  // Real scan counts from user photos
  const scanStats = useMemo(() => {
    const healthy = photos.filter((p) => p.analysis.visualCondition === 'healthy').length;
    const monitor = photos.filter((p) => p.analysis.visualCondition === 'monitor').length;
    const urgent = photos.filter((p) => p.analysis.visualCondition === 'needs_inspection').length;
    return {
      total: photos.length,
      healthy,
      flagged: monitor + urgent,
      urgent,
    };
  }, [photos]);

  // Real weather crop risks derived strictly from Open-Meteo metrics
  const weatherRisks = useMemo(
    () =>
      settings.notifyWeatherRisk
        ? computeWeatherCropRisks(weather, {
            humiditySuffix: t('unitHumidityRh'),
            rain3dSuffix: t('unitRain3d'),
            windSuffix: t('unitWindKmh'),
          })
        : [],
    [weather, settings.notifyWeatherRisk, t],
  );
  const highWeatherRiskCount = weatherRisks.filter((r) => r.level === 'high').length;
  const highRiskAlertTotal =
    (settings.notifyHighRisk ? scanStats.urgent : 0) + highWeatherRiskCount;

  // Donut distribution data: real scans when present, clearly labeled Demo Farm plots otherwise
  const hasRealScans = photos.length > 0;
  const distributionData = useMemo(() => {
    if (hasRealScans) {
      const monitorOnly = scanStats.flagged - scanStats.urgent;
      return [
        { name: t('statusHealthy'), value: scanStats.healthy, color: '#15803d' },
        { name: t('statusMonitor'), value: monitorOnly, color: '#eab308' },
        { name: t('statusNeedsInspection'), value: scanStats.urgent, color: '#dc2626' },
      ].filter((d) => d.value > 0);
    }
    const h = evaluations.filter((e) => e.combinedStatus === 'healthy').length;
    const m = evaluations.filter((e) => e.combinedStatus === 'monitor').length;
    const n = evaluations.filter((e) => e.combinedStatus === 'needs_inspection').length;
    return [
      { name: t('statusHealthy'), value: h, color: '#15803d' },
      { name: t('statusMonitor'), value: m, color: '#eab308' },
      { name: t('statusNeedsInspection'), value: n, color: '#dc2626' },
    ].filter((d) => d.value > 0);
  }, [hasRealScans, scanStats, evaluations, t]);

  const recentPhotos = [...photos]
    .sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime())
    .slice(0, 4);

  const latestWithTreatment = useMemo(
    () =>
      [...photos]
        .sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime())
        .find((p) => Boolean(p.analysis.treatmentGuidance)),
    [photos],
  );

  const localizedCropsList = farm.primaryCrops
    .map((crop) => translateCropName(crop))
    .join(', ');

  const liveGeeData = geeResult?.ok && geeResult.data ? geeResult.data : null;
  const hasLiveGeeNdvi = Boolean(liveGeeData && liveGeeData.avgNdvi !== null);
  const liveGeeDate = liveGeeData?.acquisitionDate
    ? formatShortDate(
        liveGeeData.acquisitionDate.slice(0, 10),
        liveGeeData.acquisitionDate.slice(0, 10),
      )
    : '';

  const avgFarmNdvi = (
    currentObservation.cells.reduce((sum, c) => sum + c.ndvi, 0) /
    currentObservation.cells.length
  ).toFixed(2);

  const kpiCards = [
    {
      label: t('dashKpiTotalScans'),
      value: String(scanStats.total),
      detail:
        scanStats.total > 0
          ? `${t('dashRealDataTag')} · ${t('navHistory')}`
          : t('photoNone'),
      action: () => onNavigate(scanStats.total > 0 ? 'history' : 'photo-analysis'),
    },
    {
      label: t('dashKpiHealthy'),
      value: String(scanStats.healthy),
      detail: t('statusHealthy'),
      accent: 'text-[#15803d] dark:text-[#4ade80]',
      action: () => onNavigate('history'),
    },
    {
      label: t('dashKpiFlagged'),
      value: String(scanStats.flagged),
      detail: `${scanStats.urgent} ${t('statusNeedsInspection')}`,
      accent: scanStats.flagged > 0 ? 'text-amber-700 dark:text-amber-400' : undefined,
      action: () => onNavigate('combined'),
    },
    {
      label: t('dashKpiHighRisk'),
      value: String(highRiskAlertTotal),
      detail:
        liveGeeData && liveGeeData.avgNdvi !== null
          ? `NDVI ${liveGeeData.avgNdvi.toFixed(2)} (${t('geeLiveBadge')})`
          : `NDVI ${avgFarmNdvi} (${t('dashSampleDataTag')})`,
      accent: highRiskAlertTotal > 0 ? 'text-red-700 dark:text-red-400' : undefined,
      action: () => onNavigate(highWeatherRiskCount > 0 ? 'satellite' : 'combined'),
    },
  ];

  const chartGridStroke = isDarkActive ? '#1e3c2b' : '#e6ede7';
  const chartAxisTick = isDarkActive ? '#9ab5a5' : '#4f6559';
  const chartTooltipBg = isDarkActive ? '#0c1e15' : '#ffffff';
  const chartTooltipBorder = isDarkActive ? '#264d36' : '#dde5de';

  return (
    <div className="space-y-6">
      {/* Home Language Selector */}
      <LanguageSelector onOpenAll={() => onNavigate('language')} />

      {/* Top Real KPI Cards */}
      <section
        aria-label={t('pageDashboardTitle')}
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
      >
        {kpiCards.map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={card.action}
            className="text-left bg-white dark:bg-[#0f2419] border border-[#dce5dd] dark:border-white/10 rounded-2xl p-5 hover:border-[#86c99d] dark:hover:border-[#4ade80]/40 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#166534] group"
          >
            <p className="text-xs font-medium text-[#4f6559] dark:text-[#9bb5a6]">
              {card.label}
            </p>
            <p
              className={`mt-2 font-mono text-3xl font-bold tracking-tight tabular-nums ${
                card.accent ?? 'text-[#0e281b] dark:text-white'
              }`}
            >
              {card.value}
            </p>
            <p className="mt-2 flex items-center justify-between gap-2 text-xs text-[#5d7367] dark:text-[#8fa899]">
              <span className="truncate">{card.detail}</span>
              <ArrowRight
                className="h-3.5 w-3.5 shrink-0 text-[#86a392] group-hover:text-[#0e281b] dark:group-hover:text-white group-hover:translate-x-0.5 transition-all"
                aria-hidden="true"
              />
            </p>
          </button>
        ))}
      </section>

      {/* Farmer Profile Summary + Live Weather & Crop Risk */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Weather & Crop Risk */}
        <div className="lg:col-span-7 bg-white dark:bg-[#0f2419] border border-[#dce5dd] dark:border-white/10 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#e9f5ec] dark:bg-[#183827] text-[#14532d] dark:text-[#86efac] flex items-center justify-center shrink-0">
                <CloudSun className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-base font-bold text-[#0e281b] dark:text-white">
                  {t('dashWeatherCardTitle')}
                </h2>
                <p className="text-xs text-[#53685c] dark:text-[#96b0a1]">
                  {fieldLocation
                    ? [fieldLocation.village, fieldLocation.district, fieldLocation.state]
                        .filter(Boolean)
                        .join(', ') ||
                      `${fieldLocation.latitude.toFixed(4)}°, ${fieldLocation.longitude.toFixed(4)}°`
                    : t('dashWeatherNoLoc')}
                </p>
              </div>
            </div>

            {fieldLocation && onRefreshWeather ? (
              <button
                type="button"
                onClick={onRefreshWeather}
                disabled={weatherLoading}
                className="h-8 w-8 rounded-lg border border-[#dce5dd] dark:border-white/15 flex items-center justify-center text-[#3c5646] dark:text-[#b6cfc0] hover:bg-[#f0f5f1] dark:hover:bg-white/10 disabled:opacity-50 shrink-0"
                title={t('dashWeatherRefresh')}
                aria-label={t('dashWeatherRefresh')}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${weatherLoading ? 'animate-spin' : ''}`} />
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenLocationModal}
                className="h-8 px-3 rounded-lg bg-[#14532d] dark:bg-[#22c55e] text-white dark:text-[#052e16] text-xs font-semibold whitespace-nowrap shrink-0"
              >
                {t('dashWeatherSetLoc')}
              </button>
            )}
          </div>

          {weather ? (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-xl bg-[#f6faf7] dark:bg-[#0b1b13] border border-[#e5ede6] dark:border-white/10">
                  <p className="text-[11px] text-[#53685c] dark:text-[#96b0a1]">
                    {t('dashWeatherTemp')}
                  </p>
                  <p className="mt-1 font-mono text-lg font-bold text-[#0e281b] dark:text-white tabular-nums">
                    {formatTemperature(weather.temperatureC)}
                  </p>
                  <p className="text-[11px] text-[#496354] dark:text-[#96b0a1] truncate">
                    {t(getWeatherCodeKey(weather.weatherCode) as Parameters<typeof t>[0])}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[#f6faf7] dark:bg-[#0b1b13] border border-[#e5ede6] dark:border-white/10">
                  <p className="text-[11px] text-[#53685c] dark:text-[#96b0a1] inline-flex items-center gap-1">
                    <Droplets className="w-3 h-3" /> {t('dashWeatherHumidity')}
                  </p>
                  <p className="mt-1 font-mono text-lg font-bold text-[#0e281b] dark:text-white tabular-nums">
                    {weather.humidityPercent !== null ? `${Math.round(weather.humidityPercent)}%` : '—'}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[#f6faf7] dark:bg-[#0b1b13] border border-[#e5ede6] dark:border-white/10">
                  <p className="text-[11px] text-[#53685c] dark:text-[#96b0a1]">
                    {t('dashWeatherRain3d')}
                  </p>
                  <p className="mt-1 font-mono text-lg font-bold text-[#0e281b] dark:text-white tabular-nums">
                    {weather.forecast3DayRainMm !== null
                      ? `${weather.forecast3DayRainMm.toFixed(1)} mm`
                      : '—'}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[#f6faf7] dark:bg-[#0b1b13] border border-[#e5ede6] dark:border-white/10">
                  <p className="text-[11px] text-[#53685c] dark:text-[#96b0a1] inline-flex items-center gap-1">
                    <Wind className="w-3 h-3" /> {t('dashWeatherWind')}
                  </p>
                  <p className="mt-1 font-mono text-lg font-bold text-[#0e281b] dark:text-white tabular-nums">
                    {weather.windSpeedKmh !== null
                      ? `${Math.round(weather.windSpeedKmh)} ${t('unitWindKmh')}`
                      : '—'}
                  </p>
                </div>
              </div>

              {weatherRisks.length > 0 && (
                <div className="space-y-2">
                  {weatherRisks.slice(0, 2).map((risk) => (
                    <div
                      key={risk.id}
                      className={`p-3 rounded-xl border flex items-start gap-2.5 text-xs ${
                        risk.level === 'high'
                          ? 'bg-red-50 dark:bg-red-950/35 border-red-200 dark:border-red-800/50 text-red-900 dark:text-red-200'
                          : risk.level === 'moderate'
                            ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/45 text-amber-900 dark:text-amber-200'
                            : 'bg-[#f0f9f2] dark:bg-[#122e1d] border-[#c2e3ca] dark:border-[#245937] text-[#14532d] dark:text-[#a7f3be]'
                      }`}
                    >
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2 font-semibold">
                          <span>{t(risk.titleKey as Parameters<typeof t>[0])}</span>
                          <span className="font-mono tabular-nums opacity-80 shrink-0">
                            {risk.metricValue}
                          </span>
                        </div>
                        <p className="mt-0.5 opacity-90 leading-relaxed">
                          {t(risk.detailKey as Parameters<typeof t>[0])}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="p-4 rounded-xl bg-[#f6faf7] dark:bg-[#0b1b13] border border-[#e5ede6] dark:border-white/10 text-xs text-[#4f6559] dark:text-[#96b0a1] flex items-center justify-between gap-3">
              <span>{weatherLoading ? t('geeLoading') : t('dashWeatherNoLoc')}</span>
              {!fieldLocation && (
                <button
                  type="button"
                  onClick={onOpenLocationModal}
                  className="font-semibold text-[#14532d] dark:text-[#86efac] hover:underline whitespace-nowrap"
                >
                  {t('dashWeatherSetLoc')} →
                </button>
              )}
            </div>
          )}
        </div>

        {/* Farmer Profile & Treatment */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <div className="bg-white dark:bg-[#0f2419] border border-[#dce5dd] dark:border-white/10 rounded-2xl p-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="h-12 w-12 rounded-full overflow-hidden border border-[#cde0d1] dark:border-white/15 bg-[#eef5ef] dark:bg-[#173626] flex items-center justify-center shrink-0">
                {farmerProfile?.photoDataUrl ? (
                  <img
                    src={farmerProfile.photoDataUrl}
                    alt={farmerProfile.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <UserRound className="h-6 w-6 text-[#166534] dark:text-[#86efac]" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0 space-y-0.5">
                <p className="text-[11px] font-semibold text-[#166534] dark:text-[#86efac]">
                  {t('dashProfileCardTitle')}
                </p>
                {farmerProfile ? (
                  <>
                    <h2 className="font-display text-base font-bold text-[#0e281b] dark:text-white truncate">
                      {farmerProfile.name}
                    </h2>
                    <p className="text-xs text-[#4f6559] dark:text-[#96b0a1] truncate">
                      {[farmerProfile.village, farmerProfile.district, farmerProfile.state]
                        .filter(Boolean)
                        .join(', ')}
                    </p>
                    {farmerProfile.mobileNumber && (
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#5d7367] dark:text-[#8fa899] tabular-nums">
                        {showMobile
                          ? farmerProfile.mobileNumber
                          : maskMobileNumber(farmerProfile.mobileNumber)}
                        <button
                          type="button"
                          onClick={() => setShowMobile((prev) => !prev)}
                          className="p-0.5 text-[#166534] dark:text-[#86efac]"
                          aria-label={showMobile ? t('profileHideMobile') : t('profileShowMobile')}
                        >
                          {showMobile ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                        </button>
                      </span>
                    )}
                  </>
                ) : (
                  <p className="text-xs text-[#4f6559] dark:text-[#96b0a1] line-clamp-2">
                    {t('dashProfileEmpty')}
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className="h-9 px-3.5 rounded-xl border border-[#c8d8cb] dark:border-white/15 bg-white dark:bg-transparent text-xs font-semibold text-[#0e281b] dark:text-[#ecf5ef] hover:bg-[#f1f6f2] dark:hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
            >
              {farmerProfile ? t('dashProfileEditBtn') : t('dashProfileCreateBtn')}
            </button>
          </div>

          <div className="bg-white dark:bg-[#0f2419] border border-[#dce5dd] dark:border-white/10 rounded-2xl p-5 flex-1 flex flex-col justify-between gap-3">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#166534] dark:text-[#86efac]">
                  {t('chdTitle')}
                </p>
                {(latestWithTreatment ?? recentPhotos[0]) && (() => {
                  const target = latestWithTreatment ?? recentPhotos[0];
                  const meta = getCropHealthStatusMeta(target.analysis);
                  return (
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border whitespace-nowrap ${meta.badgeClass}`}
                    >
                      {t(meta.labelKey)}
                    </span>
                  );
                })()}
              </div>
              {latestWithTreatment?.analysis.treatmentGuidance ? (
                <p className="text-xs text-[#33483c] dark:text-[#dbeee1] leading-relaxed line-clamp-2">
                  {latestWithTreatment.analysis.treatmentGuidance.immediateSteps[0] ||
                    latestWithTreatment.analysis.treatmentGuidance.whyRecommended}
                </p>
              ) : recentPhotos[0] ? (
                <p className="text-xs text-[#33483c] dark:text-[#dbeee1] leading-relaxed line-clamp-2">
                  {recentPhotos[0].analysis.likelyProblem || recentPhotos[0].analysis.summary}
                </p>
              ) : (
                <p className="text-xs text-[#5d7367] dark:text-[#96b0a1] leading-relaxed">
                  {t('dashNoTreatmentYet')}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                const target = latestWithTreatment ?? recentPhotos[0];
                if (target) {
                  setDetailsPhoto(target);
                } else {
                  onNavigate('photo-analysis');
                }
              }}
              className="self-start inline-flex items-center gap-1.5 text-xs font-semibold text-[#14532d] dark:text-[#86efac] hover:underline"
            >
              <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('chdOpenBtn')}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {/* Prominent Voice Assistant Strip */}
      <section className="bg-[#0e281b] dark:bg-[#102d1e] border border-transparent dark:border-[#245937] text-white rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
        <div className="space-y-1.5 min-w-0">
          <h2 className="font-display text-xl font-bold">{t('voiceTitle')}</h2>
          <p className="text-sm text-[#c7ddd0] max-w-2xl leading-relaxed">
            {t('voiceSubtitle')}
          </p>
          <div className="pt-2 flex flex-wrap gap-2">
            {[t('vaQuickPrompt1'), t('vaQuickPrompt2')].map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => onOpenVoice(prompt)}
                className="text-xs font-medium px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-[#f1f8f3] transition-colors text-left"
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onOpenVoice()}
            className="inline-flex items-center justify-center gap-2.5 min-h-[48px] px-5 py-2.5 rounded-xl bg-[#86efac] text-[#052e16] text-sm sm:text-base font-semibold hover:bg-[#4ade80] active:scale-[0.98] transition-all shadow-md whitespace-nowrap"
          >
            <Mic className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{t('micTapToSpeak')}</span>
          </button>
          <AudioGuideButton
            id="guide-dashboard"
            text={t('guideDashboard')}
            speech={speech}
            variant="outline"
          />
        </div>
      </section>

      {/* Farm Spotlight Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch bg-white dark:bg-[#0f2419] border border-[#dce5dd] dark:border-white/10 rounded-2xl overflow-hidden">
        <div className="lg:col-span-7 p-6 lg:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <p className="text-xs font-semibold text-[#166534] dark:text-[#86efac]">
              {t('heroKicker')} · {t('farmSeason')} · {t('dashSampleDataTag')}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0e281b] dark:text-white text-balance">
              {t('farmName')}
            </h2>
            <p className="text-sm sm:text-[15px] leading-relaxed text-[#41574b] dark:text-[#b6cfc0] max-w-2xl">
              {t('heroBody')}
            </p>
          </div>

          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#4f6559] dark:text-[#96b0a1]">
              <span>{t('farmLocation')}</span>
              <span aria-hidden="true">·</span>
              <span>{localizedCropsList}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {formatLongDate(currentObservation.date, currentObservation.displayDate)}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('satellite')}
                className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#14532d] dark:bg-[#22c55e] text-white dark:text-[#052e16] text-sm font-semibold hover:bg-[#0e281b] dark:hover:bg-[#16a34a] transition-colors whitespace-nowrap shrink-0"
              >
                <Satellite className="h-4 w-4 text-[#86efac] dark:text-[#052e16]" aria-hidden="true" />
                <span>{t('openMapBtn')}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('photo-analysis')}
                className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl border border-[#c8d8cb] dark:border-white/15 bg-white dark:bg-transparent text-[#0e281b] dark:text-[#ecf5ef] text-sm font-semibold hover:bg-[#f1f6f2] dark:hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
              >
                <Camera className="h-4 w-4 text-[#166534] dark:text-[#86efac]" aria-hidden="true" />
                <span>{t('uploadPhotoBtn')}</span>
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 relative min-h-[220px] lg:min-h-full bg-[#153a28]">
          {!aerialError ? (
            <img
              src={DEMO_FARM_ASSETS.aerialMap}
              alt={t('farmName')}
              referrerPolicy="no-referrer"
              onError={() => setAerialError(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-6 text-[#dcfce7] gap-2">
              <Sprout className="h-8 w-8 text-[#86efac]" />
              <span className="text-sm font-medium">{t('farmName')}</span>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0a1f15]/82 via-[#0a1f15]/20 to-transparent" />
          <div className="absolute bottom-4 left-4 right-4 text-white space-y-1">
            <p className="text-xs font-medium text-[#bbf7d0]">{t('notLiveSatOverlay')}</p>
            <p className="text-sm font-medium leading-snug">
              {t('plotsTotalPrefix')} · {farm.totalAreaAcres.toFixed(1)} {t('acresUnit')}
            </p>
          </div>
        </div>
      </section>

      {/* GPS Field Location + Live Satellite Map Preview */}
      <section className="bg-white dark:bg-[#0f2419] border border-[#dce5dd] dark:border-white/10 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-bold text-[#0e281b] dark:text-white">
              {t('dashMapPreviewTitle')}
            </h2>
            <p className="text-xs text-[#5d7367] dark:text-[#96b0a1]">{t('dashMapPreviewSub')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenLocationModal}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-xl bg-[#14532d] dark:bg-[#22c55e] text-white dark:text-[#052e16] text-xs font-semibold hover:bg-[#0e281b] dark:hover:bg-[#16a34a] transition-colors whitespace-nowrap"
            >
              <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {!fieldLocation ? t('gpsUseMyLocationBtn') : t('gpsUpdateLocationBtn')}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('satellite')}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-xl border border-[#c8d8cb] dark:border-white/15 bg-white dark:bg-transparent text-[#0e281b] dark:text-[#ecf5ef] text-xs font-medium hover:bg-[#f1f6f2] dark:hover:bg-white/10 transition-colors whitespace-nowrap"
            >
              <span>{t('satOpenFullMapBtn')}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#33483c] dark:text-[#b6cfc0]">
          <span className="inline-flex items-center gap-1.5 font-medium text-[#0e281b] dark:text-white">
            <MapPin className="h-3.5 w-3.5 text-[#166534] dark:text-[#86efac]" aria-hidden="true" />
            {fieldLocation
              ? [fieldLocation.village, fieldLocation.mandal, fieldLocation.district, fieldLocation.state]
                  .filter(Boolean)
                  .join(', ') ||
                `${fieldLocation.latitude.toFixed(5)}°, ${fieldLocation.longitude.toFixed(5)}°`
              : t('gpsNotSet')}
          </span>
          {fieldLocation && (
            <>
              <span className="font-mono text-[#5d7367] dark:text-[#8fa899] tabular-nums">
                {fieldLocation.latitude.toFixed(5)}°, {fieldLocation.longitude.toFixed(5)}°
              </span>
              <span className="text-[#166534] dark:text-[#86efac]">
                {fieldLocation.source === 'gps' ? t('gpsSourceGps') : t('gpsSourceManual')}
                {fieldLocation.accuracyMeters
                  ? ` · ±${fieldLocation.accuracyMeters}${t('gpsMetersUnit')}`
                  : ''}
              </span>
            </>
          )}
        </div>

        {hasLiveGeeNdvi && liveGeeData ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl bg-[#f0fdf4] dark:bg-[#122e1d] border border-[#86efac] dark:border-[#245937] px-3.5 py-2.5 text-xs text-[#14532d] dark:text-[#bbf7d0]">
            <span className="font-bold uppercase tracking-wide">{t('geeLiveBadge')}</span>
            <span className="font-mono tabular-nums">
              {t('geeAvgNdviLabel')}: <strong>{liveGeeData.avgNdvi?.toFixed(3)}</strong>
            </span>
            <span className="font-mono tabular-nums">
              {t('geeDateLabel')}: {liveGeeDate}
            </span>
            {liveGeeData.cloudCoverPercent !== null && (
              <span className="font-mono tabular-nums">
                {t('geeCloudLabel')}: {liveGeeData.cloudCoverPercent}%
              </span>
            )}
            <span className="font-mono opacity-85">{liveGeeData.ndviLayer.formula}</span>
          </div>
        ) : geeLoading ? (
          <div className="rounded-xl bg-[#f0f7f2] dark:bg-[#122e1d] border border-[#cde0d1] dark:border-[#245937] px-3.5 py-2 text-xs text-[#1e3d2b] dark:text-[#bbf7d0]">
            {t('geeLoading')}
          </div>
        ) : geeStatus && !geeStatus.configured ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#fffbeb] dark:bg-amber-950/30 border border-[#fde68a] dark:border-amber-800/45 px-3.5 py-2 text-xs text-[#78350f] dark:text-amber-200">
            <span>{t('geeDashNotConnectedNote')}</span>
            <button
              type="button"
              onClick={() => onNavigate('satellite')}
              className="font-semibold underline whitespace-nowrap"
            >
              {t('satOpenFullMapBtn')}
            </button>
          </div>
        ) : null}

        <SatelliteFieldMap
          fieldLocation={fieldLocation}
          photos={photos}
          currentObservation={currentObservation}
          showDemoNdviOverlay={!liveGeeData?.ndviLayer.tileUrlTemplate}
          showPhotoMarkers
          liveNdviTileUrl={liveGeeData?.ndviLayer.tileUrlTemplate ?? null}
          liveAoiBounds={liveGeeData?.aoiBounds ?? null}
          liveTileMode={liveGeeData?.ndviLayer.tileUrlTemplate ? 'ndvi' : 'none'}
          heightClass="h-[290px] sm:h-[330px]"
          onSelectPhotoMarker={(photo) => setActivePhotoModal(photo)}
          selectedPhotoId={activePhotoModal?.id ?? null}
        />

        <p className="text-[11px] text-[#5d7367] dark:text-[#8fa899]">
          {t('satPhotoPinDisclosure')}
        </p>
      </section>

      {/* Analytics Charts Row: Field Health Timeline + Disease/Condition Distribution Donut */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-7 bg-white dark:bg-[#0f2419] border border-[#dce5dd] dark:border-white/10 rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0e281b] dark:text-white">
                {t('fieldHealthTitle')}
              </h2>
              <p className="text-xs text-[#5d7367] dark:text-[#96b0a1] mt-0.5">
                {t('fieldHealthSub')} · {t('dashSampleDataTag')}
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#f0f4f1] dark:bg-[#0a1a12] rounded-lg">
              <button
                type="button"
                onClick={() => setChartMode('zones')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  chartMode === 'zones'
                    ? 'bg-white dark:bg-[#173626] text-[#0e281b] dark:text-white shadow-sm'
                    : 'text-[#4f6559] dark:text-[#96b0a1]'
                }`}
              >
                {t('tabGridBands')}
              </button>
              <button
                type="button"
                onClick={() => setChartMode('ndvi')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  chartMode === 'ndvi'
                    ? 'bg-white dark:bg-[#173626] text-[#0e281b] dark:text-white shadow-sm'
                    : 'text-[#4f6559] dark:text-[#96b0a1]'
                }`}
              >
                {t('tabAverageNdvi')}
              </button>
            </div>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              {chartMode === 'zones' ? (
                <BarChart data={timeline} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartGridStroke} vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: chartAxisTick, fontSize: 12 }}
                    axisLine={{ stroke: chartGridStroke }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: chartAxisTick, fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: chartTooltipBg,
                      borderColor: chartTooltipBorder,
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: isDarkActive ? '#ecf5ef' : '#0e281b',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                  <Bar
                    dataKey="healthyZones"
                    name={t('chartHigherLabel')}
                    stackId="a"
                    fill="#15803d"
                  />
                  <Bar
                    dataKey="moderateZones"
                    name={t('chartModerateLabel')}
                    stackId="a"
                    fill="#eab308"
                  />
                  <Bar
                    dataKey="lowZones"
                    name={t('chartLowerLabel')}
                    stackId="a"
                    fill="#dc2626"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              ) : (
                <AreaChart data={timeline} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="ndviAreaFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#22c55e" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#22c55e" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartGridStroke} vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: chartAxisTick, fontSize: 12 }}
                    axisLine={{ stroke: chartGridStroke }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0.3, 0.9]}
                    tick={{ fill: chartAxisTick, fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: chartTooltipBg,
                      borderColor: chartTooltipBorder,
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: isDarkActive ? '#ecf5ef' : '#0e281b',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="avgNdvi"
                    name={t('chartAvgLabel')}
                    stroke={isDarkActive ? '#4ade80' : '#14532d'}
                    strokeWidth={2.5}
                    fill="url(#ndviAreaFill)"
                  />
                </AreaChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        {/* Condition Distribution Donut Chart */}
        <div className="xl:col-span-5 bg-white dark:bg-[#0f2419] border border-[#dce5dd] dark:border-white/10 rounded-2xl p-6 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-[#0e281b] dark:text-white">
                {t('dashDiseaseDistTitle')}
              </h2>
              <span className="text-[11px] font-semibold text-[#53685c] dark:text-[#96b0a1]">
                {hasRealScans ? t('dashRealDataTag') : t('dashSampleDataTag')}
              </span>
            </div>
            <p className="text-xs text-[#5d7367] dark:text-[#96b0a1] mt-0.5">
              {hasRealScans ? t('dashDiseaseDistSubReal') : t('dashDiseaseDistSubSample')}
            </p>
          </div>

          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={distributionData}
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={84}
                  paddingAngle={3}
                  dataKey="value"
                  stroke="none"
                >
                  {distributionData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: chartTooltipBg,
                    borderColor: chartTooltipBorder,
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: isDarkActive ? '#ecf5ef' : '#0e281b',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#ebf1ec] dark:border-white/10 text-xs">
            {distributionData.map((item) => (
              <div key={item.name} className="text-center">
                <p className="font-mono text-lg font-bold text-[#0e281b] dark:text-white tabular-nums">
                  {item.value}
                </p>
                <p className="inline-flex items-center gap-1.5 text-[11px] text-[#53685c] dark:text-[#96b0a1]">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="truncate">{item.name}</span>
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Recent Crop Scans + Recent Activities */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 bg-white dark:bg-[#0f2419] border border-[#dce5dd] dark:border-white/10 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0e281b] dark:text-white">
                {t('dashRecentScansTitle')}
              </h2>
              <p className="text-xs text-[#5d7367] dark:text-[#96b0a1] mt-0.5">
                {t('recentAnalysisSub')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate(photos.length > 0 ? 'history' : 'photo-analysis')}
              className="text-xs font-semibold text-[#166534] dark:text-[#86efac] hover:underline whitespace-nowrap shrink-0"
            >
              {photos.length > 0 ? t('dashViewAllHistory') : t('uploadPhotoBtn')}
            </button>
          </div>

          {recentPhotos.length > 0 ? (
            <div className="divide-y divide-[#eaf0eb] dark:divide-white/8">
              {recentPhotos.map((record) => {
                const meta = getCropHealthStatusMeta(record.analysis);
                return (
                <button
                  key={record.id}
                  type="button"
                  onClick={() => setDetailsPhoto(record)}
                  className="w-full py-3 first:pt-0 last:pb-0 flex items-start gap-3.5 text-left hover:opacity-90 transition-opacity"
                >
                  <img
                    src={record.previewDataUrl}
                    alt={record.fileName}
                    referrerPolicy="no-referrer"
                    className="h-14 w-16 rounded-xl object-cover border border-[#dde5de] dark:border-white/10 shrink-0"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-[#0e281b] dark:text-white truncate">
                        {record.analysis.identifiedCrop || translateCropName(record.cropType)}
                      </p>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border whitespace-nowrap ${meta.badgeClass}`}
                      >
                        {t(meta.labelKey)}
                      </span>
                    </div>
                    <p className="text-xs text-[#5d7367] dark:text-[#96b0a1] line-clamp-1">
                      {record.analysis.likelyProblem || record.analysis.summary}
                    </p>
                    <p className="text-[11px] text-[#6d8276] dark:text-[#849e8f] tabular-nums">
                      {translatePlotName(record.zoneId, record.zoneLabel)}
                      {typeof record.analysis.healthScore === 'number'
                        ? ` · ${record.analysis.healthScore}/100`
                        : ''}
                      {' · '}
                      <span className="font-semibold text-[#14532d] dark:text-[#86efac]">
                        {t('chdOpenBtn')}
                      </span>
                    </p>
                  </div>
                </button>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl bg-[#f6f9f6] dark:bg-[#0b1b13] border border-[#e3ebe4] dark:border-white/10 p-5 space-y-3">
              <p className="text-sm font-semibold text-[#0e281b] dark:text-white">
                {t('noPhotosTitle')}
              </p>
              <p className="text-xs leading-relaxed text-[#4f6559] dark:text-[#96b0a1]">
                {t('noPhotosBody')}
              </p>
              <button
                type="button"
                onClick={() => onNavigate('photo-analysis')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14532d] dark:text-[#86efac] hover:underline"
              >
                <span>{t('uploadPhotoBtn')}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        {/* Recent Activities Feed */}
        <div className="xl:col-span-5 bg-white dark:bg-[#0f2419] border border-[#dce5dd] dark:border-white/10 rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-[#0e281b] dark:text-white">
            {t('dashActivityTitle')}
          </h2>

          {activities.length > 0 ? (
            <ul className="divide-y divide-[#eaf0eb] dark:divide-white/8 text-sm">
              {activities.slice(0, 6).map((act) => (
                <li key={act.id} className="py-2.5 first:pt-0 last:pb-0 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-medium text-[#0e281b] dark:text-white truncate">
                      {act.title}
                    </p>
                    <span className="text-[11px] text-[#6d8276] dark:text-[#8fa899] tabular-nums whitespace-nowrap shrink-0">
                      {formatDateTime(act.timestamp, language.bcp47, '')}
                    </span>
                  </div>
                  <p className="text-xs text-[#53685c] dark:text-[#96b0a1] truncate">
                    {act.detail}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-[#53685c] dark:text-[#96b0a1] leading-relaxed">
              {t('dashActivityEmpty')}
            </p>
          )}
        </div>
      </section>

      {/* Plot Summary Table */}
      <section className="bg-white dark:bg-[#0f2419] border border-[#dce5dd] dark:border-white/10 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#eaf0eb] dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[#0e281b] dark:text-white">
              {t('plotSummaryTitle')}
            </h2>
            <p className="text-xs text-[#5d7367] dark:text-[#96b0a1]">
              {t('plotSummarySub')} · {t('dashSampleDataTag')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('combined')}
            className="text-xs font-semibold text-[#166534] dark:text-[#86efac] hover:underline whitespace-nowrap shrink-0"
          >
            {t('openCombinedBtn')}
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[#f7faf7] dark:bg-[#0b1b13] text-left text-xs font-medium text-[#4f6559] dark:text-[#96b0a1] border-b border-[#eaf0eb] dark:border-white/10">
                <th className="py-3 px-6">{t('colPlot')}</th>
                <th className="py-3 px-4">{t('colCrop')}</th>
                <th className="py-3 px-4 text-right">{t('colArea')}</th>
                <th className="py-3 px-4 text-right">{t('colAvgNdvi')}</th>
                <th className="py-3 px-4 text-right">{t('colMinNdvi')}</th>
                <th className="py-3 px-4">{t('colPhoto')}</th>
                <th className="py-3 px-6">{t('colStatus')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef3ef] dark:divide-white/8">
              {evaluations.map((ev) => (
                <tr
                  key={ev.zone.id}
                  onClick={() => onSelectZone(ev.zone.id, 'combined')}
                  className="hover:bg-[#f6faf7] dark:hover:bg-white/[0.03] cursor-pointer transition-colors"
                >
                  <td className="py-3 px-6 font-medium text-[#0e281b] dark:text-white whitespace-nowrap">
                    {translatePlotName(ev.zone.id, ev.zone.name)}
                  </td>
                  <td className="py-3 px-4 text-[#41574b] dark:text-[#b6cfc0] whitespace-nowrap">
                    {translateCropName(ev.zone.crop)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-[#41574b] dark:text-[#b6cfc0]">
                    {ev.zone.areaAcres.toFixed(1)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#0e281b] dark:text-white">
                    {ev.avgNdvi.toFixed(2)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-[#41574b] dark:text-[#b6cfc0]">
                    {ev.minNdvi.toFixed(2)}
                  </td>
                  <td className="py-3 px-4 text-xs text-[#5d7367] dark:text-[#96b0a1] whitespace-nowrap">
                    {ev.latestPhoto ? t('photoAttached') : t('photoNone')}
                  </td>
                  <td className="py-3 px-6 whitespace-nowrap">
                    <StatusIndicator status={ev.combinedStatus} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <PhotoObservationModal
        photo={activePhotoModal}
        zoneEvaluation={
          activePhotoModal
            ? evaluations.find((e) => e.zone.id === activePhotoModal.zoneId)
            : undefined
        }
        speech={speech}
        onClose={() => setActivePhotoModal(null)}
        onNavigateToAnalysis={(zoneId, page) => onSelectZone(zoneId, page)}
        onOpenCropHealthDetails={(photo) => setDetailsPhoto(photo)}
        onDeletePhoto={onDeletePhoto}
      />

      <CropHealthDetailsPanel
        record={detailsPhoto}
        speech={speech}
        onClose={() => setDetailsPhoto(null)}
        onRecordTranslated={(photoId, analysis, languageCode) => {
          onUpdatePhotoAnalysis?.(photoId, analysis, languageCode);
        }}
      />
    </div>
  );
}
