import React, { useMemo, useState } from 'react';
import {
  Camera,
  ClipboardCheck,
  FileDown,
  Loader2,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AnalyzedPhotoRecord,
  ConfidenceLevel,
  FieldStatus,
  PageId,
  PhotoAnalysisResult,
  SatelliteHistoryRecord,
  SoilAnalysisRecord,
  WaterManagementRecord,
} from '../types/fieldvision';
import { useLanguage } from '../contexts/LanguageContext';
import { useSettings } from '../contexts/SettingsContext';
import { downloadAnalysisPdf } from '../utils/pdfReport';
import { getCropHealthStatusMeta } from '../utils/cropHealthStatus';
import { getFertilityBadgeClass, getSoilTypeBadgeClass } from '../utils/soilAnalysis';
import { getWaterStatusBadgeClass } from '../utils/waterManagement';
import type { SpeechController } from '../utils/speechPlayer';
import { CropHealthDetailsPanel } from '../components/CropHealthDetailsPanel';

interface HistoryPageProps {
  photos: AnalyzedPhotoRecord[];
  soilRecords?: SoilAnalysisRecord[];
  waterRecords?: WaterManagementRecord[];
  satelliteHistory?: SatelliteHistoryRecord[];
  speech: SpeechController;
  onDeletePhoto: (id: string) => void;
  onDeleteSoil?: (id: string) => void;
  onDeleteWater?: (id: string) => void;
  onNavigate: (page: PageId) => void;
  onUpdatePhotoAnalysis?: (
    photoId: string,
    analysis: PhotoAnalysisResult,
    languageCode: string,
  ) => void;
}

type DateFilterPreset = 'all' | 'today' | '7d' | '30d' | 'custom';
type StatusFilter = 'all' | FieldStatus;
type HistoryTab = 'crop' | 'soil' | 'water' | 'satellite';

