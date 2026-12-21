import type {
  FarmProfile,
  FieldZone,
  NdviCell,
  SatelliteObservation,
} from '../types/fieldvision';

export const DEMO_FARM_ASSETS = {
  aerialMap: '/src/assets/images/demo_farm_aerial_1797654266465.jpg',
  sampleHealthyLeaf: '/src/assets/images/sample_leaf_healthy_1797654266652.jpg',
  sampleYellowingLeaf: '/src/assets/images/sample_leaf_yellowing_1797654266984.jpg',
} as const;

export const DEMO_ZONES: FieldZone[] = [
  {
    id: 'north-canal',
    name: 'North Canal Plot',
    crop: 'Paddy (Rice)',
    areaAcres: 4.5,
    irrigationType: 'Canal gravity feed',
    soilType: 'Alluvial clay loam',
    rowRange: [0, 1],
    colRange: [0, 3],
    defaultNote: 'Closest to the northern irrigation canal with consistently dense canopy.',
  },
  {
    id: 'northeast-block',
    name: 'North-East Terrace',
    crop: 'Paddy (Rice)',
    areaAcres: 3.8,
    irrigationType: 'Canal gravity feed',
    soilType: 'Alluvial clay loam',
    rowRange: [0, 1],
    colRange: [4, 7],
    defaultNote: 'Good sunlight exposure with steady seasonal vegetation index.',
  },
  {
    id: 'west-central',
    name: 'West Central Plot',
    crop: 'Chili',
    areaAcres: 3.2,
    irrigationType: 'Drip lateral lines',
    soilType: 'Red sandy loam',
    rowRange: [2, 3],
    colRange: [0, 3],
    defaultNote: 'Moderate vigor zone where drip emitter uniformity should be checked.',
  },
  {
    id: 'east-ridge',
    name: 'East Ridge Plot',
    crop: 'Cotton',
    areaAcres: 3.6,
    irrigationType: 'Furrow irrigation',
    soilType: 'Mixed black loam',
    rowRange: [2, 3],
    colRange: [4, 7],
    defaultNote: 'Slightly elevated ground showing gradual decline on the far eastern edge.',
  },
  {
    id: 'south-well',
    name: 'South Well Plot',
    crop: 'Maize',
    areaAcres: 3.4,
    irrigationType: 'Borewell sprinkler',
    soilType: 'Clay loam',
    rowRange: [4, 5],
    colRange: [0, 3],
    defaultNote: 'Stable canopy across the lower-west basin fed by the borewell line.',
  },
  {
    id: 'southeast-corner',
    name: 'South-East Dry Corner',
    crop: 'Cotton',
    areaAcres: 3.5,
    irrigationType: 'Rain-fed & furrow',
    soilType: 'Sandy clay loam',
    rowRange: [4, 5],
    colRange: [4, 7],
    defaultNote: 'Lowest vegetation index readings in recent sample observations; prioritize walk-through.',
  },
];

export const DEMO_FARM: FarmProfile = {
  id: 'demo-farm-ap',
  name: 'Demo Farm, Andhra Pradesh',
  location: 'Guntur District, Andhra Pradesh (Illustrative)',
  coordinatesLabel: '16.3067° N, 80.4365° E (approx. demo reference)',
  totalAreaAcres: 22.0,
  primaryCrops: ['Paddy (Rice)', 'Chili', 'Cotton', 'Maize'],
  seasonLabel: 'Late Kharif / Early Rabi 2026',
  zones: DEMO_ZONES,
};

function resolveZone(row: number, col: number): FieldZone {
  const match = DEMO_ZONES.find(
    (z) =>
      row >= z.rowRange[0] &&
      row <= z.rowRange[1] &&
      col >= z.colRange[0] &&
      col <= z.colRange[1],
  );
  return match ?? DEMO_ZONES[0];
}

function buildCells(matrix: number[][], notesByZone: Record<string, string>): NdviCell[] {
  const colLetters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  const cells: NdviCell[] = [];
  for (let row = 0; row < matrix.length; row++) {
    for (let col = 0; col < matrix[row].length; col++) {
      const zone = resolveZone(row, col);
      const id = `${colLetters[col]}${row + 1}`;
      const ndvi = Number(matrix[row][col].toFixed(2));
      cells.push({
        id,
        row,
        col,
        zoneId: zone.id,
        zoneLabel: zone.name,
        ndvi,
        note: notesByZone[zone.id] ?? zone.defaultNote,
      });
    }
  }
  return cells;
}

