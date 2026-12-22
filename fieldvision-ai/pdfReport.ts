import { jsPDF } from 'jspdf';
import type {
  AnalyzedPhotoRecord,
  SoilAnalysisRecord,
  WaterManagementRecord,
} from '../types/fieldvision';

export interface PdfReportLabels {
  brand: string;
  reportTitle: string;
  dateLabel: string;
  plotLabel: string;
  cropLabel: string;
  detectedIssueLabel: string;
  statusLabel: string;
  severityLabel: string;
  confidenceLabel: string;
  healthScoreLabel: string;
  notScored: string;
  summaryLabel: string;
  confirmedSymptomsLabel: string;
  possibleCausesLabel: string;
  preventiveMeasuresLabel: string;
  recommendationsLabel: string;
  uncertaintyLabel: string;
  disclaimerLabel: string;
  footerNote: string;
  // Optional unified 3-in-1 section labels
  farmerLabel?: string;
  locationLabel?: string;
  growthStageLabel?: string;
  section1CropTitle?: string;
  section2SoilTitle?: string;
  section3WaterTitle?: string;
  finalSummaryTitle?: string;
  soilTestingRequiredText?: string;
  waterInfoRequiredText?: string;
  soilTypeLabel?: string;
  soilFertilityLabel?: string;
  soilPhLabel?: string;
  soilNotMeasured?: string;
  soilVisualTag?: string;
  soilLabTag?: string;
  waterSuppliedLabel?: string;
  waterRequiredLabel?: string;
  waterDiffLabel?: string;
  waterNotRecorded?: string;
  waterVisualCuesLabel?: string;
  expertVerificationLabel?: string;
  priorityActionsLabel?: string;
}

export interface PdfReportOptions {
  formattedDate: string;
  statusText: string;
  severityText: string;
  confidenceText: string;
  labels: PdfReportLabels;
  // Optional unified 3-in-1 extras (backwards compatible)
  farmerName?: string;
  locationText?: string;
  growthStageText?: string;
  soilResult?: SoilAnalysisRecord;
  waterResult?: WaterManagementRecord;
  cropStatusText?: string;
  soilStatusText?: string;
  waterStatusText?: string;
  soilTypeText?: string;
  soilFertilityText?: string;
  waterSupplyStatusText?: string;
  expertVerificationText?: string;
  priorityActions?: string[];
}

function hasNonLatinText(text: string): boolean {
  // Detects Indic/Telugu/Devanagari/etc. scripts where Helvetica PDF font produces garbled glyphs.
  return /[^\u0000-\u00FF]/.test(text);
}

function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function buildSoilLines(record: AnalyzedPhotoRecord, options: PdfReportOptions): string[] {
  const { labels } = options;
  const soil = options.soilResult || record.soilResult;
  const hasLab = Boolean(soil && (soil.dataSource === 'lab_test' || soil.dataSource === 'combined'));
  const lines: string[] = [];

  if (options.soilStatusText) {
    lines.push(`${labels.statusLabel}: ${options.soilStatusText}`);
  }
  lines.push(
    `${labels.soilTypeLabel || 'Soil Type'}: ${
      options.soilTypeText || soil?.soilType || record.analysis.visibleSoilTypeGuess || 'Unknown'
    } (${hasLab ? labels.soilLabTag || 'Lab' : labels.soilVisualTag || 'Visual'})`,
  );
  lines.push(
    `${labels.soilFertilityLabel || 'Fertility'}: ${
      options.soilFertilityText || soil?.fertilityStatus || labels.soilTestingRequiredText || 'Soil Testing Required'
    }`,
  );
  lines.push(
    `${labels.soilPhLabel || 'pH'}: ${
      soil && soil.ph !== null ? String(soil.ph) : labels.soilNotMeasured || 'Not measured'
    }`,
  );
  lines.push(
    `N / P / K: ${
      soil && (soil.nitrogen !== null || soil.phosphorus !== null || soil.potassium !== null)
        ? `${soil.nitrogen ?? '-'} / ${soil.phosphorus ?? '-'} / ${soil.potassium ?? '-'} ${soil.labUnit}`
        : labels.soilNotMeasured || 'Not measured'
    }`,
  );
  lines.push(
    `OM %: ${
      soil && soil.organicMatterPercent !== null
        ? `${soil.organicMatterPercent}%`
        : labels.soilNotMeasured || 'Not measured'
    }`,
  );
  if (!hasLab && labels.soilTestingRequiredText) {
    lines.push(labels.soilTestingRequiredText);
  }
  if (record.analysis.soilVisibleInPhoto && record.analysis.visibleSoilCharacteristics?.length) {
    lines.push(...record.analysis.visibleSoilCharacteristics.slice(0, 4));
  }
  if (soil?.visualObservations?.length) {
    lines.push(...soil.visualObservations.slice(0, 4));
  }
  if (soil?.recommendations?.length) {
    lines.push(...soil.recommendations.slice(0, 4));
  }
  return lines;
}

