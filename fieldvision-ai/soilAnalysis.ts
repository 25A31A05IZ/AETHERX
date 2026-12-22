import type {
  SoilFertilityStatus,
  SoilTestInput,
  SoilTypeCategory,
} from '../types/fieldvision';

export interface SoilFertilityEvaluation {
  status: SoilFertilityStatus;
  hasLabMeasurements: boolean;
  measuredCount: number;
  lowFactors: ('ph' | 'n' | 'p' | 'k' | 'om')[];
  moderateFactors: ('ph' | 'n' | 'p' | 'k' | 'om')[];
}

/**
 * Evaluates soil fertility strictly from actual farmer-entered lab or sensor values.
 * Never infers fertility, pH, or NPK from a photograph alone.
 * Uses commonly referenced Indian agricultural soil-test thresholds (kg/ha for N/P/K).
 */
export function evaluateSoilFertilityFromLab(
  lab: SoilTestInput,
): SoilFertilityEvaluation {
  const lowFactors: ('ph' | 'n' | 'p' | 'k' | 'om')[] = [];
  const moderateFactors: ('ph' | 'n' | 'p' | 'k' | 'om')[] = [];
  let measuredCount = 0;

  // pH range check (most crops prefer 6.0 - 7.5)
  if (typeof lab.ph === 'number' && Number.isFinite(lab.ph)) {
    measuredCount += 1;
    if (lab.ph < 5.5 || lab.ph > 8.5) {
      lowFactors.push('ph');
    } else if (lab.ph < 6.0 || lab.ph > 7.8) {
      moderateFactors.push('ph');
    }
  }

  // Available Nitrogen (kg/ha): Low < 280, Medium 280-560, High > 560
  if (typeof lab.nitrogen === 'number' && Number.isFinite(lab.nitrogen)) {
    measuredCount += 1;
    if (lab.nitrogen < 280) {
      lowFactors.push('n');
    } else if (lab.nitrogen <= 560) {
      moderateFactors.push('n');
    }
  }

  // Available Phosphorus (kg/ha): Low < 11, Medium 11-25, High > 25
  if (typeof lab.phosphorus === 'number' && Number.isFinite(lab.phosphorus)) {
    measuredCount += 1;
    if (lab.phosphorus < 11) {
      lowFactors.push('p');
    } else if (lab.phosphorus <= 25) {
      moderateFactors.push('p');
    }
  }

  // Available Potassium (kg/ha): Low < 110, Medium 110-280, High > 280
  if (typeof lab.potassium === 'number' && Number.isFinite(lab.potassium)) {
    measuredCount += 1;
    if (lab.potassium < 110) {
      lowFactors.push('k');
    } else if (lab.potassium <= 280) {
      moderateFactors.push('k');
    }
  }

  // Organic Carbon / Matter (%): Low < 0.5, Medium 0.5-0.75, High > 0.75
  if (
    typeof lab.organicMatterPercent === 'number' &&
    Number.isFinite(lab.organicMatterPercent)
  ) {
    measuredCount += 1;
    if (lab.organicMatterPercent < 0.5) {
      lowFactors.push('om');
    } else if (lab.organicMatterPercent <= 0.75) {
      moderateFactors.push('om');
    }
  }

  if (measuredCount < 2) {
    return {
      status: 'Soil Testing Required',
      hasLabMeasurements: measuredCount > 0,
      measuredCount,
      lowFactors,
      moderateFactors,
    };
  }

  if (lowFactors.length >= 2) {
    return {
      status: 'Low Fertility',
      hasLabMeasurements: true,
      measuredCount,
      lowFactors,
      moderateFactors,
    };
  }

  if (lowFactors.length === 1 || moderateFactors.length >= 1) {
    return {
      status: 'Moderately Fertile',
      hasLabMeasurements: true,
      measuredCount,
      lowFactors,
      moderateFactors,
    };
  }

  return {
    status: 'Fertile',
    hasLabMeasurements: true,
    measuredCount,
    lowFactors,
    moderateFactors,
  };
}

export function getSoilTypeBadgeClass(soilType: SoilTypeCategory): string {
  switch (soilType) {
    case 'Loamy':
      return 'bg-[#e9f7ed] text-[#14532d] border-[#b7dfc0] dark:bg-[#133321] dark:text-[#86efac] dark:border-[#245937]';
    case 'Clay':
      return 'bg-orange-100 text-orange-900 border-orange-300 dark:bg-orange-950/55 dark:text-orange-200 dark:border-orange-700/60';
    case 'Sandy':
      return 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/55 dark:text-amber-200 dark:border-amber-700/60';
    case 'Silt':
      return 'bg-sky-100 text-sky-900 border-sky-300 dark:bg-sky-950/55 dark:text-sky-200 dark:border-sky-700/60';
    default:
      return 'bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800/70 dark:text-slate-200 dark:border-slate-600/70';
  }
}

export function getFertilityBadgeClass(status: SoilFertilityStatus): string {
  switch (status) {
    case 'Fertile':
      return 'bg-[#e9f7ed] text-[#14532d] border-[#b7dfc0] dark:bg-[#133321] dark:text-[#86efac] dark:border-[#245937]';
    case 'Moderately Fertile':
      return 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/55 dark:text-amber-200 dark:border-amber-700/60';
    case 'Low Fertility':
      return 'bg-red-100 text-red-900 border-red-300 dark:bg-red-950/55 dark:text-red-200 dark:border-red-700/60';
    default:
      return 'bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800/70 dark:text-slate-200 dark:border-slate-600/70';
  }
}