export const DEMO_SATELLITE_OBSERVATIONS: SatelliteObservation[] = [
  {
    date: '2026-10-15',
    displayDate: '15 Oct 2026',
    shortDate: '15 Oct',
    sourceLabel: 'DEMO DATA · Illustrative 8×6 NDVI grid',
    cloudNote: 'Clear sample scene (0% simulated cloud mask)',
    rainfallMmRecent: 42,
    avgTempC: 30,
    cells: buildCells(
      [
        [0.74, 0.76, 0.78, 0.75, 0.73, 0.72, 0.70, 0.68],
        [0.72, 0.77, 0.76, 0.74, 0.72, 0.71, 0.69, 0.67],
        [0.70, 0.71, 0.69, 0.70, 0.68, 0.66, 0.65, 0.63],
        [0.69, 0.68, 0.67, 0.68, 0.66, 0.64, 0.62, 0.60],
        [0.68, 0.70, 0.69, 0.67, 0.64, 0.61, 0.58, 0.56],
        [0.67, 0.68, 0.66, 0.65, 0.60, 0.57, 0.55, 0.53],
      ],
      {
        'southeast-corner': 'Early-season moderate canopy near the drier boundary.',
      },
    ),
  },
  {
    date: '2026-11-02',
    displayDate: '02 Nov 2026',
    shortDate: '02 Nov',
    sourceLabel: 'DEMO DATA · Illustrative 8×6 NDVI grid',
    cloudNote: 'Clear sample scene (3% simulated haze edge)',
    rainfallMmRecent: 26,
    avgTempC: 29,
    cells: buildCells(
      [
        [0.79, 0.81, 0.82, 0.80, 0.77, 0.76, 0.74, 0.71],
        [0.77, 0.80, 0.79, 0.78, 0.76, 0.74, 0.72, 0.69],
        [0.74, 0.73, 0.72, 0.71, 0.70, 0.66, 0.62, 0.58],
        [0.72, 0.71, 0.70, 0.68, 0.65, 0.61, 0.56, 0.52],
        [0.71, 0.73, 0.72, 0.70, 0.62, 0.56, 0.50, 0.46],
        [0.70, 0.72, 0.69, 0.67, 0.57, 0.49, 0.44, 0.41],
      ],
      {
        'east-ridge': 'Slight dip along the far eastern furrow rows.',
        'southeast-corner': 'Moderate decline visible relative to mid-October sample.',
      },
    ),
  },
  {
    date: '2026-11-20',
    displayDate: '20 Nov 2026',
    shortDate: '20 Nov',
    sourceLabel: 'DEMO DATA · Illustrative 8×6 NDVI grid',
    cloudNote: 'Clear sample scene (simulated)',
    rainfallMmRecent: 14,
    avgTempC: 28,
    cells: buildCells(
      [
        [0.82, 0.83, 0.84, 0.81, 0.78, 0.77, 0.74, 0.70],
        [0.80, 0.82, 0.81, 0.79, 0.77, 0.75, 0.71, 0.68],
        [0.74, 0.72, 0.69, 0.68, 0.66, 0.60, 0.55, 0.49],
        [0.73, 0.70, 0.67, 0.66, 0.61, 0.54, 0.48, 0.42],
        [0.74, 0.76, 0.74, 0.71, 0.57, 0.47, 0.39, 0.35],
        [0.72, 0.74, 0.71, 0.68, 0.51, 0.40, 0.34, 0.30],
      ],
      {
        'west-central': 'Mild uneven vigor in drip-irrigated chili rows.',
        'east-ridge': 'Noticeable drop along eastern ridge; moisture check recommended.',
        'southeast-corner': 'Sustained lower vegetation index compared to northern plots.',
      },
    ),
  },
  {
    date: '2026-12-08',
    displayDate: '08 Dec 2026',
    shortDate: '08 Dec',
    sourceLabel: 'DEMO DATA · Illustrative 8×6 NDVI grid',
    cloudNote: 'Clear sample scene (simulated)',
    rainfallMmRecent: 8,
    avgTempC: 27,
    cells: buildCells(
      [
        [0.81, 0.84, 0.85, 0.82, 0.79, 0.76, 0.73, 0.69],
        [0.79, 0.82, 0.80, 0.78, 0.76, 0.74, 0.70, 0.66],
        [0.72, 0.70, 0.65, 0.64, 0.63, 0.56, 0.51, 0.45],
        [0.71, 0.69, 0.63, 0.62, 0.58, 0.50, 0.43, 0.37],
        [0.73, 0.75, 0.72, 0.69, 0.52, 0.41, 0.33, 0.29],
        [0.72, 0.73, 0.70, 0.65, 0.45, 0.34, 0.28, 0.25],
      ],
      {
        'west-central': 'Minor variability in mid-field rows; worth routine scouting.',
        'east-ridge': 'Low-to-moderate readings on eastern border; pair with close-up photos.',
        'southeast-corner': 'Lowest NDVI cluster in sample dataset; ground inspection needed.',
      },
    ),
  },
];

export const DEFAULT_OBSERVATION_DATE = '2026-12-08';
export const DEFAULT_COMPARE_DATE = '2026-10-15';
export const DEFAULT_SELECTED_ZONE_ID = 'southeast-corner';

export function getNdviColor(ndvi: number): string {
  if (ndvi >= 0.72) return '#15803d'; // Strong green
  if (ndvi >= 0.62) return '#22c55e'; // Healthy green
  if (ndvi >= 0.52) return '#84cc16'; // Light lime
  if (ndvi >= 0.44) return '#eab308'; // Yellow moderate
  if (ndvi >= 0.36) return '#f97316'; // Amber-orange stressed
  return '#dc2626'; // Red low vegetation
}

export function getNdviBandLabel(ndvi: number): string {
  if (ndvi >= 0.62) return 'Higher vegetation';
  if (ndvi >= 0.44) return 'Moderate vegetation';
  return 'Lower vegetation';
}

export function buildFieldHealthTimeline() {
  return DEMO_SATELLITE_OBSERVATIONS.map((obs) => {
    let healthy = 0;
    let moderate = 0;
    let low = 0;
    let total = 0;
    for (const c of obs.cells) {
      total += c.ndvi;
      if (c.ndvi >= 0.62) healthy++;
      else if (c.ndvi >= 0.44) moderate++;
      else low++;
    }
    return {
      date: obs.date,
      label: obs.shortDate,
      fullDate: obs.displayDate,
      avgNdvi: Number((total / obs.cells.length).toFixed(2)),
      healthyZones: healthy,
      moderateZones: moderate,
      lowZones: low,
    };
  });
}
