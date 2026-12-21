import type { CropGrowthStage } from '../types/fieldvision';

export type CropCategoryId =
  | 'cereals'
  | 'cash'
  | 'oilseeds'
  | 'pulses'
  | 'vegetables'
  | 'spices'
  | 'fruits'
  | 'other';

export interface CropCatalogItem {
  id: string;
  label: string;
  teLabel: string;
  category: CropCategoryId;
  aliases: string[];
  visualAiSupported: boolean;
  /** Always false: FieldVision AI currently uses server-side Gemini vision, not a local MobileNetV2/ML model. */
  mlModelSupported: boolean;
  kc: Record<CropGrowthStage, number>;
}

export const CROP_CATEGORY_ORDER: CropCategoryId[] = [
  'cereals',
  'cash',
  'oilseeds',
  'pulses',
  'vegetables',
  'spices',
  'fruits',
  'other',
];

export const CROP_CATALOG: CropCatalogItem[] = [
  // Cereals & Grains (alphabetical)
  {
    id: 'Bajra (Pearl Millet)',
    label: 'Bajra (Pearl Millet)',
    teLabel: 'సజ్జలు',
    category: 'cereals',
    aliases: ['bajra', 'pearl millet', 'millet', 'sajjalu', 'సజ్జలు'],
    visualAiSupported: true,
    mlModelSupported: false,
    kc: { initial: 0.35, vegetative: 0.7, flowering: 1.0, maturity: 0.35 },
  },
  {
    id: 'Maize',
    label: 'Maize',
    teLabel: 'మొక్కజొన్న',
    category: 'cereals',
    aliases: ['maize', 'corn', 'makka', 'mokkajonna', 'మొక్కజొన్న'],
    visualAiSupported: true,
    mlModelSupported: false,
    kc: { initial: 0.3, vegetative: 0.85, flowering: 1.2, maturity: 0.6 },
  },
  {
    id: 'Paddy (Rice)',
    label: 'Paddy (Rice)',
    teLabel: 'వరి',
    category: 'cereals',
    aliases: ['paddy', 'rice', 'paddy (rice)', 'dhan', 'vari', 'వరి', 'వడ్లు'],
    visualAiSupported: true,
    mlModelSupported: false,
    kc: { initial: 1.05, vegetative: 1.15, flowering: 1.2, maturity: 0.9 },
  },
  {
    id: 'Sorghum (Jowar)',
    label: 'Sorghum (Jowar)',
    teLabel: 'జొన్న',
    category: 'cereals',
    aliases: ['sorghum', 'jowar', 'jonna', 'జొన్న', 'జొన్నలు'],
    visualAiSupported: true,
    mlModelSupported: false,
    kc: { initial: 0.35, vegetative: 0.75, flowering: 1.05, maturity: 0.55 },
  },
  {
    id: 'Wheat',
    label: 'Wheat',
    teLabel: 'గోధుమ',
    category: 'cereals',
    aliases: ['wheat', 'gehu', 'godhuma', 'గోధుమ', 'గోధుమలు'],
    visualAiSupported: true,
    mlModelSupported: false,
    kc: { initial: 0.35, vegetative: 0.8, flowering: 1.15, maturity: 0.4 },
  },

  // Fiber & Cash Crops (alphabetical)
  {
    id: 'Cotton',
    label: 'Cotton',
    teLabel: 'పత్తి',
    category: 'cash',
    aliases: ['cotton', 'kapas', 'patti', 'పత్తి'],
    visualAiSupported: true,
    mlModelSupported: false,
    kc: { initial: 0.35, vegetative: 0.8, flowering: 1.15, maturity: 0.7 },
  },
  {
    id: 'Sugarcane',
    label: 'Sugarcane',
    teLabel: 'చెరుకు',
    category: 'cash',
    aliases: ['sugarcane', 'sugar cane', 'ganna', 'cheruku', 'చెరుకు'],
    visualAiSupported: true,
    mlModelSupported: false,
    kc: { initial: 0.4, vegetative: 0.95, flowering: 1.25, maturity: 0.75 },
  },

  // Oilseeds (alphabetical)
  {
    id: 'Groundnut',
    label: 'Groundnut',
    teLabel: 'వేరుశనగ',
    category: 'oilseeds',
    aliases: ['groundnut', 'peanut', 'verusanaga', 'mungfali', 'వేరుశనగ'],
    visualAiSupported: true,
    mlModelSupported: false,
    kc: { initial: 0.4, vegetative: 0.75, flowering: 1.15, maturity: 0.6 },
  },
  {
    id: 'Mustard',
    label: 'Mustard',
    teLabel: 'ఆవాలు',
    category: 'oilseeds',
    aliases: ['mustard', 'sarson', 'avalu', 'ఆవాలు'],
    visualAiSupported: true,
    mlModelSupported: false,
    kc: { initial: 0.35, vegetative: 0.75, flowering: 1.1, maturity: 0.4 },
  },
  {
    id: 'Sesame',
    label: 'Sesame',
    teLabel: 'నువ్వులు',
    category: 'oilseeds',
    aliases: ['sesame', 'til', 'nuvvulu', 'నువ్వులు'],
    visualAiSupported: true,
    mlModelSupported: false,
    kc: { initial: 0.35, vegetative: 0.75, flowering: 1.1, maturity: 0.35 },
  },
  {
    id: 'Soybean',
    label: 'Soybean',
    teLabel: 'సోయాబీన్',
    category: 'oilseeds',
    aliases: ['soybean', 'soya', 'soyabean', 'సోయాబీన్'],
    visualAiSupported: true,
    mlModelSupported: false,
    kc: { initial: 0.4, vegetative: 0.8, flowering: 1.15, maturity: 0.5 },
  },
  {
    id: 'Sunflower',
    label: 'Sunflower',
    teLabel: 'పొద్దుతిరుగుడు',
    category: 'oilseeds',
    aliases: ['sunflower', 'poddutirugudu', 'surajmukhi', 'పొద్దుతిరుగుడు'],
    visualAiSupported: true,
    mlModelSupported: false,
    kc: { initial: 0.35, vegetative: 0.8, flowering: 1.1, maturity: 0.35 },
  },

  // Pulses (alphabetical)
  {
    id: 'Chickpea',
    label: 'Chickpea',
    teLabel: 'శనగలు',
    category: 'pulses',
    aliases: ['chickpea', 'bengal gram', 'chana', 'sanagalu', 'శనగలు'],
    visualAiSupported: true,
    mlModelSupported: false,
    kc: { initial: 0.4, vegetative: 0.75, flowering: 1.0, maturity: 0.35 },
  },
  {
    id: 'Pulses',
    label: 'Pulses',
    teLabel: 'పప్పుధాన్యాలు',
    category: 'pulses',
    aliases: [
      'pulses',
      'dal',
      'lentil',
      'green gram',
      'black gram',
      'red gram',
      'pigeon pea',
      'arhar',
      'tur',
      'moong',
      'urad',
      'పప్పుధాన్యాలు',
      'కందులు',
      'పెసలు',
      'మినుములు',
    ],
    visualAiSupported: true,
    mlModelSupported: false,
    kc: { initial: 0.4, vegetative: 0.75, flowering: 1.05, maturity: 0.4 },
  },

  // Vegetables (alphabetical)
  {
    id: 'Brinjal',
    label: 'Brinjal',
    teLabel: 'వంకాయ',
    category: 'vegetables',
    aliases: ['brinjal', 'eggplant', 'aubergine', 'baingan', 'vankaya', 'వంకాయ'],
    visualAiSupported: true,
    mlModelSupported: false,
    kc: { initial: 0.6, vegetative: 0.85, flowering: 1.05, maturity: 0.9 },
  },
  {
    id: 'Chilli',
    label: 'Chilli',
    teLabel: 'మిర్చి',
    category: 'vegetables',
    aliases: ['chilli', 'chili', 'red chilli', 'green chilli', 'pepper', 'mirchi', 'మిర్చి', 'మిరప'],
    visualAiSupported: true,
    mlModelSupported: false,
    kc: { initial: 0.6, vegetative: 0.85, flowering: 1.05, maturity: 0.85 },
  },
  {
    id: 'Okra (Bhindi)',
    label: 'Okra (Bhindi)',
    teLabel: 'బెండకాయ',
    category: 'vegetables',
    aliases: ['okra', 'bhindi', 'ladyfinger', 'lady finger', 'bendakaya', 'బెండకాయ'],
    visualAiSupported: true,
    mlModelSupported: false,
    kc: { initial: 0.55, vegetative: 0.8, flowering: 1.0, maturity: 0.8 },
  },
  {
    id: 'Onion',
    label: 'Onion',
    teLabel: 'ఉల్లిపాయ',
    category: 'vegetables',
    aliases: ['onion', 'pyaz', 'ullipaya', 'ఉల్లి', 'ఉల్లిపాయ'],
    visualAiSupported: true,
    mlModelSupported: false,
    kc: { initial: 0.5, vegetative: 0.8, flowering: 1.05, maturity: 0.75 },
  },
  {
    id: 'Potato',
    label: 'Potato',
    teLabel: 'బంగాళాదుంప',
    category: 'vegetables',
    aliases: ['potato', 'aloo', 'bangaladumpa', 'బంగాళాదుంప', 'ఆలుగడ్డ'],
    visualAiSupported: true,
    mlModelSupported: false,
    kc: { initial: 0.5, vegetative: 0.85, flowering: 1.15, maturity: 0.75 },
  },
  {
    id: 'Tomato',
    label: 'Tomato',
    teLabel: 'టమాటా',
    category: 'vegetables',
    aliases: ['tomato', 'tamatar', 'tamata', 'టమాటా', 'టమోటా'],
    visualAiSupported: true,
    mlModelSupported: false,
    kc: { initial: 0.6, vegetative: 0.85, flowering: 1.15, maturity: 0.8 },
  },

  // Spices & Condiments (alphabetical)
  {
    id: 'Ginger',
    label: 'Ginger',
    teLabel: 'అల్లం',
    category: 'spices',
    aliases: ['ginger', 'adrak', 'allam', 'అల్లం'],
    visualAiSupported: true,
    mlModelSupported: false,
    kc: { initial: 0.55, vegetative: 0.85, flowering: 1.05, maturity: 0.85 },
  },
  {
    id: 'Turmeric',
    label: 'Turmeric',
    teLabel: 'పసుపు',
    category: 'spices',
    aliases: ['turmeric', 'haldi', 'pasupu', 'పసుపు'],
    visualAiSupported: true,
    mlModelSupported: false,
    kc: { initial: 0.5, vegetative: 0.85, flowering: 1.1, maturity: 0.8 },
  },

  // Fruits & Plantation (alphabetical)
  {
    id: 'Banana',
    label: 'Banana',
    teLabel: 'అరటి',
    category: 'fruits',
    aliases: ['banana', 'kela', 'arati', 'అరటి'],
    visualAiSupported: true,
    mlModelSupported: false,
    kc: { initial: 0.5, vegetative: 0.85, flowering: 1.1, maturity: 1.0 },
  },
  {
    id: 'Coconut',
    label: 'Coconut',
    teLabel: 'కొబ్బరి',
    category: 'fruits',
    aliases: ['coconut', 'nariyal', 'kobbari', 'కొబ్బరి'],
    visualAiSupported: true,
    mlModelSupported: false,
    kc: { initial: 0.9, vegetative: 0.95, flowering: 1.0, maturity: 0.95 },
  },
  {
    id: 'Coffee',
    label: 'Coffee',
    teLabel: 'కాఫీ',
    category: 'fruits',
    aliases: ['coffee', 'కాఫీ'],
    visualAiSupported: true,
    mlModelSupported: false,
    kc: { initial: 0.9, vegetative: 0.95, flowering: 1.05, maturity: 0.95 },
  },
  {
    id: 'Mango',
    label: 'Mango',
    teLabel: 'మామిడి',
    category: 'fruits',
    aliases: ['mango', 'aam', 'mamidi', 'మామిడి'],
    visualAiSupported: true,
    mlModelSupported: false,
    kc: { initial: 0.7, vegetative: 0.85, flowering: 1.0, maturity: 0.8 },
  },
  {
    id: 'Tea',
    label: 'Tea',
    teLabel: 'తేయాకు',
    category: 'fruits',
    aliases: ['tea', 'chai', 'teyaku', 'తేయాకు'],
    visualAiSupported: true,
    mlModelSupported: false,
    kc: { initial: 0.9, vegetative: 0.95, flowering: 1.0, maturity: 0.95 },
  },

  // Other / Unknown
  {
    id: 'Other / Unknown',
    label: 'Other / Unknown',
    teLabel: 'ఇతర పంట / తెలియదు',
    category: 'other',
    aliases: ['other', 'other crop', 'unknown', 'other / unknown', 'unsure', 'ఇతర పంట', 'తెలియదు'],
    visualAiSupported: false,
    mlModelSupported: false,
    kc: { initial: 0.5, vegetative: 0.8, flowering: 1.05, maturity: 0.75 },
  },
];

