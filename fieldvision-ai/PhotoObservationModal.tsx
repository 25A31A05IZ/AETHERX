import {
  ArrowRight,
  Calendar,
  ClipboardCheck,
  MapPin,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AnalyzedPhotoRecord,
  CombinedZoneEvaluation,
  PageId,
} from '../types/fieldvision';
import { useLanguage } from '../contexts/LanguageContext';
import { getCropHealthStatusMeta } from '../utils/cropHealthStatus';
import type { SpeechController } from '../utils/speechPlayer';
import { AudioGuideButton } from './AudioGuideButton';
import { CropHealthStatusBar } from './CropHealthStatusBar';

interface PhotoObservationModalProps {
  photo: AnalyzedPhotoRecord | null;
  zoneEvaluation?: CombinedZoneEvaluation;
  speech: SpeechController;
  onClose: () => void;
  onNavigateToAnalysis: (zoneId: string, page: PageId) => void;
  onOpenCropHealthDetails?: (photo: AnalyzedPhotoRecord) => void;
  onDeletePhoto?: (photoId: string) => void;
}

export function PhotoObservationModal({
  photo,
  zoneEvaluation,
  speech,
  onClose,
  onNavigateToAnalysis,
  onOpenCropHealthDetails,
  onDeletePhoto,
}: PhotoObservationModalProps) {
  const { t, translatePlotName, translateCropName, language } = useLanguage();

  if (!photo) return null;

  const chdMeta = getCropHealthStatusMeta(photo.analysis);

  const formattedDate = (() => {
    try {
      return new Intl.DateTimeFormat(language.bcp47, {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(photo.uploadedAt));
    } catch {
      return photo.uploadedAt.slice(0, 10);
    }
  })();

  const locLabel = photo.location
    ? [
        photo.location.village,
        photo.location.district,
        photo.location.state,
      ]
        .filter(Boolean)
        .join(', ') ||
      `${photo.location.latitude.toFixed(5)}°, ${photo.location.longitude.toFixed(5)}°`
    : t('obsModalNoCoords');

  const speechText = [
    t('obsModalNotSatellite'),
    photo.analysis.identifiedCrop || translateCropName(photo.cropType),
    photo.analysis.likelyProblem,
    photo.analysis.summary,
    t('obsModalNdviNote'),
  ]
    .filter(Boolean)
    .join('. ');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#07150e]/65 backdrop-blur-[1px] p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t('obsModalTitle')}
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] bg-white rounded-2xl border border-[#dde5de] shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 bg-[#0e281b] text-white shrink-0">
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-[#86efac]">
              {t('obsModalNotSatellite')}
            </p>
            <h2 className="font-display text-base font-semibold truncate">
              {t('obsModalTitle')} — {translatePlotName(photo.zoneId, photo.zoneLabel)}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#d7e8dc] hover:bg-white/10 hover:text-white transition-colors shrink-0"
            aria-label={t('obsModalClose')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-start">
            <div className="sm:col-span-5 rounded-xl overflow-hidden border border-[#d6e2d8] bg-[#f4f7f4] aspect-[4/3]">
              <img
                src={photo.previewDataUrl}
                alt={photo.analysis.likelyProblem || photo.fileName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="sm:col-span-7 space-y-3">
              <div className="space-y-2.5">
                <h3 className="font-display text-lg font-semibold text-[#0e281b]">
                  {chdMeta.code === 'inconclusive'
                    ? t('chdStatusInconclusive')
                    : photo.analysis.likelyProblem || translateCropName(photo.cropType)}
                </h3>
                <CropHealthStatusBar analysis={photo.analysis} compact />
              </div>

              <div className="space-y-1.5 text-xs text-[#41574b]">
                <p className="flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-[#166534] shrink-0" aria-hidden="true" />
                  <span>
                    <strong className="text-[#0e281b]">{t('obsModalUploadedOn')}:</strong>{' '}
                    {formattedDate}
                  </span>
                </p>
                <p className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-[#166534] shrink-0" aria-hidden="true" />
                  <span>
                    <strong className="text-[#0e281b]">{t('obsModalLocation')}:</strong>{' '}
                    {locLabel}
                    {photo.location && (
                      <span className="font-mono text-[#5d7367]">
                        {' '}
                        ({photo.location.latitude.toFixed(5)}°, {photo.location.longitude.toFixed(5)}°)
                      </span>
                    )}
                  </span>
                </p>
              </div>

              <p className="text-sm leading-relaxed text-[#2c4436]">
                {photo.analysis.summary}
              </p>

              <AudioGuideButton
                id={`obs-modal-${photo.id}`}
                text={speechText}
                speech={speech}
                label={t('listenResultsBtn')}
                size="sm"
              />
            </div>
          </div>

          {/* Combined Satellite + Photo Insight */}
          {zoneEvaluation && (
            <div className="rounded-xl bg-[#f0f7f2] border border-[#cde0d1] p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#14532d]">
                  {t('obsModalCombinedHeading')}
                </p>
                <span className="font-mono text-xs font-semibold text-[#0e281b] tabular-nums">
                  {t('colAvgNdvi')}: {zoneEvaluation.avgNdvi.toFixed(2)} ({t('demoDataShort')})
                </span>
              </div>
              <p className="text-xs leading-relaxed text-[#2c4436]">
                {t('obsModalNdviNote')}
              </p>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#eaf0eb]">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  if (onOpenCropHealthDetails) {
                    onOpenCropHealthDetails(photo);
                  } else {
                    onNavigateToAnalysis(photo.zoneId, 'photo-analysis');
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0e281b] text-white text-xs font-semibold hover:bg-[#1a4b32] transition-colors"
              >
                <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('chdOpenBtn')}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigateToAnalysis(photo.zoneId, 'combined');
                }}
                className="px-4 py-2.5 rounded-xl border border-[#c8d8cb] bg-white text-[#0e281b] text-xs font-medium hover:bg-[#f1f6f2] transition-colors"
              >
                {t('openCombinedBtn')}
              </button>
            </div>

            {onDeletePhoto && (
              <button
                type="button"
                onClick={() => {
                  onDeletePhoto(photo.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-[#991b1b] hover:bg-[#fef2f2] transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('obsModalDeletePhoto')}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
