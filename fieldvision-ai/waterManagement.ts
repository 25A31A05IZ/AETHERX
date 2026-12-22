import type {
  CropGrowthStage,
  CropType,
  IrrigationMethod,
  SoilTypeCategory,
  WaterSupplyStatus,
} from '../types/fieldvision';
import { getCropKc } from '../data/crops';

// 1 mm of water over 1 acre (4,046.86 m²) = 4,046.86 litres
export const LITRES_PER_MM_PER_ACRE = 4046.86;

const SOIL_WATER_FACTOR: Record<SoilTypeCategory, number> = {
  Sandy: 1.15, // Faster drainage requires more frequent/higher gross water
  Loamy: 1.0,
  Silt: 0.98,
  Clay: 0.92, // Retains water longer
  Unknown: 1.0,
};

const IRRIGATION_EFFICIENCY: Record<IrrigationMethod, number> = {
  drip: 0.9,
  sprinkler: 0.75,
  furrow: 0.6,
  flood: 0.5,
  rainfed: 1.0,
  other: 0.7,
};

export interface WaterCalculationInput {
  cropType: CropType;
  fieldAreaAcres: number;
  soilType: SoilTypeCategory;
  growthStage: CropGrowthStage;
  irrigationMethod: IrrigationMethod;
  lastIrrigationDate?: string;
  waterSuppliedValue?: number | null;
  waterSuppliedUnit: 'litres' | 'mm';
  soilMoisturePercent?: number | null;
  rainfallMm?: number | null;
  maxTempC?: number | null;
  humidityPercent?: number | null;
}

export interface WaterCalculationResult {
  waterSuppliedMm: number | null;
  waterSuppliedLitres: number | null;
  estimatedRequiredMm: number | null;
  estimatedRequiredLitres: number | null;
  differenceMm: number | null;
  differenceLitres: number | null;
  supplyStatus: WaterSupplyStatus;
  requirementSource: 'estimated_weather' | 'estimated_baseline' | 'insufficient_data';
  daysSinceLastIrrigation: number | null;
  missingFields: string[];
}

export function parseNumericInput(raw: string | number | null | undefined, min: number, max: number): number | null {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw < min || raw > max) return null;
    return raw;
  }
  if (typeof raw !== 'string') return null;
  const cleaned = raw.replace(/,/g, '').trim();
  if (!cleaned) return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return n;
}

/**
 * Computes transparent 7-day crop water requirement estimate and compares against
 * actual farmer-supplied irrigation data without inventing water quantities or
 * falsely failing when optional inputs are left blank.
 */