function buildWaterLines(record: AnalyzedPhotoRecord, options: PdfReportOptions): string[] {
  const { labels } = options;
  const water = options.waterResult || record.waterResult;
  const lines: string[] = [];

  if (options.waterStatusText) {
    lines.push(`${labels.statusLabel}: ${options.waterStatusText}`);
  }
  if (record.analysis.visibleWaterStressSigns?.length) {
    lines.push(...record.analysis.visibleWaterStressSigns.slice(0, 4));
  }
  if (record.analysis.possibleUnderwatering) {
    lines.push(record.analysis.possibleUnderwatering);
  }
  if (record.analysis.possibleOverwatering) {
    lines.push(record.analysis.possibleOverwatering);
  }
  if (water) {
    if (options.waterSupplyStatusText) {
      lines.push(options.waterSupplyStatusText);
    }
    lines.push(
      `${labels.waterSuppliedLabel || 'Actual Supplied'}: ${
        water.waterSuppliedMm !== null
          ? `${water.waterSuppliedMm} mm`
          : labels.waterNotRecorded || 'Not recorded'
      }`,
    );
    lines.push(
      `${labels.waterRequiredLabel || 'Est. 7-Day Required'}: ${
        water.estimatedRequiredMm !== null
          ? `${water.estimatedRequiredMm} mm`
          : labels.waterNotRecorded || 'Not recorded'
      }`,
    );
    if (water.differenceMm !== null) {
      lines.push(
        `${labels.waterDiffLabel || 'Difference'}: ${water.differenceMm > 0 ? '+' : ''}${water.differenceMm} mm`,
      );
    }
    if (water.recommendations?.length) {
      lines.push(...water.recommendations.slice(0, 4));
    }
  } else if (labels.waterInfoRequiredText) {
    lines.push(labels.waterInfoRequiredText);
  }
  return lines;
}

