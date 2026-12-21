import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  HelpCircle,
  ShieldAlert,
} from 'lucide-react';
import type { PhotoAnalysisResult } from '../types/fieldvision';
import { useLanguage } from '../contexts/LanguageContext';
import {
  getCropHealthStatusMeta,
  type CropHealthBadgeCode,
} from '../utils/cropHealthStatus';

interface CropHealthStatusBarProps {
  analysis: PhotoAnalysisResult;
  onOpenDetails?: () => void;
  compact?: boolean;
}

function StatusIcon({
  code,
  className,
}: {
  code: CropHealthBadgeCode;
  className: string;
}) {
  switch (code) {
    case 'healthy':
      return <CheckCircle2 className={className} aria-hidden="true" />;
    case 'needs_attention':
      return <AlertTriangle className={className} aria-hidden="true" />;
    case 'possible_disease':
      return <AlertOctagon className={className} aria-hidden="true" />;
    case 'expert_verification':
      return <ShieldAlert className={className} aria-hidden="true" />;
    case 'inconclusive':
      return <HelpCircle className={className} aria-hidden="true" />;
  }
}

/**
 * Dynamic, farmer-friendly Crop Health Status Bar displayed directly below
 * the crop disease prediction. Never shows invented diagnoses.
 */
export function CropHealthStatusBar({
  analysis,
  onOpenDetails,
  compact = false,
}: CropHealthStatusBarProps) {
  const { t } = useLanguage();
  const meta = getCropHealthStatusMeta(analysis);

  return (
    <div
      role="status"
      aria-live="polite"
      className={`rounded-xl border transition-colors ${meta.barClass} ${
        compact ? 'p-3' : 'p-3.5 sm:p-4'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`rounded-lg flex items-center justify-center shrink-0 ${meta.iconBgClass} ${
              compact ? 'h-8 w-8' : 'h-10 w-10'
            }`}
          >
            <StatusIcon
              code={meta.code}
              className={compact ? 'h-4 w-4' : 'h-5 w-5'}
            />
          </div>
          <div className="min-w-0 space-y-0.5">
            <p
              className={`font-display font-bold leading-snug ${
                compact ? 'text-sm' : 'text-sm sm:text-base'
              }`}
            >
              {t(meta.labelKey)}
            </p>
            <p className="text-xs leading-relaxed opacity-90">
              {t(meta.explanationKey)}
            </p>
          </div>
        </div>

        {onOpenDetails && (
          <button
            type="button"
            onClick={onOpenDetails}
            className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-4 py-2 rounded-lg bg-[#14532d] hover:bg-[#0e281b] dark:bg-[#22c55e] dark:hover:bg-[#16a34a] text-white dark:text-[#052e16] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 self-start sm:self-center shadow-sm"
          >
            <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('chdOpenBtn')}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