export function calculateWaterBalance(
  input: WaterCalculationInput,
): WaterCalculationResult {
  const validArea =
    Number.isFinite(input.fieldAreaAcres) && input.fieldAreaAcres > 0
      ? input.fieldAreaAcres
      : 0;

  if (validArea <= 0) {
    return {
      waterSuppliedMm: null,
      waterSuppliedLitres: null,
      estimatedRequiredMm: null,
      estimatedRequiredLitres: null,
      differenceMm: null,
      differenceLitres: null,
      supplyStatus: 'Insufficient Data',
      requirementSource: 'insufficient_data',
      daysSinceLastIrrigation: null,
      missingFields: ['fieldAreaAcres'],
    };
  }

  // Convert actual farmer-entered water supplied into both mm and litres
  const rawSupplied =
    typeof input.waterSuppliedValue === 'number' &&
    Number.isFinite(input.waterSuppliedValue) &&
    input.waterSuppliedValue >= 0
      ? input.waterSuppliedValue
      : null;

  const missingFields: string[] = [];
  if (rawSupplied === null && input.irrigationMethod !== 'rainfed') {
    missingFields.push('waterSupplied');
  }
  if (!input.lastIrrigationDate && input.irrigationMethod !== 'rainfed') {
    missingFields.push('lastIrrigationDate');
  }
  if (typeof input.rainfallMm !== 'number' || !Number.isFinite(input.rainfallMm)) {
    missingFields.push('rainfallMm');
  }
  if (
    typeof input.soilMoisturePercent !== 'number' ||
    !Number.isFinite(input.soilMoisturePercent)
  ) {
    missingFields.push('soilMoisturePercent');
  }

  let waterSuppliedMm: number | null = null;
  let waterSuppliedLitres: number | null = null;

  if (rawSupplied !== null) {
    if (input.waterSuppliedUnit === 'mm') {
      waterSuppliedMm = round1(rawSupplied);
      waterSuppliedLitres = Math.round(rawSupplied * LITRES_PER_MM_PER_ACRE * validArea);
    } else {
      waterSuppliedLitres = Math.round(rawSupplied);
      waterSuppliedMm = round1(rawSupplied / (LITRES_PER_MM_PER_ACRE * validArea));
    }
  }

  // Reference evapotranspiration (ETo mm/day) from real weather when available
  const hasWeather =
    typeof input.maxTempC === 'number' && Number.isFinite(input.maxTempC);
  const dailyEtoMm = hasWeather
    ? Math.max(
        2.5,
        Math.min(
          8.5,
          0.16 * (input.maxTempC as number) +
            (typeof input.humidityPercent === 'number' && input.humidityPercent < 45
              ? 1.1
              : typeof input.humidityPercent === 'number' && input.humidityPercent > 75
                ? -0.6
                : 0.2),
        ),
      )
    : 4.5; // Transparent baseline when live weather unavailable

  const kc = getCropKc(input.cropType, input.growthStage);
  const soilFactor = SOIL_WATER_FACTOR[input.soilType] ?? 1.0;
  const eff = IRRIGATION_EFFICIENCY[input.irrigationMethod] ?? 0.7;

  const weeklyCropNeedMm = dailyEtoMm * 7 * kc * soilFactor;
  const effectiveRainMm =
    typeof input.rainfallMm === 'number' && Number.isFinite(input.rainfallMm) && input.rainfallMm > 0
      ? input.rainfallMm * 0.8
      : 0;
  const netNeededMm = Math.max(0, weeklyCropNeedMm - effectiveRainMm);
  const grossRequiredMm =
    input.irrigationMethod === 'rainfed'
      ? round1(netNeededMm)
      : round1(netNeededMm / eff);

  const estimatedRequiredLitres = Math.round(
    grossRequiredMm * LITRES_PER_MM_PER_ACRE * validArea,
  );

  let daysSinceLastIrrigation: number | null = null;
  if (input.lastIrrigationDate) {
    const dt = new Date(`${input.lastIrrigationDate}T00:00:00`);
    if (!Number.isNaN(dt.getTime())) {
      daysSinceLastIrrigation = Math.max(
        0,
        Math.floor((Date.now() - dt.getTime()) / 86_400_000),
      );
    }
  }

  const differenceMm =
    waterSuppliedMm !== null
      ? round1(waterSuppliedMm - grossRequiredMm)
      : null;
  const differenceLitres =
    waterSuppliedLitres !== null
      ? waterSuppliedLitres - estimatedRequiredLitres
      : null;

  // Honest Water Supply Status:
  // Never falsely mark valid crop+area inputs as "Insufficient Data" simply because
  // optional water volume, rainfall, or soil moisture fields were left blank.
  let supplyStatus: WaterSupplyStatus;
  const lowMoisture =
    typeof input.soilMoisturePercent === 'number' && input.soilMoisturePercent < 25;
  const longGap = daysSinceLastIrrigation !== null && daysSinceLastIrrigation >= 10;

  if (input.irrigationMethod === 'rainfed' && (rawSupplied === null || rawSupplied === 0)) {
    if (effectiveRainMm >= 0.75 * weeklyCropNeedMm && !lowMoisture) {
      supplyStatus = 'Water Supplied';
    } else {
      supplyStatus = 'Monitoring Required';
    }
  } else if (rawSupplied === null) {
    if (lowMoisture || longGap || Boolean(input.lastIrrigationDate)) {
      supplyStatus = 'Monitoring Required';
    } else {
      supplyStatus = 'No Irrigation Recorded';
    }
  } else if (rawSupplied === 0) {
    supplyStatus = lowMoisture || longGap ? 'Monitoring Required' : 'No Irrigation Recorded';
  } else if (
    (differenceMm !== null && differenceMm < -0.25 * grossRequiredMm) ||
    lowMoisture ||
    longGap
  ) {
    supplyStatus = 'Monitoring Required';
  } else {
    supplyStatus = 'Water Supplied';
  }

  return {
    waterSuppliedMm,
    waterSuppliedLitres,
    estimatedRequiredMm: grossRequiredMm,
    estimatedRequiredLitres,
    differenceMm,
    differenceLitres,
    supplyStatus,
    requirementSource: hasWeather ? 'estimated_weather' : 'estimated_baseline',
    daysSinceLastIrrigation,
    missingFields,
  };
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

export function getWaterStatusBadgeClass(status: WaterSupplyStatus): string {
  switch (status) {
    case 'Water Supplied':
      return 'bg-[#e9f7ed] text-[#14532d] border-[#b7dfc0] dark:bg-[#133321] dark:text-[#86efac] dark:border-[#245937]';
    case 'Monitoring Required':
      return 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/55 dark:text-amber-200 dark:border-amber-700/60';
    case 'No Irrigation Recorded':
      return 'bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800/70 dark:text-slate-200 dark:border-slate-600/70';
    default:
      return 'bg-orange-100 text-orange-900 border-orange-300 dark:bg-orange-950/55 dark:text-orange-200 dark:border-orange-700/60';
  }
}
