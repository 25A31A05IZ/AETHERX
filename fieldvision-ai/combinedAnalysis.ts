import type {
  AnalyzedPhotoRecord,
  CombinedZoneEvaluation,
  FieldStatus,
  FieldZone,
  SatelliteObservation,
} from '../types/fieldvision';

export function statusFromNdvi(avgNdvi: number, minNdvi: number): FieldStatus {
  if (avgNdvi < 0.44 || minNdvi < 0.34) return 'needs_inspection';
  if (avgNdvi < 0.62 || minNdvi < 0.50) return 'monitor';
  return 'healthy';
}

export function getStatusMeta(status: FieldStatus): {
  label: string;
  textClass: string;
  surfaceClass: string;
  borderClass: string;
  dotColor: string;
} {
  switch (status) {
    case 'healthy':
      return {
        label: 'Healthy',
        textClass: 'text-[#166534]',
        surfaceClass: 'bg-[#f0fdf4]',
        borderClass: 'border-[#bbf7d0]',
        dotColor: '#16a34a',
      };
    case 'monitor':
      return {
        label: 'Monitor',
        textClass: 'text-[#92400e]',
        surfaceClass: 'bg-[#fffbeb]',
        borderClass: 'border-[#fde68a]',
        dotColor: '#d97706',
      };
    case 'needs_inspection':
      return {
        label: 'Needs Inspection',
        textClass: 'text-[#991b1b]',
        surfaceClass: 'bg-[#fef2f2]',
        borderClass: 'border-[#fecaca]',
        dotColor: '#dc2626',
      };
  }
}

export function combineStatuses(
  satelliteStatus: FieldStatus,
  photoStatus: FieldStatus | null,
): FieldStatus {
  if (!photoStatus) return satelliteStatus;
  const rank: Record<FieldStatus, number> = {
    healthy: 0,
    monitor: 1,
    needs_inspection: 2,
  };
  const maxRank = Math.max(rank[satelliteStatus], rank[photoStatus]);
  if (maxRank === 2) return 'needs_inspection';
  if (maxRank === 1) return 'monitor';
  return 'healthy';
}

