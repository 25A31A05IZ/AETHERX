import type { PhotoAnalysisResult } from '../types/fieldvision';
import type { TranslationKey } from '../data/translations';

export type CropHealthBadgeCode =
  | 'healthy'
  | 'needs_attention'
  | 'possible_disease'
  | 'expert_verification'
  | 'inconclusive';

export interface CropHealthStatusMeta {
  code: CropHealthBadgeCode;
  labelKey: TranslationKey;
  explanationKey: TranslationKey;
  badgeClass: string;
  barClass: string;
  iconBgClass: string;
  textClass: string;
  expertVerificationRequired: boolean;
  expertReasonKey: TranslationKey;
}

/**
 * Computes the 5-category dynamic Crop Health Status Bar strictly from real AI
 * analysis results without inventing confidence scores or confirmed diseases.
 * Uncertain, unclear, or low-confidence results always map to "Analysis Inconclusive".
 */
export function getCropHealthStatusMeta(
  analysis: PhotoAnalysisResult,
): CropHealthStatusMeta {
  const isUnclear =
    analysis.isPhotoClear === false || analysis.problemType === 'unclear';
  const lowPct =
    typeof analysis.confidencePercent === 'number' &&
    analysis.confidencePercent < 50;
  const isInconclusive =
    isUnclear || analysis.confidenceLevel === 'low' || lowPct;

  if (isInconclusive) {
    return {
      code: 'inconclusive',
      labelKey: 'chdStatusInconclusive',
      explanationKey: 'chdExplainInconclusive',
      badgeClass:
        'bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800/70 dark:text-slate-200 dark:border-slate-600/70',
      barClass:
        'bg-slate-50 border-slate-300 text-slate-900 dark:bg-slate-900/60 dark:border-slate-600/60 dark:text-slate-100',
      iconBgClass:
        'bg-slate-200/80 text-slate-700 dark:bg-slate-700/70 dark:text-slate-200',
      textClass: 'text-slate-700 dark:text-slate-300',
      expertVerificationRequired: true,
      expertReasonKey: 'chdExpertReasonLowConf',
    };
  }

  const hasIssue =
    analysis.problemType !== 'none' || analysis.severity !== 'none';
  const isExpertNeeded =
    hasIssue &&
    (Boolean(analysis.treatmentGuidance?.expertReferralNeeded) ||
      analysis.severity === 'high');

  if (isExpertNeeded) {
    return {
      code: 'expert_verification',
      labelKey: 'chdStatusExpertRequired',
      explanationKey: 'chdExplainExpertRequired',
      badgeClass:
        'bg-red-100 text-red-900 border-red-300 dark:bg-red-950/60 dark:text-red-200 dark:border-red-700/60',
      barClass:
        'bg-red-50 border-red-300 text-red-950 dark:bg-red-950/40 dark:border-red-700/60 dark:text-red-100',
      iconBgClass:
        'bg-red-100 text-red-700 dark:bg-red-900/60 dark:text-red-300',
      textClass: 'text-red-800 dark:text-red-300',
      expertVerificationRequired: true,
      expertReasonKey: 'chdExpertReasonHigh',
    };
  }

  if (
    analysis.problemType === 'disease' ||
    analysis.problemType === 'pest'
  ) {
    return {
      code: 'possible_disease',
      labelKey: 'chdStatusPossibleDisease',
      explanationKey: 'chdExplainPossibleDisease',
      badgeClass:
        'bg-orange-100 text-orange-900 border-orange-300 dark:bg-orange-950/60 dark:text-orange-200 dark:border-orange-700/60',
      barClass:
        'bg-orange-50 border-orange-300 text-orange-950 dark:bg-orange-950/40 dark:border-orange-700/60 dark:text-orange-100',
      iconBgClass:
        'bg-orange-100 text-orange-700 dark:bg-orange-900/60 dark:text-orange-300',
      textClass: 'text-orange-800 dark:text-orange-300',
      expertVerificationRequired: analysis.severity === 'medium',
      expertReasonKey: 'chdExpertReasonHigh',
    };
  }

  if (
    analysis.visualCondition === 'needs_inspection' ||
    analysis.visualCondition === 'monitor' ||
    analysis.problemType === 'nutrient_deficiency' ||
    analysis.problemType === 'environmental_stress' ||
    analysis.severity === 'low' ||
    analysis.severity === 'medium'
  ) {
    return {
      code: 'needs_attention',
      labelKey: 'chdStatusNeedsAttention',
      explanationKey: 'chdExplainNeedsAttention',
      badgeClass:
        'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-700/60',
      barClass:
        'bg-amber-50 border-amber-300 text-amber-950 dark:bg-amber-950/35 dark:border-amber-700/60 dark:text-amber-100',
      iconBgClass:
        'bg-amber-100 text-amber-700 dark:bg-amber-900/55 dark:text-amber-300',
      textClass: 'text-amber-800 dark:text-amber-300',
      expertVerificationRequired: analysis.severity === 'medium',
      expertReasonKey: 'chdExpertReasonHigh',
    };
  }

  return {
    code: 'healthy',
    labelKey: 'chdStatusHealthy',
    explanationKey: 'chdExplainHealthy',
    badgeClass:
      'bg-[#e9f7ed] text-[#14532d] border-[#b7dfc0] dark:bg-[#133321] dark:text-[#86efac] dark:border-[#245937]',
    barClass:
      'bg-[#f0faf3] border-[#a7dfb6] text-[#0e281b] dark:bg-[#102b1c] dark:border-[#245937] dark:text-[#e6f7eb]',
    iconBgClass:
      'bg-[#dcf5e3] text-[#15803d] dark:bg-[#18442a] dark:text-[#4ade80]',
    textClass: 'text-[#15803d] dark:text-[#4ade80]',
    expertVerificationRequired: false,
    expertReasonKey: 'chdExpertReasonRoutine',
  };
}
