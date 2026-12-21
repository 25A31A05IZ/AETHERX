import { AlertTriangle, CheckCircle2, Eye } from 'lucide-react';
import type { FieldStatus } from '../types/fieldvision';
import { getStatusMeta } from '../utils/combinedAnalysis';
import { useLanguage } from '../contexts/LanguageContext';

interface StatusIndicatorProps {
  status: FieldStatus;
  size?: 'sm' | 'md';
}

export function StatusIndicator({ status, size = 'sm' }: StatusIndicatorProps) {
  const { t } = useLanguage();
  const meta = getStatusMeta(status);
  const iconSize = size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4';
  const textSize = size === 'sm' ? 'text-xs' : 'text-sm';
  const label =
    status === 'healthy'
      ? t('statusHealthy')
      : status === 'monitor'
        ? t('statusMonitor')
        : t('statusNeedsInspection');

  const colorClass =
    status === 'healthy'
      ? 'text-[#15803d] dark:text-[#4ade80]'
      : status === 'monitor'
        ? 'text-amber-700 dark:text-amber-400'
        : 'text-red-700 dark:text-red-400';

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-semibold whitespace-nowrap shrink-0 ${textSize} ${colorClass} ${meta ? '' : ''}`}
    >
      {status === 'healthy' && <CheckCircle2 className={iconSize} aria-hidden="true" />}
      {status === 'monitor' && <Eye className={iconSize} aria-hidden="true" />}
      {status === 'needs_inspection' && (
        <AlertTriangle className={iconSize} aria-hidden="true" />
      )}
      <span>{label}</span>
    </span>
  );
}