async function generateUnicodeCanvasPdf(
  record: AnalyzedPhotoRecord,
  options: PdfReportOptions,
  fileName: string,
): Promise<void> {
  const { labels } = options;
  const { analysis } = record;
  const pageWidth = 1240; // ~150 dpi A4 width
  const pageHeight = 1754; // ~150 dpi A4 height
  const pad = 72;
  const contentW = pageWidth - pad * 2;
  const fontStack = '"Noto Sans Telugu", "Nirmala UI", "DM Sans", "Segoe UI", sans-serif';

  const pages: HTMLCanvasElement[] = [];
  const createPage = () => {
    const canvas = document.createElement('canvas');
    canvas.width = pageWidth;
    canvas.height = pageHeight;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, pageWidth, pageHeight);
    pages.push(canvas);
    return { canvas, ctx };
  };

  let { ctx } = createPage();
  let y = pad;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 96) {
      const next = createPage();
      ctx = next.ctx;
      ctx.fillStyle = '#14532d';
      ctx.fillRect(0, 0, pageWidth, 14);
      y = 58;
    }
  };

  // Top forest green header banner
  ctx.fillStyle = '#0e281b';
  ctx.fillRect(0, 0, pageWidth, 152);
  ctx.fillStyle = '#86efac';
  ctx.fillRect(0, 148, pageWidth, 6);

  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 36px ${fontStack}`;
  ctx.fillText(labels.brand, pad, 64);

  ctx.fillStyle = '#bbf7d0';
  ctx.font = `22px ${fontStack}`;
  ctx.fillText(labels.reportTitle, pad, 108);

  ctx.fillStyle = '#e2efe5';
  ctx.font = `18px ${fontStack}`;
  const dateMetric = `${labels.dateLabel}: ${options.formattedDate}`;
  ctx.fillText(dateMetric, pageWidth - pad - ctx.measureText(dateMetric).width, 64);

  y = 196;

  // Image + metadata summary row
  const img = await loadImageElement(record.previewDataUrl);
  const imgBoxW = 340;
  const imgBoxH = 250;

  if (img) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(pad, y, imgBoxW, imgBoxH, 16);
    ctx.clip();
    const scale = Math.max(imgBoxW / img.width, imgBoxH / img.height);
    const drawW = img.width * scale;
    const drawH = img.height * scale;
    ctx.drawImage(img, pad + (imgBoxW - drawW) / 2, y + (imgBoxH - drawH) / 2, drawW, drawH);
    ctx.restore();
    ctx.strokeStyle = '#dce5dd';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(pad, y, imgBoxW, imgBoxH, 16);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#f2f7f3';
    ctx.fillRect(pad, y, imgBoxW, imgBoxH);
  }

  const metaX = pad + imgBoxW + 36;
  const metaW = contentW - imgBoxW - 36;
  const metaRows: [string, string][] = [
    ...(options.farmerName && labels.farmerLabel ? [[labels.farmerLabel, options.farmerName] as [string, string]] : []),
    ...(options.locationText && labels.locationLabel ? [[labels.locationLabel, options.locationText] as [string, string]] : []),
    [labels.cropLabel, analysis.identifiedCrop || record.cropType],
    ...(options.growthStageText && labels.growthStageLabel ? [[labels.growthStageLabel, options.growthStageText] as [string, string]] : []),
    [labels.detectedIssueLabel, analysis.likelyProblem || '—'],
    [labels.plotLabel, record.zoneLabel],
    [labels.statusLabel, options.statusText],
    [labels.severityLabel, options.severityText],
    [labels.confidenceLabel, options.confidenceText],
  ];

  let my = y + 4;
  for (const [key, val] of metaRows) {
    ctx.fillStyle = '#53685c';
    ctx.font = `bold 16px ${fontStack}`;
    ctx.fillText(key, metaX, my + 14);
    ctx.fillStyle = '#0e281b';
    ctx.font = `18px ${fontStack}`;
    const valLines = wrapCanvasText(ctx, val, metaW - 210);
    ctx.fillText(valLines[0] || val, metaX + 210, my + 14);
    my += 29;
  }

  y += Math.max(imgBoxH, my - y) + 36;

  const drawSectionHeading = (title: string) => {
    ensureSpace(70);
    ctx.fillStyle = '#f2f7f3';
    ctx.fillRect(pad, y, contentW, 44);
    ctx.fillStyle = '#14532d';
    ctx.fillRect(pad, y, 8, 44);
    ctx.fillStyle = '#0e281b';
    ctx.font = `bold 22px ${fontStack}`;
    ctx.fillText(title, pad + 22, y + 30);
    y += 62;
  };

  const drawParagraph = (text: string, color = '#1e3528') => {
    if (!text) return;
    ctx.font = `20px ${fontStack}`;
    ctx.fillStyle = color;
    const lines = wrapCanvasText(ctx, text, contentW);
    for (const line of lines) {
      ensureSpace(34);
      ctx.fillText(line, pad, y);
      y += 30;
    }
    y += 14;
  };

  const drawBullets = (items: string[]) => {
    ctx.font = `20px ${fontStack}`;
    for (const item of items) {
      const lines = wrapCanvasText(ctx, item, contentW - 28);
      ensureSpace(Math.max(1, lines.length) * 30 + 8);
      ctx.fillStyle = '#15803d';
      ctx.beginPath();
      ctx.arc(pad + 8, y - 7, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1e3528';
      for (const line of lines) {
        ctx.fillText(line, pad + 24, y);
        y += 30;
      }
      y += 6;
    }
    y += 10;
  };

  // SECTION 1: Crop Health
  if (labels.section1CropTitle) {
    drawSectionHeading(labels.section1CropTitle);
  }
  if (analysis.summary) {
    if (!labels.section1CropTitle) drawSectionHeading(labels.summaryLabel);
    drawParagraph(analysis.summary);
  }

  const confirmed = analysis.confirmedObservations?.length
    ? analysis.confirmedObservations
    : analysis.visibleObservations || [];
  if (confirmed.length > 0) {
    drawSectionHeading(labels.confirmedSymptomsLabel);
    drawBullets(confirmed);
  }

  const causes =
    analysis.possibleCauses && analysis.possibleCauses.length > 0
      ? analysis.possibleCauses
      : (analysis.possiblePredictions || analysis.possibleSymptoms || []).map((p) =>
          p.likelihoodNote ? `${p.label}: ${p.likelihoodNote}` : p.label,
        );
  if (causes.length > 0) {
    drawSectionHeading(labels.possibleCausesLabel);
    drawBullets(causes);
  }

  const nextSteps =
    analysis.treatmentGuidance?.immediateSteps && analysis.treatmentGuidance.immediateSteps.length > 0
      ? analysis.treatmentGuidance.immediateSteps
      : analysis.suggestedInspectionSteps || [];
  if (nextSteps.length > 0) {
    drawSectionHeading(labels.recommendationsLabel);
    drawBullets(nextSteps);
  }

  // SECTION 2: Soil Health (when unified labels passed)
  if (labels.section2SoilTitle) {
    drawSectionHeading(labels.section2SoilTitle);
    drawBullets(buildSoilLines(record, options));
  }

  // SECTION 3: Water Management (when unified labels passed)
  if (labels.section3WaterTitle) {
    drawSectionHeading(labels.section3WaterTitle);
    drawBullets(buildWaterLines(record, options));
  }

  // FINAL SUMMARY
  if (labels.finalSummaryTitle) {
    drawSectionHeading(labels.finalSummaryTitle);
    if (options.expertVerificationText && labels.expertVerificationLabel) {
      drawParagraph(`${labels.expertVerificationLabel}: ${options.expertVerificationText}`, '#5c4b14');
    }
    if (options.priorityActions && options.priorityActions.length > 0) {
      drawBullets(options.priorityActions);
    }
  }

  if (analysis.uncertainty) {
    drawSectionHeading(labels.uncertaintyLabel);
    drawParagraph(analysis.uncertainty, '#5c4b14');
  }

  if (analysis.disclaimer) {
    drawSectionHeading(labels.disclaimerLabel);
    drawParagraph(analysis.disclaimer, '#53685c');
  }

  // Stamp footers
  pages.forEach((canvas, idx) => {
    const pCtx = canvas.getContext('2d')!;
    pCtx.strokeStyle = '#dce5dd';
    pCtx.lineWidth = 1;
    pCtx.beginPath();
    pCtx.moveTo(pad, pageHeight - 62);
    pCtx.lineTo(pageWidth - pad, pageHeight - 62);
    pCtx.stroke();

    pCtx.fillStyle = '#53685c';
    pCtx.font = `16px ${fontStack}`;
    pCtx.fillText(labels.footerNote, pad, pageHeight - 32);
    const pgLabel = `${idx + 1} / ${pages.length}`;
    pCtx.fillText(pgLabel, pageWidth - pad - pCtx.measureText(pgLabel).width, pageHeight - 32);
  });

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  pages.forEach((canvas, idx) => {
    if (idx > 0) doc.addPage();
    const imgData = canvas.toDataURL('image/jpeg', 0.92);
    doc.addImage(imgData, 'JPEG', 0, 0, 210, 297);
  });

  doc.save(fileName);
}

async function generateLatinVectorPdf(
  record: AnalyzedPhotoRecord,
  options: PdfReportOptions,
  fileName: string,
): Promise<void> {
  const { labels } = options;
  const { analysis } = record;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = 210;
  const pageH = 297;
  const pad = 14;
  const contentW = pageW - pad * 2;

  // Header
  doc.setFillColor(14, 40, 27);
  doc.rect(0, 0, pageW, 28, 'F');
  doc.setFillColor(134, 239, 172);
  doc.rect(0, 27, pageW, 1.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(labels.brand, pad, 12.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(187, 247, 208);
  doc.text(labels.reportTitle, pad, 20.5);

  doc.setTextColor(226, 239, 229);
  doc.setFontSize(8.5);
  doc.text(`${labels.dateLabel}: ${options.formattedDate}`, pageW - pad, 12.5, {
    align: 'right',
  });

  let y = 36;

  // Crop image thumbnail
  const img = await loadImageElement(record.previewDataUrl);
  const imgW = 58;
  const imgH = 44;

  if (img) {
    try {
      const c = document.createElement('canvas');
      c.width = 580;
      c.height = 440;
      const cx = c.getContext('2d')!;
      const scale = Math.max(c.width / img.width, c.height / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      cx.drawImage(img, (c.width - dw) / 2, (c.height - dh) / 2, dw, dh);
      doc.addImage(c.toDataURL('image/jpeg', 0.9), 'JPEG', pad, y, imgW, imgH);
      doc.setDrawColor(220, 229, 221);
      doc.rect(pad, y, imgW, imgH, 'S');
    } catch {
      doc.setFillColor(242, 247, 243);
      doc.rect(pad, y, imgW, imgH, 'F');
    }
  } else {
    doc.setFillColor(242, 247, 243);
    doc.rect(pad, y, imgW, imgH, 'F');
  }

  const metaX = pad + imgW + 8;
  const metaRows: [string, string][] = [
    ...(options.farmerName && labels.farmerLabel ? [[labels.farmerLabel, options.farmerName] as [string, string]] : []),
    ...(options.locationText && labels.locationLabel ? [[labels.locationLabel, options.locationText] as [string, string]] : []),
    [labels.cropLabel, analysis.identifiedCrop || record.cropType],
    ...(options.growthStageText && labels.growthStageLabel ? [[labels.growthStageLabel, options.growthStageText] as [string, string]] : []),
    [labels.detectedIssueLabel, analysis.likelyProblem || '—'],
    [labels.plotLabel, record.zoneLabel],
    [labels.statusLabel, options.statusText],
    [labels.severityLabel, options.severityText],
    [labels.confidenceLabel, options.confidenceText],
  ];

  let my = y + 3.5;
  for (const [k, v] of metaRows) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(83, 104, 92);
    doc.text(k, metaX, my);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(14, 40, 27);
    const valClip = doc.splitTextToSize(v, contentW - imgW - 44)[0] || v;
    doc.text(valClip, metaX + 36, my);
    my += 5.1;
  }

  y += Math.max(imgH, my - y) + 8;

  const ensurePage = (needed: number) => {
    if (y + needed > pageH - 20) {
      doc.addPage();
      doc.setFillColor(20, 83, 45);
      doc.rect(0, 0, pageW, 4, 'F');
      y = 14;
    }
  };

  const addSection = (title: string) => {
    ensurePage(14);
    doc.setFillColor(242, 247, 243);
    doc.rect(pad, y, contentW, 7.5, 'F');
    doc.setFillColor(20, 83, 45);
    doc.rect(pad, y, 2, 7.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(14, 40, 27);
    doc.text(title, pad + 4.5, y + 5.2);
    y += 11.5;
  };

  const addParagraph = (text: string, color: [number, number, number] = [30, 53, 40]) => {
    if (!text) return;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(color[0], color[1], color[2]);
    const lines = doc.splitTextToSize(text, contentW) as string[];
    for (const line of lines) {
      ensurePage(6);
      doc.text(line, pad, y);
      y += 4.6;
    }
    y += 3.5;
  };

  const addBullets = (items: string[]) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    for (const item of items) {
      const lines = doc.splitTextToSize(item, contentW - 6) as string[];
      ensurePage(lines.length * 4.6 + 2);
      doc.setFillColor(21, 128, 61);
      doc.circle(pad + 1.5, y - 1.2, 0.9, 'F');
      doc.setTextColor(30, 53, 40);
      for (const line of lines) {
        doc.text(line, pad + 5, y);
        y += 4.6;
      }
      y += 1.4;
    }
    y += 3;
  };

  // SECTION 1: Crop Health
  if (labels.section1CropTitle) {
    addSection(labels.section1CropTitle);
  }
  if (analysis.summary) {
    if (!labels.section1CropTitle) addSection(labels.summaryLabel);
    addParagraph(analysis.summary);
  }

  const confirmed = analysis.confirmedObservations?.length
    ? analysis.confirmedObservations
    : analysis.visibleObservations || [];
  if (confirmed.length > 0) {
    addSection(labels.confirmedSymptomsLabel);
    addBullets(confirmed);
  }

  const causes =
    analysis.possibleCauses && analysis.possibleCauses.length > 0
      ? analysis.possibleCauses
      : (analysis.possiblePredictions || analysis.possibleSymptoms || []).map((p) =>
          p.likelihoodNote ? `${p.label}: ${p.likelihoodNote}` : p.label,
        );
  if (causes.length > 0) {
    addSection(labels.possibleCausesLabel);
    addBullets(causes);
  }

  const nextSteps =
    analysis.treatmentGuidance?.immediateSteps && analysis.treatmentGuidance.immediateSteps.length > 0
      ? analysis.treatmentGuidance.immediateSteps
      : analysis.suggestedInspectionSteps || [];
  if (nextSteps.length > 0) {
    addSection(labels.recommendationsLabel);
    addBullets(nextSteps);
  }

  // SECTION 2: Soil Health
  if (labels.section2SoilTitle) {
    addSection(labels.section2SoilTitle);
    addBullets(buildSoilLines(record, options));
  }

  // SECTION 3: Water Management
  if (labels.section3WaterTitle) {
    addSection(labels.section3WaterTitle);
    addBullets(buildWaterLines(record, options));
  }

  // FINAL SUMMARY
  if (labels.finalSummaryTitle) {
    addSection(labels.finalSummaryTitle);
    if (options.expertVerificationText && labels.expertVerificationLabel) {
      addParagraph(`${labels.expertVerificationLabel}: ${options.expertVerificationText}`, [92, 75, 20]);
    }
    if (options.priorityActions && options.priorityActions.length > 0) {
      addBullets(options.priorityActions);
    }
  }

  if (analysis.uncertainty) {
    addSection(labels.uncertaintyLabel);
    addParagraph(analysis.uncertainty, [92, 75, 20]);
  }

  if (analysis.disclaimer) {
    addSection(labels.disclaimerLabel);
    addParagraph(analysis.disclaimer, [83, 104, 92]);
  }

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(220, 229, 221);
    doc.line(pad, pageH - 13, pageW - pad, pageH - 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(83, 104, 92);
    doc.text(labels.footerNote, pad, pageH - 8);
    doc.text(`${p} / ${totalPages}`, pageW - pad, pageH - 8, { align: 'right' });
  }

  doc.save(fileName);
}

/**
 * Generates and downloads a branded FieldVision AI PDF crop / complete farm report.
 * Automatically uses high-DPI Canvas rendering for Indic/Unicode scripts (e.g., Telugu)
 * so every character renders crisply without missing-glyph boxes.
 */
export async function downloadAnalysisPdf(
  record: AnalyzedPhotoRecord,
  options: PdfReportOptions,
): Promise<void> {
  const safeCrop = (record.analysis.identifiedCrop || record.cropType || 'crop')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .toLowerCase()
    .slice(0, 24);
  const dateStamp = (record.uploadedAt || new Date().toISOString()).slice(0, 10);
  const fileName = `fieldvision-complete-report-${safeCrop || 'farm'}-${dateStamp}.pdf`;

  const soilLines = options.labels.section2SoilTitle ? buildSoilLines(record, options) : [];
  const waterLines = options.labels.section3WaterTitle ? buildWaterLines(record, options) : [];

  const combinedText = [
    options.labels.reportTitle,
    options.labels.cropLabel,
    options.labels.section1CropTitle || '',
    options.labels.section2SoilTitle || '',
    options.labels.section3WaterTitle || '',
    options.labels.finalSummaryTitle || '',
    options.farmerName || '',
    options.locationText || '',
    options.statusText,
    options.severityText,
    options.confidenceText,
    record.zoneLabel,
    record.analysis.identifiedCrop,
    record.analysis.likelyProblem,
    record.analysis.summary,
    ...(record.analysis.confirmedObservations || []),
    ...(record.analysis.possibleCauses || []),
    ...(record.analysis.preventiveMeasures || []),
    ...(record.analysis.suggestedInspectionSteps || []),
    ...soilLines,
    ...waterLines,
    ...(options.priorityActions || []),
  ].join(' ');

  if (hasNonLatinText(combinedText)) {
    await generateUnicodeCanvasPdf(record, options, fileName);
  } else {
    await generateLatinVectorPdf(record, options, fileName);
  }
}