export const HistoryPage: React.FC<HistoryPageProps> = ({
  photos,
  soilRecords = [],
  waterRecords = [],
  satelliteHistory = [],
  speech,
  onDeletePhoto,
  onDeleteSoil,
  onDeleteWater,
  onNavigate,
  onUpdatePhotoAnalysis,
}) => {
  const { language, t } = useLanguage();
  const { formatDate, formatDateTime } = useSettings();
  const [activeTab, setActiveTab] = useState<HistoryTab>('crop');

  const [query, setQuery] = useState('');
  const [datePreset, setDatePreset] = useState<DateFilterPreset>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [selectedRecord, setSelectedRecord] = useState<AnalyzedPhotoRecord | null>(null);
  const [pdfBusyId, setPdfBusyId] = useState<string | null>(null);
  const [pdfMessage, setPdfMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const statusLabel = (s: FieldStatus) => {
    if (s === 'healthy') return t('statusHealthy');
    if (s === 'needs_inspection') return t('statusNeedsInspection');
    return t('statusMonitor');
  };

  const severityLabel = (sev: string) => {
    if (sev === 'high') return t('reportSeverityHigh');
    if (sev === 'medium') return t('reportSeverityMedium');
    if (sev === 'low') return t('reportSeverityLow');
    return t('reportSeverityNone');
  };

  const confidenceLabel = (lvl?: ConfidenceLevel) => {
    if (lvl === 'high') return t('confHigh');
    if (lvl === 'medium') return t('confMedium');
    return t('confLow');
  };

  const filteredPhotos = useMemo(() => {
    const q = query.trim().toLowerCase();
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

    return photos.filter((record) => {
      if (statusFilter !== 'all' && record.analysis.visualCondition !== statusFilter) {
        return false;
      }

      if (q) {
        const hay = [
          record.cropType,
          record.zoneLabel,
          record.analysis.identifiedCrop,
          record.analysis.likelyProblem,
          record.analysis.summary,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      const ts = new Date(record.uploadedAt).getTime();
      if (Number.isFinite(ts)) {
        if (datePreset === 'today' && ts < startOfToday) return false;
        if (datePreset === '7d' && ts < now.getTime() - 7 * 86400_000) return false;
        if (datePreset === '30d' && ts < now.getTime() - 30 * 86400_000) return false;
        if (datePreset === 'custom') {
          if (dateFrom) {
            const fromMs = new Date(`${dateFrom}T00:00:00`).getTime();
            if (Number.isFinite(fromMs) && ts < fromMs) return false;
          }
          if (dateTo) {
            const toMs = new Date(`${dateTo}T23:59:59`).getTime();
            if (Number.isFinite(toMs) && ts > toMs) return false;
          }
        }
      }

      return true;
    });
  }, [photos, query, statusFilter, datePreset, dateFrom, dateTo]);

  const handleDownloadPdf = async (record: AnalyzedPhotoRecord) => {
    setPdfBusyId(record.id);
    setPdfMessage(null);
    try {
      const confPct = record.analysis.confidencePercent;
      const confText =
        typeof confPct === 'number'
          ? `${confPct}% (${confidenceLabel(record.analysis.confidenceLevel)})`
          : confidenceLabel(record.analysis.confidenceLevel);

      await downloadAnalysisPdf(record, {
        formattedDate: formatDateTime(record.uploadedAt, language.bcp47, record.uploadedAt),
        statusText: t(getCropHealthStatusMeta(record.analysis).labelKey),
        severityText: severityLabel(record.analysis.severity),
        confidenceText: confText,
        labels: {
          brand: t('brandName'),
          reportTitle: t('pagePhotoTitle'),
          dateLabel: t('histColDate'),
          plotLabel: t('histColPlot'),
          cropLabel: t('histColCropIssue'),
          detectedIssueLabel: t('reportAiPredictionTag'),
          statusLabel: t('histColStatus'),
          severityLabel: t('reportSeverityLabel'),
          confidenceLabel: t('reportConfidencePct'),
          healthScoreLabel: t('reportHealthScore'),
          notScored: t('reportNotScored'),
          summaryLabel: t('summaryLabel'),
          confirmedSymptomsLabel: t('confirmedObsLabel'),
          possibleCausesLabel: t('reportPossibleCauses'),
          preventiveMeasuresLabel: t('reportPreventiveMeasures'),
          recommendationsLabel: t('reportVerifiedRecTag'),
          uncertaintyLabel: t('uncertaintyLabel'),
          disclaimerLabel: t('uncertaintyLabel'),
          footerNote: t('reportFooterNote'),
        },
      });
      setPdfMessage({ type: 'ok', text: t('reportPdfSuccess') });
    } catch {
      setPdfMessage({ type: 'err', text: t('reportPdfError') });
    } finally {
      setPdfBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0e281b] dark:text-white">
            {t('histTitle')}
          </h1>
          <p className="mt-1 text-sm text-[#496354] dark:text-[#a8c2b3]">{t('histSubtitle')}</p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('photo-analysis')}
          className="h-10 px-4 rounded-xl bg-[#14532d] hover:bg-[#166534] dark:bg-[#22c55e] dark:hover:bg-[#16a34a] text-white dark:text-[#052e16] text-sm font-semibold transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Camera className="w-4 h-4" />
          <span>{t('landingCtaAnalyze')}</span>
        </button>
      </div>

      {pdfMessage && (
        <div
          className={`px-4 py-3 rounded-xl text-sm flex items-center justify-between gap-3 border ${
            pdfMessage.type === 'ok'
              ? 'bg-[#ecf8ef] dark:bg-[#122e1d] border-[#b7dfc0] dark:border-[#245937] text-[#14532d] dark:text-[#86efac]'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800/50 text-red-800 dark:text-red-300'
          }`}
        >
          <span>{pdfMessage.text}</span>
          <button
            type="button"
            onClick={() => setPdfMessage(null)}
            className="opacity-70 hover:opacity-100"
            aria-label={t('uiDismiss')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Category Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#dce5dd] dark:border-white/10 pb-3">
        {(
          [
            { id: 'crop', label: t('histTabCrop'), count: photos.length },
            { id: 'soil', label: t('histTabSoil'), count: soilRecords.length },
            { id: 'water', label: t('histTabWater'), count: waterRecords.length },
            { id: 'satellite', label: t('histTabSatellite'), count: satelliteHistory.length },
          ] as { id: HistoryTab; label: string; count: number }[]
        ).map((tabItem) => (
          <button
            key={tabItem.id}
            type="button"
            onClick={() => setActiveTab(tabItem.id)}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
              activeTab === tabItem.id
                ? 'bg-[#14532d] text-white dark:bg-[#22c55e] dark:text-[#052e16]'
                : 'bg-[#f0f5f1] dark:bg-white/5 text-[#3c5646] dark:text-[#b6cfc0] hover:bg-[#e3ece5]'
            }`}
          >
            <span>{tabItem.label}</span>
            <span className="font-mono text-[11px] opacity-80 tabular-nums">{tabItem.count}</span>
          </button>
        ))}
      </div>

      {activeTab === 'soil' && (
        <div className="rounded-2xl bg-white dark:bg-[#0f2419] border border-[#dce5dd] dark:border-white/10 p-5 space-y-3">
          {soilRecords.length === 0 ? (
            <p className="text-sm text-[#53685c] dark:text-[#96b0a1] py-6 text-center">
              {t('soilHistoryEmpty')}
            </p>
          ) : (
            soilRecords.map((rec) => (
              <div
                key={rec.id}
                className="flex items-start justify-between gap-3 rounded-xl border border-[#e3ece5] dark:border-white/10 p-3.5"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[#0e281b] dark:text-white">
                      {rec.cropType}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${getFertilityBadgeClass(rec.fertilityStatus)}`}
                    >
                      {rec.fertilityStatus}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${getSoilTypeBadgeClass(rec.soilType)}`}
                    >
                      {rec.soilType}
                    </span>
                  </div>
                  <p className="text-xs text-[#53685c] dark:text-[#96b0a1] mt-1 tabular-nums">
                    {formatDate(rec.createdAt, language.bcp47, rec.createdAt)}
                    {rec.locationLabel ? ` · ${rec.locationLabel}` : ''}
                    {rec.ph !== null ? ` · pH ${rec.ph}` : ''}
                  </p>
                </div>
                {onDeleteSoil && (
                  <button
                    type="button"
                    onClick={() => onDeleteSoil(rec.id)}
                    className="p-1.5 rounded-lg text-[#53685c] hover:text-red-600"
                    aria-label={t('soilDeleteBtn')}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'water' && (
        <div className="rounded-2xl bg-white dark:bg-[#0f2419] border border-[#dce5dd] dark:border-white/10 p-5 space-y-3">
          {waterRecords.length === 0 ? (
            <p className="text-sm text-[#53685c] dark:text-[#96b0a1] py-6 text-center">
              {t('waterHistoryEmpty')}
            </p>
          ) : (
            waterRecords.map((rec) => (
              <div
                key={rec.id}
                className="flex items-start justify-between gap-3 rounded-xl border border-[#e3ece5] dark:border-white/10 p-3.5"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[#0e281b] dark:text-white">
                      {rec.cropType} · {rec.fieldAreaAcres} {t('acresUnit')}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${getWaterStatusBadgeClass(rec.supplyStatus)}`}
                    >
                      {rec.supplyStatus}
                    </span>
                  </div>
                  <p className="text-xs text-[#53685c] dark:text-[#96b0a1] mt-1 tabular-nums">
                    {formatDate(rec.createdAt, language.bcp47, rec.createdAt)} ·{' '}
                    {rec.waterSuppliedMm !== null ? `${rec.waterSuppliedMm} mm` : t('waterNotRecorded')} /{' '}
                    {rec.estimatedRequiredMm ?? '—'} mm
                  </p>
                </div>
                {onDeleteWater && (
                  <button
                    type="button"
                    onClick={() => onDeleteWater(rec.id)}
                    className="p-1.5 rounded-lg text-[#53685c] hover:text-red-600"
                    aria-label={t('waterDeleteBtn')}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'satellite' && (
        <div className="rounded-2xl bg-white dark:bg-[#0f2419] border border-[#dce5dd] dark:border-white/10 p-5 space-y-3">
          {satelliteHistory.length === 0 ? (
            <p className="text-sm text-[#53685c] dark:text-[#96b0a1] py-6 text-center">
              {t('histSatEmpty')}
            </p>
          ) : (
            satelliteHistory.map((sat) => (
              <div
                key={sat.id}
                className="rounded-xl border border-[#e3ece5] dark:border-white/10 p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#0e281b] dark:text-white">
                    {sat.platform} · {sat.acquisitionDate || formatDate(sat.createdAt, language.bcp47, sat.createdAt)}
                  </span>
                  <span className="font-mono text-xs font-semibold text-[#14532d] dark:text-[#86efac] tabular-nums">
                    NDVI {sat.avgNdvi !== null ? sat.avgNdvi.toFixed(3) : '—'}
                  </span>
                </div>
                <p className="text-xs text-[#53685c] dark:text-[#96b0a1] mt-1 tabular-nums">
                  {sat.latitude.toFixed(4)}°, {sat.longitude.toFixed(4)}° ·{' '}
                  {sat.cloudCoverPercent !== null ? `${sat.cloudCoverPercent.toFixed(1)}%` : '—'}
                </p>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'crop' && (
        <>
      {/* Search & Filters Card */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0f2419] border border-[#dce5dd] dark:border-white/10 space-y-4">
        <div className="flex flex-col lg:flex-row gap-3 lg:items-center lg:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#5f7868] dark:text-[#88a495] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('histSearchPlaceholder')}
              className="w-full h-10 pl-10 pr-4 rounded-xl border border-[#dce5dd] dark:border-white/15 bg-[#f7faf7] dark:bg-[#0a1a12] text-sm text-[#0e281b] dark:text-white placeholder:text-[#738a7c] focus:outline-none focus:ring-2 focus:ring-[#15803d]/40"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', 'healthy', 'monitor', 'needs_inspection'] as StatusFilter[]).map((st) => {
              const active = statusFilter === st;
              const label = st === 'all' ? t('histFilterAll') : statusLabel(st);
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`h-8 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#14532d] text-white dark:bg-[#22c55e] dark:text-[#052e16]'
                      : 'bg-[#f0f5f1] dark:bg-white/5 text-[#3c5646] dark:text-[#b6cfc0] hover:bg-[#e3ece5] dark:hover:bg-white/10'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#ebf1ec] dark:border-white/10">
          {(['all', 'today', '7d', '30d', 'custom'] as DateFilterPreset[]).map((preset) => {
            const active = datePreset === preset;
            const labelMap: Record<DateFilterPreset, string> = {
              all: t('histFilterAll'),
              today: t('histFilterToday'),
              '7d': t('histFilter7d'),
              '30d': t('histFilter30d'),
              custom: t('histFilterCustom'),
            };
            return (
              <button
                key={preset}
                type="button"
                onClick={() => setDatePreset(preset)}
                className={`h-7 px-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#dff0e3] dark:bg-[#1a432b] text-[#14532d] dark:text-[#86efac]'
                    : 'text-[#53685c] dark:text-[#96b0a1] hover:bg-[#f0f5f1] dark:hover:bg-white/5'
                }`}
              >
                {labelMap[preset]}
              </button>
            );
          })}

          {datePreset === 'custom' && (
            <div className="flex flex-wrap items-center gap-2 ml-0 sm:ml-2">
              <label className="flex items-center gap-1.5 text-xs text-[#53685c] dark:text-[#96b0a1]">
                <span>{t('histDateFrom')}</span>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="h-7 px-2 rounded-md border border-[#dce5dd] dark:border-white/15 bg-white dark:bg-[#0a1a12] text-xs text-[#0e281b] dark:text-white"
                />
              </label>
              <label className="flex items-center gap-1.5 text-xs text-[#53685c] dark:text-[#96b0a1]">
                <span>{t('histDateTo')}</span>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="h-7 px-2 rounded-md border border-[#dce5dd] dark:border-white/15 bg-white dark:bg-[#0a1a12] text-xs text-[#0e281b] dark:text-white"
                />
              </label>
            </div>
          )}

          <span className="ml-auto text-xs text-[#53685c] dark:text-[#96b0a1] tabular-nums">
            {filteredPhotos.length} {t('histScanCountLabel')}
          </span>
        </div>
      </div>

      {/* Results Table / Cards */}
      {filteredPhotos.length === 0 ? (
        <div className="p-12 rounded-2xl bg-white dark:bg-[#0f2419] border border-[#dce5dd] dark:border-white/10 text-center">
          <Camera className="w-10 h-10 text-[#6e8a79] mx-auto mb-3" />
          <h2 className="font-display text-lg font-bold text-[#0e281b] dark:text-white">
            {t('histEmptyTitle')}
          </h2>
          <p className="mt-1.5 text-sm text-[#53685c] dark:text-[#96b0a1] max-w-md mx-auto">
            {t('histEmptyDesc')}
          </p>
        </div>
      ) : (
        <div className="rounded-2xl bg-white dark:bg-[#0f2419] border border-[#dce5dd] dark:border-white/10 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#e5ede6] dark:border-white/10 bg-[#f6faf7] dark:bg-[#0b1b13] text-[11px] font-semibold uppercase tracking-wider text-[#53685c] dark:text-[#96b0a1]">
                  <th className="py-3 px-4">{t('histColPhoto')}</th>
                  <th className="py-3 px-4">{t('histColCropIssue')}</th>
                  <th className="py-3 px-4 hidden md:table-cell">{t('histColPlot')}</th>
                  <th className="py-3 px-4 hidden sm:table-cell">{t('histColDate')}</th>
                  <th className="py-3 px-4">{t('histColStatus')}</th>
                  <th className="py-3 px-4 hidden lg:table-cell text-right">
                    {t('histColScore')}
                  </th>
                  <th className="py-3 px-4 text-right">{t('histColActions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf2ee] dark:divide-white/8 text-sm">
                {filteredPhotos.map((record) => {
                  const status = record.analysis.visualCondition;
                  const score = record.analysis.healthScore;
                  const isConfirming = confirmDeleteId === record.id;
                  return (
                    <tr
                      key={record.id}
                      className="hover:bg-[#f7fbf8] dark:hover:bg-white/[0.03] transition-colors"
                    >
                      <td className="py-3 px-4 w-16">
                        <img
                          src={record.previewDataUrl}
                          alt={record.analysis.identifiedCrop || record.cropType}
                          className="w-12 h-12 rounded-lg object-cover border border-[#dce5dd] dark:border-white/10 bg-[#e8f1ea] dark:bg-[#132e20]"
                        />
                      </td>
                      <td className="py-3 px-4 min-w-[180px]">
                        <p className="font-semibold text-[#0e281b] dark:text-white leading-snug">
                          {record.analysis.identifiedCrop || record.cropType}
                        </p>
                        <p className="text-xs text-[#53685c] dark:text-[#96b0a1] mt-0.5 line-clamp-1">
                          {record.analysis.likelyProblem || '—'}
                        </p>
                      </td>
                      <td className="py-3 px-4 hidden md:table-cell text-[#3c5646] dark:text-[#b6cfc0]">
                        {record.zoneLabel}
                      </td>
                      <td className="py-3 px-4 hidden sm:table-cell text-[#53685c] dark:text-[#96b0a1] tabular-nums whitespace-nowrap">
                        {formatDate(record.uploadedAt, language.bcp47, record.uploadedAt)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {(() => {
                          const meta = getCropHealthStatusMeta(record.analysis);
                          return (
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${meta.badgeClass}`}
                            >
                              {t(meta.labelKey)}
                            </span>
                          );
                        })()}
                      </td>
                      <td className="py-3 px-4 hidden lg:table-cell text-right font-mono tabular-nums text-[#0e281b] dark:text-white">
                        {typeof score === 'number' ? `${score}/100` : '—'}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          {isConfirming ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  onDeletePhoto(record.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="h-8 px-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold whitespace-nowrap shrink-0"
                              >
                                {t('histConfirmYes')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="h-8 px-2.5 rounded-lg border border-[#dce5dd] dark:border-white/15 text-xs font-medium text-[#3c5646] dark:text-[#b6cfc0] whitespace-nowrap shrink-0"
                              >
                                {t('histCancel')}
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => setSelectedRecord(record)}
                                className="h-8 px-2.5 rounded-lg border border-[#dce5dd] dark:border-white/15 hover:bg-[#edf5ee] dark:hover:bg-white/10 text-xs font-semibold text-[#14532d] dark:text-[#86efac] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                                title={t('chdOpenBtn')}
                              >
                                <ClipboardCheck className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">{t('chdOpenBtn')}</span>
                              </button>
                              <button
                                type="button"
                                disabled={pdfBusyId === record.id}
                                onClick={() => handleDownloadPdf(record)}
                                className="h-8 px-2.5 rounded-lg bg-[#edf5ee] dark:bg-[#173525] hover:bg-[#dff0e3] dark:hover:bg-[#1e4630] text-xs font-semibold text-[#14532d] dark:text-[#86efac] inline-flex items-center gap-1 whitespace-nowrap shrink-0 disabled:opacity-60"
                                title={t('reportDownloadPdf')}
                              >
                                {pdfBusyId === record.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <FileDown className="w-3.5 h-3.5" />
                                )}
                                <span className="hidden xl:inline">{t('histActionPdf')}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(record.id)}
                                className="h-8 w-8 rounded-lg border border-transparent hover:border-red-200 dark:hover:border-red-800/50 hover:bg-red-50 dark:hover:bg-red-950/30 text-[#53685c] hover:text-red-700 dark:text-[#96b0a1] dark:hover:text-red-400 inline-flex items-center justify-center shrink-0"
                                aria-label={t('histActionDelete')}
                                title={t('histActionDelete')}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Dedicated Crop Health Details Panel */}
      <CropHealthDetailsPanel
        record={selectedRecord}
        speech={speech}
        onClose={() => setSelectedRecord(null)}
        onRecordTranslated={(photoId, analysis, languageCode) => {
          onUpdatePhotoAnalysis?.(photoId, analysis, languageCode);
        }}
      />
        </>
      )}
    </div>
  );
};