export function evaluateZone(
  zone: FieldZone,
  currentObs: SatelliteObservation,
  baselineObs: SatelliteObservation | null,
  photos: AnalyzedPhotoRecord[],
): CombinedZoneEvaluation {
  const zoneCells = currentObs.cells.filter((c) => c.zoneId === zone.id);
  const ndviValues = zoneCells.map((c) => c.ndvi);
  const avgNdvi =
    ndviValues.length > 0
      ? Number((ndviValues.reduce((sum, v) => sum + v, 0) / ndviValues.length).toFixed(2))
      : 0;
  const minNdvi = ndviValues.length > 0 ? Number(Math.min(...ndviValues).toFixed(2)) : 0;
  const maxNdvi = ndviValues.length > 0 ? Number(Math.max(...ndviValues).toFixed(2)) : 0;

  let ndviTrendDelta: number | null = null;
  if (baselineObs && baselineObs.date !== currentObs.date) {
    const baseCells = baselineObs.cells.filter((c) => c.zoneId === zone.id);
    if (baseCells.length > 0) {
      const baseAvg = baseCells.reduce((s, c) => s + c.ndvi, 0) / baseCells.length;
      ndviTrendDelta = Number((avgNdvi - baseAvg).toFixed(2));
    }
  }

  const satelliteStatus = statusFromNdvi(avgNdvi, minNdvi);
  const zonePhotos = photos
    .filter((p) => p.zoneId === zone.id)
    .sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime());
  const latestPhoto = zonePhotos[0] ?? null;

  const combinedStatus = combineStatuses(
    satelliteStatus,
    latestPhoto ? latestPhoto.analysis.visualCondition : null,
  );

  const caveats: string[] = [
    'Satellite NDVI measures canopy greenness and density only; it cannot diagnose crop disease on its own.',
    'All satellite grid values on this prototype are clearly marked DEMO DATA.',
  ];

  let headline = '';
  let rationale = '';
  const trendFragment =
    ndviTrendDelta !== null
      ? ` Sample NDVI changed by ${ndviTrendDelta >= 0 ? '+' : ''}${ndviTrendDelta.toFixed(2)} compared with ${baselineObs?.shortDate}.`
      : '';

  if (latestPhoto) {
    const photoStatus = latestPhoto.analysis.visualCondition;
    if (satelliteStatus === 'healthy' && photoStatus === 'healthy') {
      headline = 'Consistent healthy canopy and clear leaf appearance';
      rationale = `Both sample satellite indicators (${avgNdvi.toFixed(2)} avg NDVI) and the uploaded photo notes look healthy.${trendFragment} Continue normal field monitoring.`;
    } else if (satelliteStatus === 'healthy' && photoStatus !== 'healthy') {
      headline = 'Early leaf cues spotted despite healthy satellite reading';
      rationale = `Overhead demo NDVI looks strong (${avgNdvi.toFixed(2)}), but the close-up photo highlighted visible plant stress cues (${getStatusMeta(photoStatus).label}). Close-up inspection catches localized leaf changes that satellite canopy averages can miss.`;
    } else if (satelliteStatus !== 'healthy' && photoStatus === 'healthy') {
      headline = 'Low canopy index with healthy sample leaf — check coverage';
      rationale = `The uploaded photo looks healthy, yet sample satellite readings remain lower (${avgNdvi.toFixed(2)} avg NDVI).${trendFragment} Inspect spacing, soil moisture, irrigation gaps, or neighboring rows that may not be in the photo.`;
    } else {
      headline = 'Both satellite trend and crop photo warrant field walk-through';
      rationale = `Lower or declining demo NDVI (${avgNdvi.toFixed(2)} avg, min ${minNdvi.toFixed(2)}) aligns with visible concerns noted in the uploaded crop photo.${trendFragment} Verify water, soil, and underside leaves on site before applying any treatment.`;
    }
    caveats.push(
      'AI-assisted photo notes describe visual observations only and are not a confirmed disease diagnosis.',
    );
  } else {
    if (satelliteStatus === 'healthy') {
      headline = 'Healthy sample canopy index — routine monitoring';
      rationale = `Demo vegetation index is solid across ${zone.name} (${avgNdvi.toFixed(2)} avg NDVI, range ${minNdvi.toFixed(2)}–${maxNdvi.toFixed(2)}).${trendFragment} Add a close-up photo anytime to cross-check leaf health.`;
    } else if (satelliteStatus === 'monitor') {
      headline = 'Moderate vegetation dip — keep on watch list';
      rationale = `Sample readings sit in the moderate band (${avgNdvi.toFixed(2)} avg, lowest cell ${minNdvi.toFixed(2)}).${trendFragment} Changes like this can come from dry patches, spacing, growth stage, or early stress. Upload a crop photo to add visual context.`;
    } else {
      headline = 'Low sample vegetation zone — inspect on foot';
      rationale = `${zone.name} contains cells below 0.34 in the sample grid (avg ${avgNdvi.toFixed(2)}, min ${minNdvi.toFixed(2)}).${trendFragment} Satellite indicators alone cannot tell why canopy vigor dropped, so walk this area and upload a crop photo for closer review.`;
    }
    caveats.push(
      'No crop photo has been uploaded for this zone yet; status reflects demo satellite indicators only.',
    );
  }

  return {
    zone,
    observationDate: currentObs.date,
    avgNdvi,
    minNdvi,
    maxNdvi,
    ndviTrendDelta,
    satelliteStatus,
    latestPhoto,
    combinedStatus,
    headline,
    rationale,
    basisLabel: latestPhoto
      ? 'Satellite Demo Grid + Uploaded Photo Analysis'
      : 'Satellite Demo Grid Only (No Photo Uploaded)',
    caveats,
  };
}
