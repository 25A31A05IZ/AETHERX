import { useMemo } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { ArrowRight, Camera, Info, Satellite, TrendingDown, TrendingUp } from 'lucide-react';
import type {
  AnalyzedPhotoRecord,
  CombinedZoneEvaluation,
  PageId,
  SatelliteObservation,
} from '../types/fieldvision';
import { getNdviColor } from '../data/demoData';
import { getStatusMeta } from '../utils/combinedAnalysis';
import { useLanguage } from '../contexts/LanguageContext';
import { useSettings } from '../contexts/SettingsContext';
import type { SpeechController } from '../utils/speechPlayer';
import { StatusIndicator } from '../components/StatusText';
import { AudioGuideButton } from '../components/AudioGuideButton';

interface CombinedAnalysisPageProps {
  evaluations: CombinedZoneEvaluation[];
  currentObservation: SatelliteObservation;
  selectedZoneId: string;
  photos?: AnalyzedPhotoRecord[];
  onSelectZone: (zoneId: string, goToPage?: PageId) => void;
  onNavigate: (page: PageId) => void;
  speech: SpeechController;
}

export function CombinedAnalysisPage({
  evaluations,
  currentObservation,
  selectedZoneId,
  photos = [],
  onSelectZone,
  onNavigate,
  speech,
}: CombinedAnalysisPageProps) {
  const {
    language,
    t,
    translatePlotName,
    translateCropName,
    translateStatus,
    formatLongDate,
    formatShortDate,
  } = useLanguage();
  const { formatDate, isDarkActive } = useSettings();

  const active =
    evaluations.find((e) => e.zone.id === selectedZoneId) ?? evaluations[0];
  const statusMeta = getStatusMeta(active.combinedStatus);
  const localizedPlot = translatePlotName(active.zone.id, active.zone.name);
  const localizedStatus = translateStatus(active.combinedStatus);

  const hasPhoto = Boolean(active.latestPhoto);
  const photoStatus = active.latestPhoto?.analysis.visualCondition ?? null;

  let localizedHeadline = '';
  let localizedRationale = '';
  if (hasPhoto && photoStatus) {
    if (active.satelliteStatus === 'healthy' && photoStatus === 'healthy') {
      localizedHeadline = t('hlBothHealthy');
      localizedRationale = t('ratBothHealthy');
    } else if (active.satelliteStatus === 'healthy' && photoStatus !== 'healthy') {
      localizedHeadline = t('hlHealthySatBadPhoto');
      localizedRationale = t('ratHealthySatBadPhoto');
    } else if (active.satelliteStatus !== 'healthy' && photoStatus === 'healthy') {
      localizedHeadline = t('hlLowSatGoodPhoto');
      localizedRationale = t('ratLowSatGoodPhoto');
    } else {
      localizedHeadline = t('hlBothFlagged');
      localizedRationale = t('ratBothFlagged');
    }
  } else if (active.satelliteStatus === 'healthy') {
    localizedHeadline = t('hlSatHealthyOnly');
    localizedRationale = t('ratSatHealthyOnly');
  } else if (active.satelliteStatus === 'monitor') {
    localizedHeadline = t('hlSatMonitorOnly');
    localizedRationale = t('ratSatMonitorOnly');
  } else {
    localizedHeadline = t('hlSatLowOnly');
    localizedRationale = t('ratSatLowOnly');
  }

  const localizedCaveats = [
    t('ndviCannotDiagnose'),
    t('caveatSatDemo'),
    hasPhoto ? t('caveatPhotoNonDiag') : t('caveatNoPhoto'),
  ];

  const confirmedObs =
    active.latestPhoto?.analysis.confirmedObservations ??
    active.latestPhoto?.analysis.visibleObservations ??
    [];

  // Chronological scans sorted oldest -> newest for health trend & timeline
  const chronologicalScans = useMemo(
    () =>
      [...photos].sort(
        (a, b) => new Date(a.uploadedAt).getTime() - new Date(b.uploadedAt).getTime(),
      ),
    [photos],
  );

  // Only plot model-backed numeric health scores — never invent values
  const healthTrendData = useMemo(
    () =>
      chronologicalScans
        .filter((p) => typeof p.analysis.healthScore === 'number')
        .map((p, idx) => ({
          label: `${formatShortDate(p.uploadedAt.slice(0, 10), `#${idx + 1}`)}`,
          score: p.analysis.healthScore as number,
          crop: p.analysis.identifiedCrop || p.cropType,
        })),
    [chronologicalScans, formatShortDate],
  );

  const prevScan =
    chronologicalScans.length >= 2
      ? chronologicalScans[chronologicalScans.length - 2]
      : null;
  const currScan =
    chronologicalScans.length >= 1
      ? chronologicalScans[chronologicalScans.length - 1]
      : null;
  const scoreDelta =
    prevScan &&
    currScan &&
    typeof prevScan.analysis.healthScore === 'number' &&
    typeof currScan.analysis.healthScore === 'number'
      ? currScan.analysis.healthScore - prevScan.analysis.healthScore
      : null;

  const chartGrid = isDarkActive ? '#1e3c2b' : '#e6ede7';
  const chartTick = isDarkActive ? '#9ab5a5' : '#4f6559';

  return (
    <div className="space-y-6">
      {/* Plot selector strip */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {evaluations.map((ev) => {
          const isSelected = ev.zone.id === active.zone.id;
          return (
            <button
              key={ev.zone.id}
              type="button"
              onClick={() => onSelectZone(ev.zone.id)}
              className={`px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 ${
                isSelected
                  ? 'bg-[#14532d] dark:bg-[#22c55e] text-white dark:text-[#052e16] border-[#14532d] dark:border-[#22c55e]'
                  : 'bg-white dark:bg-[#0f2419] text-[#33483c] dark:text-[#b6cfc0] border-[#dde5de] dark:border-white/10 hover:border-[#9dc2a5]'
              }`}
            >
              <span>{translatePlotName(ev.zone.id, ev.zone.name)}</span>
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{
                  backgroundColor: getStatusMeta(ev.combinedStatus).dotColor,
                }}
                aria-hidden="true"
              />
            </button>
          );
        })}
      </div>

      {/* Combined Field Inspection Status Banner */}
      <section
        className={`rounded-2xl border p-6 space-y-4 ${statusMeta.surfaceClass} ${statusMeta.borderClass} dark:bg-[#10261b] dark:border-white/15`}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[#41574b] dark:text-[#9bb5a6]">
              {t('combinedBannerPrefix')} · {hasPhoto ? t('basisBoth') : t('basisSatOnly')}
            </p>
            <h2 className="font-display text-2xl font-bold text-[#0e281b] dark:text-white">
              {localizedPlot} — {localizedStatus}
            </h2>
            <p className="text-sm font-medium text-[#1f372a] dark:text-[#dbeee1]">
              {localizedHeadline}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <AudioGuideButton
              id={`combined-read-${active.zone.id}`}
              text={`${localizedPlot}. ${localizedStatus}. ${localizedRationale} ${t('ndviCannotDiagnose')}`}
              speech={speech}
              label={t('listenResultsBtn')}
              size="sm"
            />
            <button
              type="button"
              onClick={() => onSelectZone(active.zone.id, 'recommendations')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#14532d] dark:bg-[#22c55e] text-white dark:text-[#052e16] text-xs font-semibold hover:bg-[#0e281b] dark:hover:bg-[#16a34a] transition-colors whitespace-nowrap shrink-0 min-h-[34px]"
            >
              <span>{t('navRecommendations')}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <p className="text-sm leading-relaxed text-[#294033] dark:text-[#c7ddd0] max-w-4xl">
          {localizedRationale}
        </p>

        <div className="pt-2 border-t border-black/10 dark:border-white/10 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#41574b] dark:text-[#9bb5a6]">
          <span>
            {t('cropMetaLabel')}: {translateCropName(active.zone.crop)}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {t('areaMetaLabel')}: {active.zone.areaAcres.toFixed(1)} {t('acresUnit')}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {t('obsMetaLabel')}: {formatLongDate(currentObservation.date, currentObservation.displayDate)} ({t('demoDataShort')})
          </span>
        </div>
      </section>

      {/* Separated Evidence Panels */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Left: Satellite Vegetation Indicators */}
        <article className="bg-white dark:bg-[#0f2419] border border-[#dde5de] dark:border-white/10 rounded-2xl p-6 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#f0f7f2] dark:bg-[#183827] text-[#166534] dark:text-[#86efac] shrink-0">
                  <Satellite className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="font-display text-base font-bold text-[#0e281b] dark:text-white">
                    {t('satPanelTitle')}
                  </h3>
                  <p className="text-xs text-[#5d7367] dark:text-[#96b0a1]">{t('satPanelSub')}</p>
                </div>
              </div>
              <StatusIndicator status={active.satelliteStatus} />
            </div>

            <div className="grid grid-cols-3 gap-3 py-4 border-y border-[#eaf0eb] dark:border-white/10">
              <div>
                <p className="text-xs text-[#5d7367] dark:text-[#96b0a1]">{t('avgNdviLabel')}</p>
                <p
                  className="mt-1 font-mono text-2xl font-bold tabular-nums"
                  style={{ color: getNdviColor(active.avgNdvi) }}
                >
                  {active.avgNdvi.toFixed(2)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#5d7367] dark:text-[#96b0a1]">{t('lowestCellLabel')}</p>
                <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#0e281b] dark:text-white">
                  {active.minNdvi.toFixed(2)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#5d7367] dark:text-[#96b0a1]">{t('trendChangeLabel')}</p>
                <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#0e281b] dark:text-white">
                  {active.ndviTrendDelta === null
                    ? '—'
                    : `${active.ndviTrendDelta >= 0 ? '+' : ''}${active.ndviTrendDelta.toFixed(2)}`}
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-[11px] text-[#5d7367] dark:text-[#96b0a1] font-mono tabular-nums">
                <span>{t('scaleLower')}</span>
                <span>{t('scaleModerate')}</span>
                <span>{t('scaleHigher')}</span>
              </div>
              <div className="relative h-3 rounded-full overflow-hidden bg-gradient-to-r from-[#dc2626] via-[#eab308] to-[#15803d]">
                <div
                  className="absolute top-0 bottom-0 w-1 bg-white shadow-[0_0_0_1px_rgba(14,40,27,0.8)]"
                  style={{
                    left: `${Math.min(100, Math.max(0, ((active.avgNdvi - 0.2) / 0.65) * 100))}%`,
                  }}
                  aria-hidden="true"
                />
              </div>
            </div>

            <p className="text-xs leading-relaxed text-[#4f6559] dark:text-[#9bb5a6]">
              {t('ndviCannotDiagnose')}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('satellite')}
            className="self-start text-xs font-semibold text-[#166534] dark:text-[#86efac] hover:underline"
          >
            {t('inspectSatLink')}
          </button>
        </article>

        {/* Right: Crop Photo Observations */}
        <article className="bg-white dark:bg-[#0f2419] border border-[#dde5de] dark:border-white/10 rounded-2xl p-6 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#f0f7f2] dark:bg-[#183827] text-[#166534] dark:text-[#86efac] shrink-0">
                  <Camera className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="font-display text-base font-bold text-[#0e281b] dark:text-white">
                    {t('photoPanelTitle')}
                  </h3>
                  <p className="text-xs text-[#5d7367] dark:text-[#96b0a1]">{t('photoPanelSub')}</p>
                </div>
              </div>
              {active.latestPhoto && (
                <StatusIndicator status={active.latestPhoto.analysis.visualCondition} />
              )}
            </div>

            {active.latestPhoto ? (
              <div className="space-y-4">
                <div className="flex items-start gap-4">
                  <img
                    src={active.latestPhoto.previewDataUrl}
                    alt={active.latestPhoto.fileName}
                    referrerPolicy="no-referrer"
                    className="h-24 w-28 rounded-xl object-cover border border-[#dde5de] dark:border-white/10 shrink-0"
                  />
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-semibold text-[#0e281b] dark:text-white truncate">
                      {active.latestPhoto.analysis.likelyProblem || active.latestPhoto.fileName}
                    </p>
                    <p className="text-xs text-[#41574b] dark:text-[#b6cfc0] leading-relaxed">
                      {active.latestPhoto.analysis.summary}
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5 border-t border-[#eaf0eb] dark:border-white/10 pt-3">
                  <p className="text-xs font-semibold text-[#0e281b] dark:text-white">
                    {t('keyVisibleCuesLabel')}
                  </p>
                  <ul className="space-y-1 text-xs text-[#41574b] dark:text-[#b6cfc0] list-disc list-inside">
                    {confirmedObs.slice(0, 3).map((obs, idx) => (
                      <li key={idx}>{obs}</li>
                    ))}
                  </ul>
                </div>

                <p className="text-xs text-[#78350f] dark:text-amber-200 bg-[#fffbeb] dark:bg-amber-950/30 border border-[#fde68a] dark:border-amber-800/45 rounded-xl p-3 leading-relaxed">
                  {active.latestPhoto.analysis.uncertainty}
                </p>
              </div>
            ) : (
              <div className="rounded-xl bg-[#f6f9f6] dark:bg-[#0b1b13] border border-[#e3ebe4] dark:border-white/10 p-6 space-y-3">
                <p className="text-sm font-semibold text-[#0e281b] dark:text-white">
                  {t('noPlotPhotoTitle')}
                </p>
                <p className="text-xs leading-relaxed text-[#4f6559] dark:text-[#96b0a1]">
                  {t('noPlotPhotoBody')}
                </p>
                <button
                  type="button"
                  onClick={() => onSelectZone(active.zone.id, 'photo-analysis')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#14532d] dark:bg-[#22c55e] text-white dark:text-[#052e16] text-xs font-semibold"
                >
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('uploadPhotoBtn')}</span>
                </button>
              </div>
            )}
          </div>

          {active.latestPhoto && (
            <button
              type="button"
              onClick={() => onSelectZone(active.zone.id, 'photo-analysis')}
              className="self-start text-xs font-semibold text-[#166534] dark:text-[#86efac] hover:underline"
            >
              {t('openFullPhotoLink')}
            </button>
          )}
        </article>
      </section>

      {/* Scan-Wise Health Score Trend + Previous vs Current Comparison */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-6 bg-white dark:bg-[#0f2419] border border-[#dde5de] dark:border-white/10 rounded-2xl p-6 flex flex-col gap-4">
          <div>
            <h3 className="font-display text-base font-bold text-[#0e281b] dark:text-white">
              {t('healthTrendTitle')}
            </h3>
            <p className="text-xs text-[#5d7367] dark:text-[#96b0a1] mt-0.5">
              {t('healthTrendSubtitle')}
            </p>
          </div>

          {healthTrendData.length > 0 ? (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={healthTrendData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="healthScoreGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#16a34a" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#16a34a" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartGrid} vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: chartTick, fontSize: 11 }} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fill: chartTick, fontSize: 11 }} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDarkActive ? '#0c1e15' : '#ffffff',
                      borderColor: isDarkActive ? '#264d36' : '#dde5de',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="score"
                    name={t('reportHealthScore')}
                    stroke={isDarkActive ? '#4ade80' : '#14532d'}
                    strokeWidth={2.5}
                    fill="url(#healthScoreGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex-1 rounded-xl bg-[#f6f9f6] dark:bg-[#0b1b13] border border-[#e3ebe4] dark:border-white/10 p-6 flex items-center justify-center text-center text-xs text-[#53685c] dark:text-[#96b0a1]">
              {t('healthTrendEmpty')}
            </div>
          )}
        </div>

        <div className="xl:col-span-6 bg-white dark:bg-[#0f2419] border border-[#dde5de] dark:border-white/10 rounded-2xl p-6 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-bold text-[#0e281b] dark:text-white">
              {t('scanCompareTitle')}
            </h3>
            {scoreDelta !== null && (
              <span
                className={`inline-flex items-center gap-1 font-mono text-xs font-bold tabular-nums ${
                  scoreDelta >= 0
                    ? 'text-[#15803d] dark:text-[#4ade80]'
                    : 'text-red-700 dark:text-red-400'
                }`}
              >
                {scoreDelta >= 0 ? (
                  <TrendingUp className="w-3.5 h-3.5" />
                ) : (
                  <TrendingDown className="w-3.5 h-3.5" />
                )}
                {scoreDelta >= 0 ? `+${scoreDelta}` : scoreDelta}
              </span>
            )}
          </div>

          {prevScan && currScan ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                { label: t('scanComparePrev'), rec: prevScan },
                { label: t('scanCompareCurr'), rec: currScan },
              ].map(({ label, rec }) => (
                <div
                  key={rec.id}
                  className="p-3.5 rounded-xl bg-[#f6faf7] dark:bg-[#0b1b13] border border-[#e5ede6] dark:border-white/10 space-y-2.5"
                >
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#53685c] dark:text-[#96b0a1]">
                    {label}
                  </p>
                  <img
                    src={rec.previewDataUrl}
                    alt={rec.analysis.identifiedCrop || rec.cropType}
                    className="w-full h-24 rounded-lg object-cover border border-[#dce5dd] dark:border-white/10"
                  />
                  <div className="space-y-1 text-xs">
                    <p className="font-semibold text-[#0e281b] dark:text-white truncate">
                      {rec.analysis.identifiedCrop || rec.cropType}
                    </p>
                    <p className="text-[#53685c] dark:text-[#96b0a1] line-clamp-1">
                      {rec.analysis.likelyProblem || '—'}
                    </p>
                    <div className="flex items-center justify-between pt-1 border-t border-[#e5ede6] dark:border-white/10">
                      <StatusIndicator status={rec.analysis.visualCondition} />
                      <span className="font-mono font-bold text-[#0e281b] dark:text-white tabular-nums">
                        {typeof rec.analysis.healthScore === 'number'
                          ? `${rec.analysis.healthScore}/100`
                          : '—'}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex-1 rounded-xl bg-[#f6f9f6] dark:bg-[#0b1b13] border border-[#e3ebe4] dark:border-white/10 p-6 flex items-center justify-center text-center text-xs text-[#53685c] dark:text-[#96b0a1]">
              {t('scanCompareNeedTwo')}
            </div>
          )}
        </div>
      </section>

      {/* Crop Condition Timeline */}
      <section className="bg-white dark:bg-[#0f2419] border border-[#dde5de] dark:border-white/10 rounded-2xl p-6 space-y-4">
        <h3 className="font-display text-base font-bold text-[#0e281b] dark:text-white">
          {t('conditionTimelineTitle')}
        </h3>
        {chronologicalScans.length > 0 ? (
          <div className="divide-y divide-[#eef3ef] dark:divide-white/8">
            {[...chronologicalScans].reverse().slice(0, 8).map((rec) => (
              <div
                key={rec.id}
                className="py-3 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3 text-sm"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={rec.previewDataUrl}
                    alt={rec.analysis.identifiedCrop || rec.cropType}
                    className="w-10 h-10 rounded-lg object-cover border border-[#dce5dd] dark:border-white/10 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="font-semibold text-[#0e281b] dark:text-white truncate">
                      {rec.analysis.identifiedCrop || rec.cropType} ·{' '}
                      <span className="font-normal text-[#53685c] dark:text-[#96b0a1]">
                        {rec.zoneLabel}
                      </span>
                    </p>
                    <p className="text-xs text-[#53685c] dark:text-[#96b0a1] truncate">
                      {rec.analysis.likelyProblem || rec.analysis.summary}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <span className="font-mono text-xs text-[#53685c] dark:text-[#96b0a1] tabular-nums">
                    {formatDate(rec.uploadedAt, language.bcp47, rec.uploadedAt)}
                  </span>
                  <span className="font-mono text-xs font-bold text-[#0e281b] dark:text-white tabular-nums w-12 text-right">
                    {typeof rec.analysis.healthScore === 'number'
                      ? `${rec.analysis.healthScore}/100`
                      : '—'}
                  </span>
                  <StatusIndicator status={rec.analysis.visualCondition} />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-[#53685c] dark:text-[#96b0a1]">
            {t('conditionTimelineEmpty')}
          </p>
        )}
      </section>

      {/* Caveats note */}
      <div className="rounded-2xl bg-white dark:bg-[#0f2419] border border-[#dde5de] dark:border-white/10 p-4 flex items-start gap-3 text-xs text-[#41574b] dark:text-[#b6cfc0]">
        <Info className="h-4 w-4 text-[#166534] dark:text-[#86efac] shrink-0 mt-0.5" aria-hidden="true" />
        <ul className="space-y-1">
          {localizedCaveats.map((c, i) => (
            <li key={i}>{c}</li>
          ))}
        </ul>
      </div>

      {/* All plots table */}
      <section className="bg-white dark:bg-[#0f2419] border border-[#dde5de] dark:border-white/10 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#eaf0eb] dark:border-white/10">
          <h3 className="font-display text-base font-bold text-[#0e281b] dark:text-white">
            {t('allPlotsCombinedTitle')}
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[#f7faf7] dark:bg-[#0b1b13] text-left text-xs font-medium text-[#4f6559] dark:text-[#96b0a1] border-b border-[#eaf0eb] dark:border-white/10">
                <th className="py-3 px-6">{t('colPlot')}</th>
                <th className="py-3 px-4">{t('colSatIndicator')}</th>
                <th className="py-3 px-4 text-right">{t('colAvgNdvi')}</th>
                <th className="py-3 px-4">{t('colPhotoIndicator')}</th>
                <th className="py-3 px-6">{t('colCombinedStatus')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef3ef] dark:divide-white/8">
              {evaluations.map((ev) => (
                <tr
                  key={ev.zone.id}
                  onClick={() => onSelectZone(ev.zone.id)}
                  className={`cursor-pointer transition-colors ${
                    ev.zone.id === active.zone.id
                      ? 'bg-[#f1f8f3] dark:bg-[#173525]'
                      : 'hover:bg-[#f7faf7] dark:hover:bg-white/[0.03]'
                  }`}
                >
                  <td className="py-3 px-6 font-medium text-[#0e281b] dark:text-white whitespace-nowrap">
                    {translatePlotName(ev.zone.id, ev.zone.name)}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <StatusIndicator status={ev.satelliteStatus} />
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-[#0e281b] dark:text-white">
                    {ev.avgNdvi.toFixed(2)}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap text-xs text-[#5d7367] dark:text-[#96b0a1]">
                    {ev.latestPhoto ? (
                      <StatusIndicator status={ev.latestPhoto.analysis.visualCondition} />
                    ) : (
                      t('combinedNoPhoto')
                    )}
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
    </div>
  );
}
