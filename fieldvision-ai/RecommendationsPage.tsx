import {
  Camera,
  CheckSquare,
  Droplets,
  Info,
  Layers,
  Leaf,
  Square,
} from 'lucide-react';
import type { CombinedZoneEvaluation, PageId } from '../types/fieldvision';
import { getStatusMeta } from '../utils/combinedAnalysis';
import { useLanguage } from '../contexts/LanguageContext';
import type { SpeechController } from '../utils/speechPlayer';
import { StatusIndicator } from '../components/StatusText';
import { AudioGuideButton } from '../components/AudioGuideButton';

interface RecommendationsPageProps {
  evaluations: CombinedZoneEvaluation[];
  selectedZoneId: string;
  onSelectZone: (zoneId: string, goToPage?: PageId) => void;
  checkedTaskIds: string[];
  onToggleTask: (taskId: string) => void;
  speech: SpeechController;
}

const CATEGORY_META = {
  water: { labelKey: 'recCatWater' as const, icon: Droplets },
  soil: { labelKey: 'recCatSoil' as const, icon: Layers },
  symptoms: { labelKey: 'recCatLeaves' as const, icon: Leaf },
} as const;

export function RecommendationsPage({
  evaluations,
  selectedZoneId,
  onSelectZone,
  checkedTaskIds,
  onToggleTask,
  speech,
}: RecommendationsPageProps) {
  const { t, translatePlotName, translateStatus } = useLanguage();
  const activeEval =
    evaluations.find((e) => e.zone.id === selectedZoneId) ?? evaluations[0];
  const statusMeta = getStatusMeta(activeEval.combinedStatus);
  const localizedPlot = translatePlotName(activeEval.zone.id, activeEval.zone.name);

  const isInspect = activeEval.combinedStatus === 'needs_inspection';
  const summaryText =
    activeEval.combinedStatus === 'healthy'
      ? t('recSummaryHealthy')
      : activeEval.combinedStatus === 'monitor'
        ? t('recSummaryMonitor')
        : t('recSummaryInspect');

  const sourceNote = activeEval.latestPhoto
    ? t('recSourceWithPhoto')
    : t('recSourceNoPhoto');

  const checks = [
    ...(isInspect
      ? [
          {
            id: `${activeEval.zone.id}-water-1`,
            category: 'water' as const,
            title: t('chkWaterInspect1Title'),
            detail: t('chkWaterInspect1Detail'),
          },
          {
            id: `${activeEval.zone.id}-water-2`,
            category: 'water' as const,
            title: t('chkWaterInspect2Title'),
            detail: t('chkWaterInspect2Detail'),
          },
        ]
      : [
          {
            id: `${activeEval.zone.id}-water-1`,
            category: 'water' as const,
            title: t('chkWaterNorm1Title'),
            detail: t('chkWaterNorm1Detail'),
          },
          {
            id: `${activeEval.zone.id}-water-2`,
            category: 'water' as const,
            title: t('chkWaterNorm2Title'),
            detail: t('chkWaterNorm2Detail'),
          },
        ]),
    {
      id: `${activeEval.zone.id}-soil-1`,
      category: 'soil' as const,
      title: t('chkSoil1Title'),
      detail: t('chkSoil1Detail'),
    },
    {
      id: `${activeEval.zone.id}-soil-2`,
      category: 'soil' as const,
      title: t('chkSoil2Title'),
      detail: t('chkSoil2Detail'),
    },
    {
      id: `${activeEval.zone.id}-soil-3`,
      category: 'soil' as const,
      title: t('chkSoil3Title'),
      detail: t('chkSoil3Detail'),
    },
    {
      id: `${activeEval.zone.id}-sym-1`,
      category: 'symptoms' as const,
      title: t('chkLeaf1Title'),
      detail: t('chkLeaf1Detail'),
    },
    {
      id: `${activeEval.zone.id}-sym-2`,
      category: 'symptoms' as const,
      title: t('chkLeaf2Title'),
      detail: t('chkLeaf2Detail'),
    },
    {
      id: `${activeEval.zone.id}-sym-3`,
      category: 'symptoms' as const,
      title: t('chkLeaf3Title'),
      detail: t('chkLeaf3Detail'),
    },
  ];

  const completedCount = checks.filter((c) => checkedTaskIds.includes(c.id)).length;

  return (
    <div className="space-y-6">
      {/* Informational Disclaimer + Audio Guide */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-[#fffbeb] border border-[#fde68a] px-4 py-3.5 text-sm text-[#78350f]">
        <div className="flex items-start gap-3">
          <Info className="h-4 w-4 shrink-0 mt-0.5 text-[#b45309]" aria-hidden="true" />
          <p className="leading-relaxed">
            <strong className="font-semibold">{t('recDisclaimerTitle')}</strong>{' '}
            {t('recDisclaimerBody')}
          </p>
        </div>
        <AudioGuideButton
          id="guide-recommendations"
          text={`${t('guideRecommendations')} ${localizedPlot}. ${summaryText}`}
          speech={speech}
          size="sm"
        />
      </div>

      {/* Plot Selector */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-[#dde5de] rounded-xl p-4 sm:p-5">
        <label className="flex flex-wrap items-center gap-3 text-xs font-medium text-[#41574b]">
          <span>{t('recSelectPlot')}</span>
          <select
            value={activeEval.zone.id}
            onChange={(e) => onSelectZone(e.target.value)}
            className="rounded-lg border border-[#c8d8cb] bg-white px-3 py-2 text-sm text-[#0e281b] focus:outline-none focus:ring-2 focus:ring-[#166534]"
          >
            {evaluations.map((ev) => (
              <option key={ev.zone.id} value={ev.zone.id}>
                {translatePlotName(ev.zone.id, ev.zone.name)} ({translateStatus(ev.combinedStatus)})
              </option>
            ))}
          </select>
        </label>

        <div className="flex items-center gap-4 text-xs text-[#4f6559] font-mono tabular-nums">
          <span>
            {completedCount} / {checks.length} {t('recCompletedLabel')}
          </span>
        </div>
      </div>

      {/* Plain-language Summary */}
      <section className={`rounded-xl border p-6 space-y-3 ${statusMeta.surfaceClass} ${statusMeta.borderClass}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl font-semibold text-[#0e281b]">
            {localizedPlot}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <StatusIndicator status={activeEval.combinedStatus} size="md" />
            <AudioGuideButton
              id={`rec-read-${activeEval.zone.id}`}
              text={`${localizedPlot}. ${summaryText}`}
              speech={speech}
              label={t('listenResultsBtn')}
              size="sm"
            />
          </div>
        </div>
        <p className="text-[15px] leading-relaxed text-[#1f372a] max-w-4xl">
          {summaryText}
        </p>
        <p className="text-xs text-[#4f6559]">{sourceNote}</p>
        {!activeEval.latestPhoto && (
          <div className="pt-1">
            <button
              type="button"
              onClick={() => onSelectZone(activeEval.zone.id, 'photo-analysis')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14532d] hover:underline"
            >
              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('uploadPhotoBtn')}</span>
            </button>
          </div>
        )}
      </section>

      {/* Water / Soil / Symptoms Checklists */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
        {(['water', 'soil', 'symptoms'] as const).map((cat) => {
          const meta = CATEGORY_META[cat];
          const Icon = meta.icon;
          const items = checks.filter((c) => c.category === cat);
          return (
            <div
              key={cat}
              className="bg-white border border-[#dde5de] rounded-xl p-5 flex flex-col gap-4"
            >
              <div className="flex items-center gap-2.5 pb-3 border-b border-[#eaf0eb]">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#f0f7f2] text-[#166534] shrink-0">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <h3 className="font-display text-sm font-semibold text-[#0e281b]">
                  {t(meta.labelKey)}
                </h3>
              </div>

              <div className="space-y-3 flex-1">
                {items.map((item) => {
                  const isDone = checkedTaskIds.includes(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onToggleTask(item.id)}
                      className={`w-full text-left flex items-start gap-2.5 p-2.5 -mx-1 rounded-lg transition-colors ${
                        isDone ? 'bg-[#f4f8f5]' : 'hover:bg-[#f7faf7]'
                      }`}
                    >
                      {isDone ? (
                        <CheckSquare
                          className="h-4 w-4 text-[#15803d] shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                      ) : (
                        <Square
                          className="h-4 w-4 text-[#8aa395] shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                      )}
                      <div className="min-w-0">
                        <p
                          className={`text-sm font-medium leading-snug ${
                            isDone ? 'text-[#5d7367] line-through' : 'text-[#0e281b]'
                          }`}
                        >
                          {item.title}
                        </p>
                        <p className="text-xs text-[#4f6559] mt-1 leading-relaxed">
                          {item.detail}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </section>

      {/* Future Extensibility Note */}
      <section className="bg-white border border-[#dde5de] rounded-xl p-6 space-y-2">
        <h3 className="font-display text-sm font-semibold text-[#0e281b]">
          {t('futureArchTitle')}
        </h3>
        <p className="text-xs sm:text-sm leading-relaxed text-[#4f6559] max-w-4xl">
          {t('futureArchBody')}
        </p>
      </section>
    </div>
  );
}
