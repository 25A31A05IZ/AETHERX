import type {
  ChecklistItem,
  CombinedZoneEvaluation,
  ZoneRecommendation,
} from '../types/fieldvision';

/**
 * Advisory generator interface designed so a future IBM watsonx.ai + Granite
 * backend service can replace these deterministic demo templates cleanly.
 */
export interface FarmerAdvisoryProvider {
  readonly mode: 'rule-based-demo' | 'watsonx-granite';
  readonly label: string;
  buildRecommendation(evaluation: CombinedZoneEvaluation): ZoneRecommendation;
}

function buildChecklist(evaluation: CombinedZoneEvaluation): ChecklistItem[] {
  const isInspect = evaluation.combinedStatus === 'needs_inspection';
  const isMonitor = evaluation.combinedStatus === 'monitor';
  const zoneId = evaluation.zone.id;

  const waterChecks: ChecklistItem[] = isInspect
    ? [
        {
          id: `${zoneId}-water-1`,
          category: 'water',
          title: 'Check irrigation reach and uneven dry patches',
          detail: `Confirm that ${evaluation.zone.irrigationType.toLowerCase()} water reaches the far edges of ${evaluation.zone.name}, especially cells with lower NDVI.`,
          priority: 'high',
        },
        {
          id: `${zoneId}-water-2`,
          category: 'water',
          title: 'Inspect bunds, emitters, or furrows for leaks or pooling',
          detail: 'Walk the supply channel for blockages, broken pipes, or standing water that can stress roots.',
          priority: 'high',
        },
      ]
    : [
        {
          id: `${zoneId}-water-1`,
          category: 'water',
          title: 'Verify regular watering schedule',
          detail: `Keep ${evaluation.zone.irrigationType.toLowerCase()} timing steady as recent demo rainfall was low.`,
          priority: 'normal',
        },
        {
          id: `${zoneId}-water-2`,
          category: 'water',
          title: 'Check end-of-row soil dampness before dawn',
          detail: 'A quick morning check helps avoid both drying out and unnecessary over-watering.',
          priority: isMonitor ? 'high' : 'normal',
        },
      ];

  const soilChecks: ChecklistItem[] = [
    {
      id: `${zoneId}-soil-1`,
      category: 'soil',
      title: 'Test soil moisture 10–15 cm below surface',
      detail: `In ${evaluation.zone.soilType.toLowerCase()}, squeeze a handful of root-zone soil to check whether it feels dry, crumbly, or soggy.`,
      priority: isInspect ? 'high' : 'normal',
    },
    {
      id: `${zoneId}-soil-2`,
      category: 'soil',
      title: 'Look for surface crusting, salt marks, or poor drainage',
      detail: 'Hard crusted soil or pale patches on ridges can reduce root growth and lower vegetation index readings.',
      priority: isInspect || isMonitor ? 'high' : 'normal',
    },
    {
      id: `${zoneId}-soil-3`,
      category: 'soil',
      title: 'Consider a local soil nutrient test if decline persists',
      detail: 'Low nitrogen or micronutrient balance can look similar to water stress from above.',
      priority: 'normal',
    },
  ];

  const symptomChecks: ChecklistItem[] = [
    {
      id: `${zoneId}-sym-1`,
      category: 'symptoms',
      title: 'Inspect both sides of 8–10 leaves in affected rows',
      detail: 'Check leaf tops and undersides for spotting, yellowing margins, curling, or tiny insect clusters.',
      priority: isInspect ? 'high' : 'normal',
    },
    {
      id: `${zoneId}-sym-2`,
      category: 'symptoms',
      title: 'Compare lower older leaves with fresh upper growth',
      detail: 'Noting where discoloration starts helps local extension officers narrow down possible causes quickly.',
      priority: isMonitor || isInspect ? 'high' : 'normal',
    },
    {
      id: `${zoneId}-sym-3`,
      category: 'symptoms',
      title: 'Photograph affected plants in even daylight',
      detail: 'Capture close-up leaf photos and upload them in Crop Photo Analysis before contacting an agronomist.',
      priority: isInspect && !evaluation.latestPhoto ? 'high' : 'normal',
    },
  ];

  return [...waterChecks, ...soilChecks, ...symptomChecks];
}

export const ruleBasedAdvisoryProvider: FarmerAdvisoryProvider = {
  mode: 'rule-based-demo',
  label: 'Informational Field Checklist (watsonx.ai Granite integration ready)',
  buildRecommendation(evaluation) {
    let plainSummary = '';
    if (evaluation.combinedStatus === 'healthy') {
      plainSummary = `${evaluation.zone.name} shows strong green canopy indicators (${evaluation.avgNdvi.toFixed(2)} avg demo NDVI). Keep routine scouting and balanced irrigation going.`;
    } else if (evaluation.combinedStatus === 'monitor') {
      plainSummary = `${evaluation.zone.name} shows moderate or slightly changing readings (${evaluation.avgNdvi.toFixed(2)} avg demo NDVI). Plan a short walk-through this week to verify water distribution and leaf color.`;
    } else {
      plainSummary = `${evaluation.zone.name} should be checked on foot soon. Lower canopy readings (${evaluation.avgNdvi.toFixed(2)} avg demo NDVI)${evaluation.latestPhoto ? ' alongside photo observations' : ''} suggest this corner may be experiencing stress, though the exact cause cannot be confirmed remotely.`;
    }

    return {
      zoneId: evaluation.zone.id,
      zoneName: evaluation.zone.name,
      status: evaluation.combinedStatus,
      plainSummary,
      watchReason: evaluation.rationale,
      checks: buildChecklist(evaluation),
      sourceNote: evaluation.latestPhoto
        ? 'Prepared from sample NDVI trend plus your latest uploaded crop photo notes.'
        : 'Prepared from sample NDVI trend only. Upload a close-up crop photo for richer inspection guidance.',
    };
  },
};

export function getActiveAdvisoryProvider(): FarmerAdvisoryProvider {
  return ruleBasedAdvisoryProvider;
}