function normalizeToken(value: string): string {
  return value
    .toLowerCase()
    .replace(/[().,/\\_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function findCropByName(raw?: string | null): CropCatalogItem | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;

  const exactId = CROP_CATALOG.find((c) => c.id.toLowerCase() === trimmed.toLowerCase());
  if (exactId) return exactId;

  const norm = normalizeToken(trimmed);
  if (!norm) return undefined;

  // Match aliases or canonical labels
  for (const crop of CROP_CATALOG) {
    if (normalizeToken(crop.label) === norm || normalizeToken(crop.teLabel) === norm) {
      return crop;
    }
    if (crop.aliases.some((a) => normalizeToken(a) === norm)) {
      return crop;
    }
  }

  // Fallback substring check for phrases like "Cotton leaf" or "Paddy (Rice) plant"
  for (const crop of CROP_CATALOG) {
    if (crop.id === 'Other / Unknown') continue;
    const hit = crop.aliases.some((a) => {
      const na = normalizeToken(a);
      return na.length >= 3 && (norm.includes(na) || na.includes(norm));
    });
    if (hit) return crop;
  }

  return undefined;
}

export function isOtherOrUnknownCrop(raw?: string | null): boolean {
  const item = findCropByName(raw);
  return !item || item.id === 'Other / Unknown';
}

export function cropsMatch(a?: string | null, b?: string | null): boolean {
  if (!a || !b) return false;
  const ca = findCropByName(a);
  const cb = findCropByName(b);
  if (ca && cb) {
    if (ca.id === 'Other / Unknown' || cb.id === 'Other / Unknown') return false;
    return ca.id === cb.id;
  }
  return normalizeToken(a) === normalizeToken(b);
}

export function getCropKc(cropType: string, stage: CropGrowthStage): number {
  const found = findCropByName(cropType);
  if (found) return found.kc[stage];
  return { initial: 0.5, vegetative: 0.8, flowering: 1.05, maturity: 0.75 }[stage];
}

export function getCropDisplayLabel(cropName: string, langCode: string): string {
  const found = findCropByName(cropName);
  if (!found) return cropName;
  return langCode === 'te' ? found.teLabel : found.label;
}

export function getGroupedCrops(): Array<{
  category: CropCategoryId;
  items: CropCatalogItem[];
}> {
  return CROP_CATEGORY_ORDER.map((category) => ({
    category,
    items: CROP_CATALOG.filter((c) => c.category === category).sort((a, b) =>
      a.label.localeCompare(b.label),
    ),
  })).filter((g) => g.items.length > 0);
}
