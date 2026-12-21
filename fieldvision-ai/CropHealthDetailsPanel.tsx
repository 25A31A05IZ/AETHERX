import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  FileDown,
  HelpCircle,
  Loader2,
  MapPin,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sprout,
  X,
} from 'lucide-react';
import type {
  AnalyzedPhotoRecord,
  ConfidenceLevel,
  PhotoAnalysisResult,
  SeverityLevel,
} from '../types/fieldvision';
import { useLanguage } from '../contexts/LanguageContext';
import { useSettings } from '../contexts/SettingsContext';
import { getCropHealthStatusMeta } from '../utils/cropHealthStatus';
import { downloadAnalysisPdf } from '../utils/pdfReport';
import type { SpeechController } from '../utils/speechPlayer';
import { AudioGuideButton } from './AudioGuideButton';
import { CropHealthStatusBar } from './CropHealthStatusBar';

interface CropHealthDetailsPanelProps {
  record: AnalyzedPhotoRecord | null;
  speech: SpeechController;
  onClose: () => void;
  onRecordTranslated?: (
    photoId: string,
    analysis: PhotoAnalysisResult,
    languageCode: string,
  ) => void;
}

export function CropHealthDetailsPanel({
  record,
  speech,
  onClose,
  onRecordTranslated,
}: CropHealthDetailsPanelProps) {
  const {
    language,
    t,
    translateCropName,
    translatePlotName,
    translateAnalysisRecord,
  } = useLanguage();
  const { formatDateTime } = useSettings();

  const [translating, setTranslating] = useState(false);
  const [translateError, setTranslateError] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfNotice, setPdfNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [localTranslated, setLocalTranslated] = useState<{
    id: string;
    lang: string;
    analysis: PhotoAnalysisResult;
  } | null>(null);

  const needsTranslation = Boolean(
    record &&
      record.analysisLanguageCode &&
      record.analysisLanguageCode !== language.code &&
      !(localTranslated?.id === record.id && localTranslated?.lang === language.code),
  );

  const runTranslation = async (target: AnalyzedPhotoRecord) => {
    setTranslating(true);
    setTranslateError(false);
    try {
      const translated = await translateAnalysisRecord(target);
      setLocalTranslated({ id: target.id, lang: language.code, analysis: translated });
      onRecordTranslated?.(target.id, translated, language.code);
    } catch {
      setTranslateError(true);
    } finally {
      setTranslating(false);
    }
  };

  useEffect(() => {
    if (!record) return;
    setPdfNotice(null);
    if (
      record.analysisLanguageCode &&
      record.analysisLanguageCode !== language.code &&
      !(localTranslated?.id === record.id && localTranslated?.lang === language.code)
    ) {
      void runTranslation(record);
    } else {
      setTranslateError(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [record?.id, record?.analysisLanguageCode, language.code]);

  if (!record) return null;

  const activeAnalysis =
    localTranslated?.id === record.id && localTranslated?.lang === language.code
      ? localTranslated.analysis
      : record.analysis;

  const statusMeta = getCropHealthStatusMeta(activeAnalysis);

  const confLabel = (lvl?: ConfidenceLevel) => {
    if (lvl === 'high') return t('confHigh');
    if (lvl === 'medium') return t('confMedium');
    return t('confLow');
  };

  const sevLabel = (lvl?: SeverityLevel) => {
    if (lvl === 'high') return t('reportSeverityHigh');
    if (lvl === 'medium') return t('reportSeverityMedium');
    if (lvl === 'low') return t('reportSeverityLow');
    return t('reportSeverityNone');
  };

  const confirmedSymptoms =
    activeAnalysis.confirmedObservations?.length > 0
      ? activeAnalysis.confirmedObservations
      : activeAnalysis.visibleObservations || [];

  const alternatives: string[] = [
    ...(activeAnalysis.possiblePredictions || activeAnalysis.possibleSymptoms || []).map((p) =>
      p.likelihoodNote ? `${p.label} — ${p.likelihoodNote}` : p.label,
    ),
    ...(activeAnalysis.possibleCauses || []),
  ];

  const nextSteps: string[] =
    activeAnalysis.treatmentGuidance?.immediateSteps &&
    activeAnalysis.treatmentGuidance.immediateSteps.length > 0
      ? [
          ...activeAnalysis.treatmentGuidance.immediateSteps,
          ...(activeAnalysis.preventiveMeasures || []),
        ]
      : [
          ...(activeAnalysis.suggestedInspectionSteps || []),
          ...(activeAnalysis.preventiveMeasures || []),
        ];

  const hasValidatedConfidence =
    typeof activeAnalysis.confidencePercent === 'number' &&
    Number.isFinite(activeAnalysis.confidencePercent);

  const locationLabel = record.location
    ? [
        record.location.village,
        record.location.mandal,
        record.location.district,
        record.location.state,
      ]
        .filter(Boolean)
        .join(', ') ||
      `${record.location.latitude.toFixed(5)}°, ${record.location.longitude.toFixed(5)}°`
    : t('chdLocationNotRecorded');

  const formattedUploadDate = formatDateTime(
    record.uploadedAt,
    language.bcp47,
    record.uploadedAt,
  );

  const speechText = [
    t('chdTitle'),
    t(statusMeta.labelKey),
    activeAnalysis.identifiedCrop || translateCropName(record.cropType),
    activeAnalysis.likelyProblem,
    activeAnalysis.summary,
    statusMeta.expertVerificationRequired ? t('chdExpertYes') : t('chdExpertNo'),
    ...nextSteps.slice(0, 3),
  ]
    .filter(Boolean)
    .join('. ');

  const handleDownloadPdf = async () => {
    setPdfBusy(true);
    setPdfNotice(null);
    try {
      const displayRecord: AnalyzedPhotoRecord = {
        ...record,
        analysis: activeAnalysis,
        analysisLanguageCode: language.code,
      };
      const confText = hasValidatedConfidence
        ? `${activeAnalysis.confidencePercent}% (${confLabel(activeAnalysis.confidenceLevel)})`
        : `${t('chdConfidenceNotProvided')} (${confLabel(activeAnalysis.confidenceLevel)})`;
      await downloadAnalysisPdf(displayRecord, {
        formattedDate: formattedUploadDate,
        statusText: t(statusMeta.labelKey),
        severityText: sevLabel(activeAnalysis.severity),
        confidenceText: confText,
        labels: {
          brand: t('brandName'),
          reportTitle: t('chdTitle'),
          dateLabel: t('chdUploadDateLabel'),
          plotLabel: t('chdLocationLabel'),
          cropLabel: t('chdSectionCrop'),
          detectedIssueLabel: t('chdSectionPossibleCondition'),
          statusLabel: t('colStatus'),
          severityLabel: t('reportSeverityLabel'),
          confidenceLabel: t('chdSectionConfidence'),
          healthScoreLabel: t('reportHealthScore'),
          notScored: t('reportNotScored'),
          summaryLabel: t('summaryLabel'),
          confirmedSymptomsLabel: t('chdSectionSymptoms'),
          possibleCausesLabel: t('chdSectionAlternatives'),
          preventiveMeasuresLabel: t('reportPreventiveMeasures'),
          recommendationsLabel: t('chdSectionNextSteps'),
          uncertaintyLabel: t('uncertaintyLabel'),
          disclaimerLabel: t('chdNotConfirmedNote'),
          footerNote: t('reportFooterNote'),
        },
      });
      setPdfNotice({ type: 'ok', text: t('reportPdfSuccess') });
    } catch {
      setPdfNotice({ type: 'err', text: t('reportPdfError') });
    } finally {
      setPdfBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#07150e]/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={t('chdTitle')}
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] rounded-2xl bg-white dark:bg-[#0f2419] border border-[#dce5dd] dark:border-white/15 shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Header */}
        <div className="shrink-0 px-5 sm:px-6 py-4 bg-[#0e281b] text-white flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-display text-lg sm:text-xl font-bold truncate">
                {t('chdTitle')}
              </h2>
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${statusMeta.badgeClass}`}
              >
                {t(statusMeta.labelKey)}
              </span>
            </div>
            <p className="text-xs text-[#c7ddd0] mt-0.5 truncate">
              {t('chdSubtitle')}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!needsTranslation && !translateError && (
              <>
                <AudioGuideButton
                  id={`chd-read-${record.id}`}
                  text={speechText}
                  speech={speech}
                  label={t('listenResultsBtn')}
                  size="sm"
                  variant="outline"
                />
                <button
                  type="button"
                  disabled={pdfBusy}
                  onClick={() => void handleDownloadPdf()}
                  className="h-9 px-3 rounded-lg bg-[#86efac] hover:bg-[#4ade80] text-[#052e16] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
                >
                  {pdfBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileDown className="w-3.5 h-3.5" />
                  )}
                  <span>{pdfBusy ? t('reportPdfGenerating') : t('reportDownloadPdf')}</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              className="h-9 w-9 rounded-lg text-[#d7e8dc] hover:bg-white/10 hover:text-white flex items-center justify-center"
              aria-label={t('chdCloseBtn')}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {pdfNotice && (
            <div
              className={`rounded-xl px-4 py-2.5 text-xs border ${
                pdfNotice.type === 'ok'
                  ? 'bg-[#ecf8ef] dark:bg-[#122e1d] border-[#b7dfc0] dark:border-[#245937] text-[#14532d] dark:text-[#86efac]'
                  : 'bg-red-50 dark:bg-red-950/35 border-red-200 dark:border-red-800/50 text-red-800 dark:text-red-300'
              }`}
            >
              {pdfNotice.text}
            </div>
          )}

          {/* Strict language guard: never display mixed-language AI paragraphs */}
          {translating ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-center">
              <Loader2 className="w-7 h-7 animate-spin text-[#15803d] dark:text-[#4ade80]" />
              <p className="text-sm font-medium text-[#1e3528] dark:text-[#dbeee1]">
                {t('langAutoTranslatingReport')}
              </p>
            </div>
          ) : needsTranslation || translateError ? (
            <div className="p-6 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/50 space-y-3 text-center">
              <AlertTriangle className="w-7 h-7 text-amber-700 dark:text-amber-400 mx-auto" />
              <p className="text-sm font-medium text-amber-900 dark:text-amber-200 max-w-lg mx-auto">
                {t('langReportTranslateFailed')}
              </p>
              <button
                type="button"
                onClick={() => void runTranslation(record)}
                className="h-9 px-4 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t('langRetryReportTranslateBtn')}</span>
              </button>
            </div>
          ) : (
            <>
              {/* Dynamic Status Bar */}
              <CropHealthStatusBar analysis={activeAnalysis} compact />

              {/* 1. Uploaded Crop Image + 2. Crop Name + 4. Possible Disease or Crop Condition */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                <div className="md:col-span-5 space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#53685c] dark:text-[#96b0a1]">
                    {t('chdSectionImage')}
                  </p>
                  <div className="aspect-[4/3] rounded-2xl overflow-hidden border border-[#dce5dd] dark:border-white/10 bg-[#f1f6f2] dark:bg-[#0a1a12]">
                    <img
                      src={record.previewDataUrl}
                      alt={activeAnalysis.identifiedCrop || translateCropName(record.cropType)}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>

                <div className="md:col-span-7 space-y-4">
                  {/* 2. Crop Name */}
                  <div className="p-4 rounded-xl bg-[#f6faf7] dark:bg-[#0b1b13] border border-[#e3ede5] dark:border-white/10">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#53685c] dark:text-[#96b0a1] inline-flex items-center gap-1.5">
                      <Sprout className="w-3.5 h-3.5 text-[#15803d] dark:text-[#4ade80]" />
                      {t('chdSectionCrop')}
                    </p>
                    <p className="mt-1 font-display text-xl font-bold text-[#0e281b] dark:text-white">
                      {activeAnalysis.identifiedCrop || translateCropName(record.cropType)}
                    </p>
                    <p className="text-xs text-[#53685c] dark:text-[#96b0a1] mt-0.5">
                      {translatePlotName(record.zoneId, record.zoneLabel)}
                    </p>
                  </div>

                  {/* 4. Possible Disease or Crop Condition */}
                  <div className="p-4 rounded-xl bg-[#f6faf7] dark:bg-[#0b1b13] border border-[#e3ede5] dark:border-white/10 space-y-1.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#53685c] dark:text-[#96b0a1]">
                      {t('chdSectionPossibleCondition')}
                    </p>
                    <p className="font-display text-base font-bold text-[#0e281b] dark:text-white">
                      {statusMeta.code === 'inconclusive'
                        ? t('chdStatusInconclusive')
                        : activeAnalysis.likelyProblem || t('chdStatusInconclusive')}
                    </p>
                    <p className="text-[11px] text-amber-800 dark:text-amber-300 font-medium">
                      {statusMeta.code === 'inconclusive'
                        ? t('chdInconclusiveNote')
                        : t('chdNotConfirmedNote')}
                    </p>
                  </div>

                  {/* 6. Model Confidence Score & Upload Date / Field Location */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3.5 rounded-xl bg-[#f6faf7] dark:bg-[#0b1b13] border border-[#e3ede5] dark:border-white/10">
                      <p className="text-[11px] font-semibold text-[#53685c] dark:text-[#96b0a1]">
                        {t('chdSectionConfidence')}
                      </p>
                      {hasValidatedConfidence ? (
                        <div className="mt-1 space-y-1">
                          <p className="font-mono text-lg font-bold text-[#0e281b] dark:text-white tabular-nums">
                            {activeAnalysis.confidencePercent}%
                          </p>
                          <p className="text-[11px] text-[#53685c] dark:text-[#96b0a1]">
                            {confLabel(activeAnalysis.confidenceLevel)}
                          </p>
                        </div>
                      ) : (
                        <p className="mt-1 text-xs font-medium text-[#53685c] dark:text-[#96b0a1]">
                          {t('chdConfidenceNotProvided')}
                        </p>
                      )}
                    </div>

                    <div className="p-3.5 rounded-xl bg-[#f6faf7] dark:bg-[#0b1b13] border border-[#e3ede5] dark:border-white/10 space-y-1.5">
                      <p className="flex items-start gap-1.5 text-[#1e3528] dark:text-[#dbeee1]">
                        <Calendar className="w-3.5 h-3.5 text-[#15803d] dark:text-[#4ade80] shrink-0 mt-0.5" />
                        <span className="tabular-nums">
                          <strong className="font-semibold">{t('chdUploadDateLabel')}:</strong>{' '}
                          {formattedUploadDate}
                        </span>
                      </p>
                      <p className="flex items-start gap-1.5 text-[#1e3528] dark:text-[#dbeee1]">
                        <MapPin className="w-3.5 h-3.5 text-[#15803d] dark:text-[#4ade80] shrink-0 mt-0.5" />
                        <span>
                          <strong className="font-semibold">{t('chdLocationLabel')}:</strong>{' '}
                          {locationLabel}
                        </span>
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* 5. Dedicated Analysis Explanation Section */}
              <section className="p-4 rounded-xl bg-[#f6faf7] dark:bg-[#0b1b13] border border-[#e3ede5] dark:border-white/10 space-y-2">
                <h3 className="font-display text-sm font-bold text-[#0e281b] dark:text-white">
                  {t('chdSectionAnalysisExplanation')}
                </h3>
                <p className="text-sm text-[#1e3528] dark:text-[#dbeee1] leading-relaxed">
                  {activeAnalysis.summary || t(statusMeta.explanationKey)}
                </p>
                {activeAnalysis.uncertainty && (
                  <p className="text-xs text-[#4f6559] dark:text-[#a8c2b3] leading-relaxed pt-1 border-t border-[#e3ede5] dark:border-white/10">
                    {activeAnalysis.uncertainty}
                  </p>
                )}
              </section>

              {activeAnalysis.isPhotoClear === false && (
                <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/50 flex items-start gap-2.5 text-sm text-amber-900 dark:text-amber-200">
                  <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                  <p>{activeAnalysis.clarityMessage || t('chdClearPhotoPrompt')}</p>
                </div>
              )}

              {/* 8. Expert Verification Required */}
              <div
                className={`p-4 rounded-xl border flex items-start gap-3 ${
                  statusMeta.expertVerificationRequired
                    ? 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800/45 text-red-900 dark:text-red-200'
                    : 'bg-[#eff9f2] dark:bg-[#122e1d] border-[#bfe2c8] dark:border-[#245937] text-[#14532d] dark:text-[#bbf7d0]'
                }`}
              >
                {statusMeta.expertVerificationRequired ? (
                  <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
                ) : (
                  <ShieldCheck className="w-5 h-5 shrink-0 mt-0.5" />
                )}
                <div className="space-y-0.5">
                  <p className="text-xs font-bold uppercase tracking-wider opacity-85">
                    {t('chdSectionExpertCheck')}
                  </p>
                  <p className="text-sm font-bold">
                    {statusMeta.expertVerificationRequired
                      ? t('chdExpertYes')
                      : t('chdExpertNo')}
                  </p>
                  <p className="text-xs opacity-90 leading-relaxed">
                    {t(statusMeta.expertReasonKey)}
                  </p>
                </div>
              </div>

              {/* 3. Observed Visual Symptoms & 6. Alternative Explanations */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <section className="p-4 rounded-xl bg-[#f6faf7] dark:bg-[#0b1b13] border border-[#e3ede5] dark:border-white/10 space-y-2.5">
                  <h3 className="font-display text-sm font-bold text-[#0e281b] dark:text-white inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-[#15803d] dark:text-[#4ade80]" />
                    {t('chdSectionSymptoms')}
                  </h3>
                  {confirmedSymptoms.length > 0 ? (
                    <ul className="space-y-1.5 text-sm text-[#1e3528] dark:text-[#dbeee1]">
                      {confirmedSymptoms.map((obs, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#15803d] dark:bg-[#4ade80] shrink-0 mt-2" />
                          <span>{obs}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-[#53685c] dark:text-[#96b0a1]">
                      {t('chdNoSymptoms')}
                    </p>
                  )}
                </section>

                <section className="p-4 rounded-xl bg-[#f6faf7] dark:bg-[#0b1b13] border border-[#e3ede5] dark:border-white/10 space-y-2.5">
                  <h3 className="font-display text-sm font-bold text-[#0e281b] dark:text-white inline-flex items-center gap-1.5">
                    <HelpCircle className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                    {t('chdSectionAlternatives')}
                  </h3>
                  {alternatives.length > 0 ? (
                    <ul className="space-y-1.5 text-sm text-[#1e3528] dark:text-[#dbeee1]">
                      {alternatives.map((alt, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-600 dark:bg-amber-400 shrink-0 mt-2" />
                          <span>{alt}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-[#53685c] dark:text-[#96b0a1]">
                      {t('chdNoAlternatives')}
                    </p>
                  )}
                </section>
              </div>

              {/* 7. Recommended Next Steps */}
              <section className="p-4 rounded-xl bg-[#f6faf7] dark:bg-[#0b1b13] border border-[#e3ede5] dark:border-white/10 space-y-2.5">
                <h3 className="font-display text-sm font-bold text-[#0e281b] dark:text-white inline-flex items-center gap-1.5">
                  <ClipboardCheck className="w-4 h-4 text-[#15803d] dark:text-[#4ade80]" />
                  {t('chdSectionNextSteps')}
                </h3>
                <ol className="space-y-2 text-sm text-[#1e3528] dark:text-[#dbeee1] list-decimal list-inside">
                  {nextSteps.map((step, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {step}
                    </li>
                  ))}
                </ol>
              </section>

              <p className="text-xs text-[#53685c] dark:text-[#96b0a1] pt-2 border-t border-[#e5ede6] dark:border-white/10 leading-relaxed">
                {activeAnalysis.uncertainty} {activeAnalysis.disclaimer}
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
