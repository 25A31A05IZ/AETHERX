import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Droplets,
  ExternalLink,
  FileDown,
  Languages,
  Leaf,
  Loader2,
  MapPin,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sprout,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  AnalyzedPhotoRecord,
  ConfidenceLevel,
  CropGrowthStage,
  CropType,
  FarmProfile,
  FarmerProfile,
  FieldLocation,
  PageId,
  PhotoAnalysisResult,
  ProblemCategory,
  SeverityLevel,
  SoilAnalysisRecord,
  TreatmentGuidance,
  WaterManagementRecord,
} from '../types/fieldvision';
import { DEMO_FARM_ASSETS } from '../data/demoData';
import { useLanguage } from '../contexts/LanguageContext';
import { useSettings } from '../contexts/SettingsContext';
import { downloadAnalysisPdf } from '../utils/pdfReport';
import type { SpeechController } from '../utils/speechPlayer';
import { AudioGuideButton } from '../components/AudioGuideButton';
import { CropHealthDetailsPanel } from '../components/CropHealthDetailsPanel';
import { CropHealthStatusBar } from '../components/CropHealthStatusBar';
import { CropSelectDropdown } from '../components/CropSelectDropdown';
import { findCropByName, isOtherOrUnknownCrop } from '../data/crops';
import { getCropHealthStatusMeta } from '../utils/cropHealthStatus';
import {
  ImagePrepError,
  prepareCropImageForUpload,
  readBlobAsDataUrlWithTimeout,
} from '../utils/imageProcessor';

interface CropPhotoAnalysisPageProps {
  farm: FarmProfile;
  farmerProfile: FarmerProfile | null;
  fieldLocation: FieldLocation | null;
  onOpenLocationModal: () => void;
  selectedZoneId: string;
  onSelectZone: (zoneId: string, goToPage?: PageId) => void;
  photos: AnalyzedPhotoRecord[];
  onAddAnalyzedPhoto: (record: AnalyzedPhotoRecord) => void;
  onUpdatePhotoTreatment: (photoId: string, guidance: TreatmentGuidance) => void;
  onUpdatePhotoAnalysis: (
    photoId: string,
    analysis: PhotoAnalysisResult,
    languageCode: string,
  ) => void;
  onUpdatePhotoSoil?: (photoId: string, soil: SoilAnalysisRecord) => void;
  onUpdatePhotoWater?: (photoId: string, water: WaterManagementRecord) => void;
  onDeletePhoto: (id: string) => void;
  speech: SpeechController;
}

const ANALYZE_TIMEOUT_MS = 80000;
const TREATMENT_TIMEOUT_MS = 35000;
const SAMPLE_FETCH_TIMEOUT_MS = 10000;

type PhotoUploadStatus =
  | 'idle'
  | 'selected'
  | 'uploading'
  | 'analyzing'
  | 'completed'
  | 'failed'
  | 'unavailable';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const MAX_MULTI_PHOTOS = 10;

interface PendingUpload {
  id: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  originalSizeBytes?: number;
  wasCompressed?: boolean;
  dataUrl: string;
  isSampleAsset: boolean;
}

function makeUploadId(): string {
  return `upl-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function CropPhotoAnalysisPage({
  farm,
  farmerProfile,
  fieldLocation,
  onOpenLocationModal,
  selectedZoneId,
  onSelectZone,
  photos,
  onAddAnalyzedPhoto,
  onUpdatePhotoTreatment,
  onUpdatePhotoAnalysis,
  onDeletePhoto,
  speech,
}: CropPhotoAnalysisPageProps) {
  const { language, t, translatePlotName, translateCropName, translateAnalysisRecord } = useLanguage();
  const { formatDateTime } = useSettings();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const replaceTargetIdRef = useRef<string | null>(null);
  const analyzeAbortRef = useRef<AbortController | null>(null);
  const analyzeInFlightRef = useRef<boolean>(false);
  const userCancelledRef = useRef<boolean>(false);
  const stageTimerRef = useRef<number | null>(null);
  const treatmentAbortRef = useRef<AbortController | null>(null);
  const sampleAbortRef = useRef<AbortController | null>(null);

  const [pendingList, setPendingList] = useState<PendingUpload[]>([]);
  const pendingListRef = useRef<PendingUpload[]>([]);
  pendingListRef.current = pendingList;
  const [analyzingTargetId, setAnalyzingTargetId] = useState<string | null>(null);
  const [lastAnalyzeMode, setLastAnalyzeMode] = useState<'all' | string>('all');
  const [uploadErrors, setUploadErrors] = useState<string[]>([]);
  const [cropType, setCropType] = useState<CropType>(
    farm.zones.find((z) => z.id === selectedZoneId)?.crop ?? 'Paddy (Rice)',
  );
  const [confirmedCropByRecord, setConfirmedCropByRecord] = useState<Record<string, string>>({});
  const [isDragging, setIsDragging] = useState(false);
  const [isPreparing, setIsPreparing] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<PhotoUploadStatus>('idle');
  const [isTranslatingReport, setIsTranslatingReport] = useState(false);
  const [reportTranslateError, setReportTranslateError] = useState(false);
  const [detailsRecord, setDetailsRecord] = useState<AnalyzedPhotoRecord | null>(null);
  const autoTranslateAttemptedRef = useRef<Set<string>>(new Set());
  const [isLoadingTreatment, setIsLoadingTreatment] = useState(false);
  const [treatmentError, setTreatmentError] = useState<string | null>(null);
  const [loadingSample, setLoadingSample] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfNotice, setPdfNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [activeRecordId, setActiveRecordId] = useState<string | null>(
    photos[0]?.id ?? null,
  );
  const [growthStage, setGrowthStage] = useState<CropGrowthStage>('vegetative');

  const isAnalyzing = uploadStatus === 'uploading' || uploadStatus === 'analyzing';

  const clearStageTimer = () => {
    if (stageTimerRef.current !== null) {
      window.clearTimeout(stageTimerRef.current);
      stageTimerRef.current = null;
    }
  };

  // Abort any pending network requests cleanly on unmount
  useEffect(() => {
    return () => {
      clearStageTimer();
      analyzeAbortRef.current?.abort();
      treatmentAbortRef.current?.abort();
      sampleAbortRef.current?.abort();
    };
  }, []);

  const selectedZone =
    farm.zones.find((z) => z.id === selectedZoneId) ?? farm.zones[0];

  const displayedRecord =
    photos.find((p) => p.id === activeRecordId) ?? photos[0] ?? null;

  const confLabel = (lvl?: ConfidenceLevel) => {
    if (lvl === 'high') return t('confHigh');
    if (lvl === 'medium') return t('confMedium');
    return t('confLow');
  };

  const sevLabel = (lvl?: SeverityLevel) => {
    if (lvl === 'high') return t('sevHigh');
    if (lvl === 'medium') return t('sevMedium');
    if (lvl === 'low') return t('sevLow');
    return t('sevNone');
  };

  const probLabel = (cat?: ProblemCategory) => {
    switch (cat) {
      case 'none':
        return t('probNone');
      case 'disease':
        return t('probDisease');
      case 'pest':
        return t('probPest');
      case 'nutrient_deficiency':
        return t('probNutrient');
      case 'environmental_stress':
        return t('probStress');
      default:
        return t('probUnclear');
    }
  };

  const handleZoneChange = (zoneId: string) => {
    onSelectZone(zoneId);
    const z = farm.zones.find((zone) => zone.id === zoneId);
    if (z) setCropType(z.crop);
  };

  const cancelActiveAnalysis = (keepPhotos = true) => {
    clearStageTimer();
    if (analyzeAbortRef.current) {
      userCancelledRef.current = true;
      analyzeAbortRef.current.abort();
      analyzeAbortRef.current = null;
    }
    analyzeInFlightRef.current = false;
    setAnalyzingTargetId(null);
    if (keepPhotos && pendingListRef.current.length > 0) {
      setUploadStatus('selected');
      setErrorMsg(t('photoErrorCancelled'));
    } else {
      setPendingList([]);
      setUploadErrors([]);
      setUploadStatus('idle');
      setErrorMsg(null);
    }
  };

  const describePrepError = (err: unknown): string => {
    if (err instanceof ImagePrepError) {
      if (err.code === 'INVALID_TYPE') return t('photoErrorType');
      if (err.code === 'EMPTY_FILE') return t('photoErrorEmpty');
      if (err.code === 'TOO_LARGE') return t('photoErrorSize');
    }
    return t('photoErrorRead');
  };

  const acceptFiles = async (filesInput: FileList | File[]) => {
    const incoming = Array.from(filesInput);
    if (incoming.length === 0) return;

    setErrorMsg(null);
    setTreatmentError(null);
    setUploadErrors([]);

    const currentCount = pendingListRef.current.length;
    const availableSlots = Math.max(0, MAX_MULTI_PHOTOS - currentCount);
    const errors: string[] = [];

    if (availableSlots <= 0) {
      setUploadErrors([t('multiLimitReached')]);
      return;
    }

    const toProcess = incoming.slice(0, availableSlots);
    if (incoming.length > availableSlots) {
      errors.push(t('multiLimitReached'));
    }

    setIsPreparing(true);
    try {
      const settled = await Promise.allSettled(
        toProcess.map(async (file) => {
          const prepared = await prepareCropImageForUpload(file);
          return {
            id: makeUploadId(),
            fileName: prepared.fileName,
            mimeType: prepared.mimeType,
            fileSizeBytes: prepared.fileSizeBytes,
            originalSizeBytes: prepared.originalSizeBytes,
            wasCompressed: prepared.wasCompressed,
            dataUrl: prepared.dataUrl,
            isSampleAsset: false,
          } satisfies PendingUpload;
        }),
      );

      const validNew: PendingUpload[] = [];
      settled.forEach((item, idx) => {
        if (item.status === 'fulfilled') {
          validNew.push(item.value);
        } else {
          const badFileName = toProcess[idx]?.name || `${t('multiPhotoLabel')} ${idx + 1}`;
          errors.push(`${badFileName}: ${describePrepError(item.reason)}`);
        }
      });

      if (validNew.length > 0) {
        setPendingList((prev) => [...prev, ...validNew].slice(0, MAX_MULTI_PHOTOS));
        if (!analyzeInFlightRef.current) {
          setUploadStatus('selected');
        }
      } else if (pendingListRef.current.length === 0 && !analyzeInFlightRef.current) {
        setUploadStatus('failed');
      }

      if (errors.length > 0) {
        setUploadErrors(errors);
      }
    } finally {
      setIsPreparing(false);
    }
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files ? Array.from(e.target.files) : [];
    // Reset input value so selecting the exact same file again triggers onChange
    e.target.value = '';
    if (selected.length > 0) {
      void acceptFiles(selected);
    }
  };

  const triggerReplacePhoto = (itemId: string) => {
    replaceTargetIdRef.current = itemId;
    replaceInputRef.current?.click();
  };

  const handleReplaceChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetId = replaceTargetIdRef.current;
    replaceTargetIdRef.current = null;
    e.target.value = '';
    if (!file || !targetId) return;

    setErrorMsg(null);
    setUploadErrors([]);
    setIsPreparing(true);
    try {
      const prepared = await prepareCropImageForUpload(file);
      setPendingList((prev) =>
        prev.map((item) =>
          item.id === targetId
            ? {
                id: item.id,
                fileName: prepared.fileName,
                mimeType: prepared.mimeType,
                fileSizeBytes: prepared.fileSizeBytes,
                originalSizeBytes: prepared.originalSizeBytes,
                wasCompressed: prepared.wasCompressed,
                dataUrl: prepared.dataUrl,
                isSampleAsset: false,
              }
            : item,
        ),
      );
      if (!analyzeInFlightRef.current) {
        setUploadStatus('selected');
      }
    } catch (err) {
      setUploadErrors([`${file.name}: ${describePrepError(err)}`]);
    } finally {
      setIsPreparing(false);
    }
  };

  const handleRemoveItem = (itemId: string) => {
    setUploadErrors([]);
    setPendingList((prev) => {
      const next = prev.filter((item) => item.id !== itemId);
      if (next.length === 0 && !analyzeInFlightRef.current) {
        setUploadStatus('idle');
        setErrorMsg(null);
      }
      return next;
    });
  };

  const handleClearAll = () => {
    cancelActiveAnalysis(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const droppedFiles = e.dataTransfer.files ? Array.from(e.dataTransfer.files) : [];
    if (droppedFiles.length > 0) {
      void acceptFiles(droppedFiles);
    }
  };

  const loadSamplePhoto = async (
    assetPath: string,
    fileName: string,
    suggestedCrop: CropType,
  ) => {
    if (loadingSample) return;
    setErrorMsg(null);
    setTreatmentError(null);
    setUploadErrors([]);

    if (pendingListRef.current.length >= MAX_MULTI_PHOTOS) {
      setUploadErrors([t('multiLimitReached')]);
      return;
    }

    setLoadingSample(true);

    const controller = new AbortController();
    sampleAbortRef.current = controller;
    const timer = window.setTimeout(() => controller.abort(), SAMPLE_FETCH_TIMEOUT_MS);

    try {
      const res = await fetch(assetPath, { signal: controller.signal });
      if (!res.ok) throw new Error('sample_error');
      const blob = await res.blob();
      const dataUrl = await readBlobAsDataUrlWithTimeout(blob, SAMPLE_FETCH_TIMEOUT_MS);
      const nextItem: PendingUpload = {
        id: makeUploadId(),
        fileName,
        mimeType: 'image/jpeg',
        fileSizeBytes: blob.size,
        originalSizeBytes: blob.size,
        wasCompressed: false,
        dataUrl,
        isSampleAsset: true,
      };
      setPendingList((prev) => {
        if (prev.length >= MAX_MULTI_PHOTOS) return prev;
        return [...prev, nextItem];
      });
      if (pendingListRef.current.length === 0) {
        setCropType(suggestedCrop);
      }
      if (!analyzeInFlightRef.current) {
        setUploadStatus('selected');
      }
    } catch {
      setUploadStatus(pendingListRef.current.length > 0 ? 'selected' : 'failed');
      setErrorMsg(t('photoErrorSample'));
    } finally {
      window.clearTimeout(timer);
      if (sampleAbortRef.current === controller) {
        sampleAbortRef.current = null;
      }
      setLoadingSample(false);
    }
  };

  const fetchTreatmentGuidance = async (record: AnalyzedPhotoRecord) => {
    setTreatmentError(null);
    setIsLoadingTreatment(true);
    treatmentAbortRef.current?.abort();
    const controller = new AbortController();
    treatmentAbortRef.current = controller;
    const timer = window.setTimeout(() => controller.abort(), TREATMENT_TIMEOUT_MS);

    try {
      const symptomsSummary = [
        record.analysis.summary,
        ...(record.analysis.confirmedObservations ?? record.analysis.visibleObservations ?? []).slice(0, 3),
      ].join(' ');
      const res = await fetch('/api/treatment-guidance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          cropName: record.analysis.identifiedCrop || record.cropType,
          likelyProblem: record.analysis.likelyProblem || record.analysis.summary,
          problemType: record.analysis.problemType || 'unclear',
          severity: record.analysis.severity || 'low',
          symptomsSummary,
          state: farmerProfile?.state || 'Andhra Pradesh',
          targetLanguage: language.englishName,
          targetNativeName: language.nativeName,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        guidance?: TreatmentGuidance;
        error?: string;
      } | null;
      if (!res.ok || !data?.guidance) {
        throw new Error('treatment_failed');
      }
      onUpdatePhotoTreatment(record.id, data.guidance);
    } catch {
      setTreatmentError(t('treatmentErrorMsg'));
    } finally {
      window.clearTimeout(timer);
      if (treatmentAbortRef.current === controller) {
        treatmentAbortRef.current = null;
      }
      setIsLoadingTreatment(false);
    }
  };

  const handleAnalyzeTargets = async (targets: PendingUpload[], mode: 'all' | string) => {
    if (targets.length === 0 || analyzeInFlightRef.current) return;

    if (targets.length > MAX_MULTI_PHOTOS) {
      setUploadStatus('failed');
      setErrorMsg(t('multiTooManyErr'));
      return;
    }

    analyzeInFlightRef.current = true;
    setAnalyzingTargetId(mode);
    setLastAnalyzeMode(mode);
    userCancelledRef.current = false;
    setErrorMsg(null);
    setTreatmentError(null);
    setUploadStatus('uploading');

    const controller = new AbortController();
    analyzeAbortRef.current = controller;
    let timedOut = false;

    const timeoutTimer = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, targets.length > 1 ? ANALYZE_TIMEOUT_MS + 15000 : ANALYZE_TIMEOUT_MS);

    // Move cleanly from Uploading -> Analyzing once payload dispatch begins
    clearStageTimer();
    stageTimerRef.current = window.setTimeout(() => {
      if (analyzeInFlightRef.current && !controller.signal.aborted) {
        setUploadStatus('analyzing');
      }
    }, 350);

    const primaryTarget = targets[0];

    try {
      const response = await fetch('/api/analyze-photo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify(
          targets.length > 1
            ? {
                images: targets.map((item) => ({
                  mimeType: item.mimeType,
                  imageBase64: item.dataUrl,
                  fileName: item.fileName,
                })),
                cropType,
                zoneLabel: selectedZone.name,
                targetLanguage: language.englishName,
                targetNativeName: language.nativeName,
              }
            : {
                mimeType: primaryTarget.mimeType,
                imageBase64: primaryTarget.dataUrl,
                fileName: primaryTarget.fileName,
                cropType,
                zoneLabel: selectedZone.name,
                targetLanguage: language.englishName,
                targetNativeName: language.nativeName,
              },
        ),
      });

      if (analyzeInFlightRef.current && !controller.signal.aborted) {
        setUploadStatus('analyzing');
      }

      const payload = (await response.json().catch(() => null)) as
        | { result?: PhotoAnalysisResult; error?: string; code?: string }
        | null;

      if (!response.ok || !payload?.result) {
        const code = payload?.code || '';
        const serverErr = payload?.error?.trim();
        const isUnavailable =
          code === 'SERVICE_BUSY' ||
          code === 'API_KEY_MISSING' ||
          code === 'RATE_LIMITED' ||
          response.status === 503 ||
          response.status === 429;
        setUploadStatus(isUnavailable ? 'unavailable' : 'failed');

        if (code === 'RATE_LIMITED' || response.status === 429) {
          setErrorMsg(serverErr || t('photoErrorRateLimit'));
        } else if (code === 'SERVICE_BUSY' || response.status === 503) {
          setErrorMsg(
            code === 'API_KEY_MISSING'
              ? serverErr || t('photoErrorApiKey')
              : serverErr || t('photoErrorServiceBusy'),
          );
        } else if (code === 'API_KEY_MISSING') {
          setErrorMsg(serverErr || t('photoErrorApiKey'));
        } else if (code === 'UPSTREAM_AUTH') {
          setErrorMsg(serverErr || t('photoErrorAuth'));
        } else if (code === 'TIMEOUT' || response.status === 504) {
          setErrorMsg(serverErr || t('photoErrorTimeout'));
        } else if (code === 'PARSE_ERROR') {
          setErrorMsg(serverErr || t('photoErrorParse'));
        } else if (code === 'EMPTY_RESPONSE') {
          setErrorMsg(serverErr || t('photoErrorEmptyResp'));
        } else if (code === 'IMAGE_TOO_LARGE' || response.status === 413) {
          setErrorMsg(serverErr || t('photoErrorSize'));
        } else if (
          code === 'INVALID_MIME' ||
          code === 'INVALID_IMAGE_HEADER' ||
          code === 'INVALID_BASE64'
        ) {
          setErrorMsg(serverErr || t('photoErrorType'));
        } else if (code === 'EMPTY_IMAGE') {
          setErrorMsg(serverErr || t('photoErrorEmpty'));
        } else if (serverErr) {
          setErrorMsg(serverErr);
        } else {
          setErrorMsg(`${t('photoStatusFailed')} (HTTP ${response.status}).`);
        }
        return;
      }

      const result: PhotoAnalysisResult = {
        ...payload.result,
        languageCode: language.code,
      };
      const totalBytes = targets.reduce((sum, item) => sum + item.fileSizeBytes, 0);
      const isCombined = targets.length > 1;
      const record: AnalyzedPhotoRecord = {
        id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        fileName: isCombined
          ? `${primaryTarget.fileName} (+${targets.length - 1})`
          : primaryTarget.fileName,
        mimeType: primaryTarget.mimeType,
        fileSizeBytes: totalBytes,
        previewDataUrl: primaryTarget.dataUrl,
        photoCount: targets.length,
        sourceFileNames: targets.map((item) => item.fileName),
        additionalImages: isCombined
          ? targets.slice(1).map((item) => item.dataUrl)
          : undefined,
        zoneId: selectedZone.id,
        zoneLabel: selectedZone.name,
        cropType,
        growthStage,
        uploadedAt: new Date().toISOString(),
        isSampleAsset: targets.every((item) => item.isSampleAsset),
        analysisLanguageCode: language.code,
        location: fieldLocation
          ? {
              latitude: fieldLocation.latitude,
              longitude: fieldLocation.longitude,
              accuracyMeters: fieldLocation.accuracyMeters,
              village: fieldLocation.village,
              mandal: fieldLocation.mandal,
              district: fieldLocation.district,
              state: fieldLocation.state,
              source: fieldLocation.source === 'gps' ? 'gps' : 'manual',
              capturedAt: new Date().toISOString(),
            }
          : undefined,
        analysis: result,
      };

      onAddAnalyzedPhoto(record);
      setActiveRecordId(record.id);
      setUploadStatus('completed');
    } catch (err) {
      if (userCancelledRef.current) {
        setUploadStatus(pendingListRef.current.length > 0 ? 'selected' : 'idle');
        setErrorMsg(t('photoErrorCancelled'));
      } else if (timedOut) {
        setUploadStatus('failed');
        setErrorMsg(t('photoErrorTimeout'));
      } else if (err instanceof TypeError) {
        setUploadStatus('failed');
        setErrorMsg(t('photoErrorNetwork'));
      } else {
        setUploadStatus('failed');
        const reason = err instanceof Error && err.message ? err.message : '';
        setErrorMsg(reason ? `${t('photoStatusFailed')}: ${reason}` : t('photoErrorApi'));
      }
    } finally {
      window.clearTimeout(timeoutTimer);
      clearStageTimer();
      if (analyzeAbortRef.current === controller) {
        analyzeAbortRef.current = null;
      }
      analyzeInFlightRef.current = false;
      setAnalyzingTargetId(null);
      userCancelledRef.current = false;
    }
  };

  const handleAnalyzeAll = () => {
    void handleAnalyzeTargets(pendingListRef.current, 'all');
  };

  const handleTranslateReport = async (record: AnalyzedPhotoRecord) => {
    setIsTranslatingReport(true);
    setReportTranslateError(false);
    try {
      const translated = await translateAnalysisRecord(record);
      onUpdatePhotoAnalysis(
        record.id,
        {
          ...translated,
          languageCode: language.code,
        },
        language.code,
      );
    } catch {
      setReportTranslateError(true);
    } finally {
      setIsTranslatingReport(false);
    }
  };

  const displayedHasNonLatin = Boolean(
    displayedRecord &&
      /[^\u0000-\u024F\u2000-\u206F\u00B0]/.test(
        [
          displayedRecord.analysis.summary,
          displayedRecord.analysis.likelyProblem,
          displayedRecord.analysis.identifiedCrop,
        ].join(' '),
      ),
  );

  const reportNeedsTranslation = Boolean(
    displayedRecord &&
      ((displayedRecord.analysisLanguageCode &&
        displayedRecord.analysisLanguageCode !== language.code) ||
        (language.code === 'en' && displayedHasNonLatin) ||
        (!displayedRecord.analysisLanguageCode && language.code !== 'en' && !displayedHasNonLatin)),
  );

  // Automatically translate the displayed report when switching UI language
  useEffect(() => {
    if (!displayedRecord || !reportNeedsTranslation) {
      setReportTranslateError(false);
      return;
    }
    const attemptKey = `${displayedRecord.id}::${language.code}::${displayedRecord.analysis.analyzedAt}`;
    if (autoTranslateAttemptedRef.current.has(attemptKey) || isTranslatingReport) {
      return;
    }
    autoTranslateAttemptedRef.current.add(attemptKey);
    void handleTranslateReport(displayedRecord);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [displayedRecord?.id, displayedRecord?.analysisLanguageCode, language.code]);

  const confirmedList =
    displayedRecord?.analysis.confirmedObservations ??
    displayedRecord?.analysis.visibleObservations ??
    [];
  const predictedList =
    displayedRecord?.analysis.possiblePredictions ??
    displayedRecord?.analysis.possibleSymptoms ??
    [];
  const tx = displayedRecord?.analysis.treatmentGuidance;

  const buildTreatmentSpeechText = (record: AnalyzedPhotoRecord): string => {
    const g = record.analysis.treatmentGuidance;
    if (!g) return record.analysis.summary;
    return [
      t('nextStepsTitle'),
      record.analysis.identifiedCrop,
      record.analysis.likelyProblem,
      g.whyRecommended,
      ...g.immediateSteps.slice(0, 3),
      ...g.ipmOptions.slice(0, 2),
      g.safetyWarning,
    ]
      .filter(Boolean)
      .join('. ');
  };

  return (
    <div className="space-y-6">
      {/* Audio instructions strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-[#f0f7f2] border border-[#cde0d1] px-4 py-3.5 text-sm text-[#1e3d2b]">
        <p className="leading-relaxed">{t('uploadHelp')}</p>
        <AudioGuideButton
          id="guide-photo"
          text={t('guidePhoto')}
          speech={speech}
          size="sm"
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Upload & Capture Column */}
        <section className="xl:col-span-5 space-y-5">
          <div className="bg-white border border-[#dde5de] rounded-xl p-5 space-y-5">
            <h2 className="font-display text-lg font-semibold text-[#0e281b]">
              {t('uploadTitle')}
            </h2>

            {/* Plot, Crop & Growth Stage Assignment */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1 text-xs font-medium text-[#41574b]">
                <span>{t('selectPlotLabel')}</span>
                <select
                  value={selectedZone.id}
                  onChange={(e) => handleZoneChange(e.target.value)}
                  className="w-full rounded-lg border border-[#c8d8cb] bg-white px-3 py-2.5 text-sm text-[#0e281b] focus:outline-none focus:ring-2 focus:ring-[#166534]"
                >
                  {farm.zones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {translatePlotName(z.id, z.name)}
                    </option>
                  ))}
                </select>
              </label>

              <div className="space-y-1 text-xs font-medium text-[#41574b]">
                <span>{t('selectCropLabel')}</span>
                <CropSelectDropdown
                  value={cropType}
                  onChange={setCropType}
                  ariaLabel={t('selectCropLabel')}
                />
              </div>
              {isOtherOrUnknownCrop(cropType) && (
                <div className="sm:col-span-2 rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-[11px] text-amber-900 flex items-start gap-2">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
                  <span>{t('cropUnsupportedNote')}</span>
                </div>
              )}

              <label className="block space-y-1 text-xs font-medium text-[#41574b] sm:col-span-2">
                <span>{t('unifiedGrowthStageLabel')}</span>
                <select
                  value={growthStage}
                  onChange={(e) => setGrowthStage(e.target.value as CropGrowthStage)}
                  className="w-full rounded-lg border border-[#c8d8cb] bg-white px-3 py-2.5 text-sm text-[#0e281b] focus:outline-none focus:ring-2 focus:ring-[#166534]"
                >
                  <option value="initial">{t('waterStageInitial')}</option>
                  <option value="vegetative">{t('waterStageVegetative')}</option>
                  <option value="flowering">{t('waterStageFlowering')}</option>
                  <option value="maturity">{t('waterStageMaturity')}</option>
                </select>
              </label>
            </div>

            {/* Linked GPS Location Strip */}
            <div className="rounded-xl bg-[#f0f7f2] border border-[#cde0d1] px-3.5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-start gap-2 min-w-0">
                <MapPin className="h-4 w-4 text-[#166534] shrink-0 mt-0.5" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="font-semibold text-[#0e281b]">{t('gpsLinkedToPhoto')}</p>
                  <p className="text-[11px] text-[#355041] truncate">
                    {fieldLocation
                      ? [fieldLocation.village, fieldLocation.mandal, fieldLocation.district, fieldLocation.state]
                          .filter(Boolean)
                          .join(', ') ||
                        `${fieldLocation.latitude.toFixed(5)}°, ${fieldLocation.longitude.toFixed(5)}°`
                      : t('gpsNotSet')}
                  </p>
                  <p className="text-[11px] text-[#5d7367]">{t('gpsAttachPhotoHint')}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenLocationModal}
                className="px-3 py-1.5 rounded-lg bg-white border border-[#b9d0be] text-[#14532d] font-semibold hover:bg-[#dcfce7] transition-colors whitespace-nowrap shrink-0"
              >
                {fieldLocation ? t('gpsUpdateLocationBtn') : t('gpsUseMyLocationBtn')}
              </button>
            </div>

            {/* Always-mounted file, camera, and single-item replace inputs */}
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
              capture="environment"
              onChange={handleInputChange}
              className="hidden"
            />
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              onChange={handleInputChange}
              className="hidden"
            />
            <input
              ref={replaceInputRef}
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              onChange={(e) => void handleReplaceChange(e)}
              className="hidden"
            />

            {/* Manual/GPS Location Prompt if no field location is set yet */}
            {!fieldLocation && (
              <div className="rounded-xl bg-[#fffbeb] border border-[#fde68a] px-3.5 py-2.5 flex items-start justify-between gap-2 text-xs text-[#78350f]">
                <div className="flex items-start gap-2 min-w-0">
                  <MapPin className="h-4 w-4 text-[#b45309] shrink-0 mt-0.5" aria-hidden="true" />
                  <p className="leading-relaxed">{t('photoManualLocPrompt')}</p>
                </div>
                <button
                  type="button"
                  onClick={onOpenLocationModal}
                  className="px-2.5 py-1.5 rounded-lg bg-[#78350f] text-white text-[11px] font-semibold hover:bg-[#451a03] transition-colors whitespace-nowrap shrink-0"
                >
                  {t('gpsUseMyLocationBtn')}
                </button>
              </div>
            )}

            {/* Explicit Upload / Analysis Status Stepper (6 states) */}
            {(isPreparing || uploadStatus !== 'idle') && (
              <div
                aria-live="polite"
                className={`rounded-lg px-3.5 py-2.5 text-xs font-medium flex items-center justify-between gap-2 border ${
                  uploadStatus === 'failed'
                    ? 'bg-[#fef2f2] border-[#fecaca] text-[#991b1b]'
                    : uploadStatus === 'unavailable'
                      ? 'bg-[#fffbeb] border-[#fde68a] text-[#92400e]'
                      : uploadStatus === 'completed'
                        ? 'bg-[#f0fdf4] border-[#bbf7d0] text-[#166534]'
                        : isAnalyzing || isPreparing
                          ? 'bg-[#f0f7f2] border-[#cde0d1] text-[#14532d]'
                          : 'bg-[#f7faf7] border-[#d7e2d9] text-[#0e281b]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {isPreparing || isAnalyzing ? (
                    <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                  ) : uploadStatus === 'completed' ? (
                    <CheckCircle2 className="h-4 w-4 text-[#16a34a] shrink-0" aria-hidden="true" />
                  ) : uploadStatus === 'failed' ? (
                    <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  ) : uploadStatus === 'unavailable' ? (
                    <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <Camera className="h-4 w-4 text-[#166534] shrink-0" aria-hidden="true" />
                  )}
                  <span className="truncate">
                    {isPreparing
                      ? t('photoPreparingMsg')
                      : uploadStatus === 'uploading'
                        ? t('photoStatusUploading')
                        : uploadStatus === 'analyzing'
                          ? t('photoStatusAnalyzing')
                          : uploadStatus === 'completed'
                            ? t('photoStatusCompleted')
                            : uploadStatus === 'failed'
                              ? t('photoStatusFailed')
                              : uploadStatus === 'unavailable'
                                ? t('photoStatusUnavailable')
                                : t('photoStatusSelected')}
                  </span>
                </div>
                {isAnalyzing && (
                  <button
                    type="button"
                    onClick={() => cancelActiveAnalysis(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#b9d0be] bg-white text-[#0e281b] text-[11px] font-semibold hover:bg-[#fee2e2] hover:border-[#fecaca] hover:text-[#991b1b] transition-colors whitespace-nowrap shrink-0"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                    <span>{t('photoCancelBtn')}</span>
                  </button>
                )}
              </div>
            )}

            {/* Multi-file Dropzone (always visible so farmers can add photos anytime) */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`rounded-xl border-2 border-dashed text-center transition-colors ${
                pendingList.length === 0 ? 'p-6 sm:p-8' : 'p-4'
              } ${
                isDragging
                  ? 'border-[#15803d] bg-[#f0fdf4]'
                  : 'border-[#c8d8cb] bg-[#f7faf7] hover:border-[#8bb394]'
              }`}
            >
              {pendingList.length === 0 && (
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#e6f3e8] text-[#14532d]">
                  {isPreparing ? (
                    <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Upload className="h-5 w-5" aria-hidden="true" />
                  )}
                </div>
              )}
              <p className={`${pendingList.length === 0 ? 'mt-3 text-sm' : 'text-xs'} font-medium text-[#0e281b]`}>
                {isPreparing
                  ? t('photoPreparingMsg')
                  : pendingList.length === 0
                    ? t('dropTitle')
                    : t('multiDragAddMore')}
              </p>
              <p className="mt-1 text-xs text-[#5d7367]">{t('multiUploadHint')}</p>

              <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={isPreparing || pendingList.length >= MAX_MULTI_PHOTOS}
                  onClick={() => cameraInputRef.current?.click()}
                  className={`inline-flex items-center gap-2 rounded-lg bg-[#14532d] text-white font-medium hover:bg-[#0e281b] disabled:opacity-60 transition-colors whitespace-nowrap ${
                    pendingList.length === 0 ? 'min-h-[46px] px-4 py-2.5 text-sm' : 'min-h-[38px] px-3 py-1.5 text-xs'
                  }`}
                >
                  <Camera className="h-4 w-4 text-[#86efac]" aria-hidden="true" />
                  <span>{t('takePhotoBtn')}</span>
                </button>
                <button
                  type="button"
                  disabled={isPreparing || pendingList.length >= MAX_MULTI_PHOTOS}
                  onClick={() => fileInputRef.current?.click()}
                  className={`inline-flex items-center gap-2 rounded-lg border border-[#c8d8cb] bg-white text-[#0e281b] font-medium hover:bg-[#f1f6f2] disabled:opacity-60 transition-colors whitespace-nowrap ${
                    pendingList.length === 0 ? 'min-h-[46px] px-4 py-2.5 text-sm' : 'min-h-[38px] px-3 py-1.5 text-xs'
                  }`}
                >
                  {pendingList.length === 0 ? (
                    <Upload className="h-4 w-4 text-[#166534]" aria-hidden="true" />
                  ) : (
                    <Plus className="h-4 w-4 text-[#166534]" aria-hidden="true" />
                  )}
                  <span>
                    {pendingList.length === 0 ? t('chooseFileBtn') : t('multiUploadAddMoreBtn')}
                  </span>
                </button>
              </div>
            </div>

            {/* Per-file validation errors (valid photos remain intact) */}
            {uploadErrors.length > 0 && (
              <div
                role="alert"
                className="rounded-lg bg-[#fef2f2] border border-[#fecaca] p-3 text-xs text-[#991b1b] space-y-1"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold flex items-center gap-1.5">
                    <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{t('multiPartialError')}</span>
                  </p>
                  <button
                    type="button"
                    onClick={() => setUploadErrors([])}
                    className="p-0.5 rounded hover:bg-[#fee2e2]"
                    aria-label={t('photoCancelBtn')}
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
                <ul className="list-disc pl-5 space-y-0.5 leading-relaxed">
                  {uploadErrors.map((msg, idx) => (
                    <li key={`${idx}-${msg}`}>{msg}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Uploaded Photos Preview Grid */}
            {pendingList.length > 0 && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#0e281b]">
                    {t('multiQueueTitle')} ({pendingList.length}{' '}
                    {pendingList.length === 1
                      ? t('multiUploadSingleCountLabel')
                      : t('multiUploadCountLabel')}
                    )
                  </p>
                  <button
                    type="button"
                    onClick={handleClearAll}
                    disabled={isPreparing}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#e5c5c5] bg-white text-[#991b1b] text-[11px] font-semibold hover:bg-[#fef2f2] disabled:opacity-50 transition-colors"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                    <span>{t('multiUploadClearAllBtn')}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {pendingList.map((item, idx) => (
                    <div
                      key={item.id}
                      className="rounded-xl overflow-hidden border border-[#d6e2d8] bg-white flex flex-col"
                    >
                      <div className="relative aspect-[4/3] bg-[#f4f7f4]">
                        <img
                          src={item.dataUrl}
                          alt={item.fileName}
                          referrerPolicy="no-referrer"
                          onError={() => {
                            handleRemoveItem(item.id);
                            setUploadErrors((prev) => [
                              ...prev,
                              `${item.fileName}: ${t('photoErrorRead')}`,
                            ]);
                          }}
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-[#0e281b]/85 text-white text-[11px] font-semibold">
                          {t('multiPhotoLabel')} #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(item.id)}
                          disabled={isAnalyzing || isPreparing}
                          className="absolute top-2 right-2 h-7 w-7 inline-flex items-center justify-center rounded-md bg-[#0e281b]/80 text-white hover:bg-[#991b1b] disabled:opacity-50 transition-colors"
                          aria-label={`${t('removeBtn')} ${item.fileName}`}
                          title={t('removeBtn')}
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="p-2.5 space-y-2 flex-1 flex flex-col justify-between">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="truncate font-medium text-[#0e281b]" title={item.fileName}>
                            {item.fileName}
                          </span>
                          <span className="font-mono tabular-nums text-[#5d7367] shrink-0">
                            {formatBytes(item.fileSizeBytes)}
                          </span>
                        </div>
                        {item.wasCompressed &&
                          item.originalSizeBytes &&
                          item.originalSizeBytes > item.fileSizeBytes && (
                            <p className="text-[10px] text-[#166534]">
                              ({t('photoCompressedNote')})
                            </p>
                          )}

                        {/* Strictly Replace only on preview card — ONE primary Analyze button lives below */}
                        <div className="flex items-center gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => triggerReplacePhoto(item.id)}
                            disabled={isAnalyzing || isPreparing}
                            className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#c8d8cb] bg-white text-[#0e281b] text-[11px] font-medium hover:bg-[#f0f7f2] disabled:opacity-50 transition-colors"
                            aria-label={`${t('photoReplaceBtn')} ${item.fileName}`}
                          >
                            <RefreshCw className="h-3 w-3" aria-hidden="true" />
                            <span>{t('photoReplaceBtn')}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Primary Combined / Single Analyze Button */}
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleAnalyzeAll}
                    disabled={isAnalyzing || isPreparing}
                    className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0e281b] text-white text-sm font-medium hover:bg-[#1a4b32] disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                  >
                    {isAnalyzing && analyzingTargetId === 'all' ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>
                          {uploadStatus === 'uploading'
                            ? t('photoStatusUploading')
                            : t('photoStatusAnalyzing')}
                        </span>
                      </>
                    ) : (
                      <>
                        <Camera className="h-4 w-4 text-[#86efac]" aria-hidden="true" />
                        <span>
                          {pendingList.length > 1
                            ? `${t('multiAnalyzeAllBtn')} (${pendingList.length})`
                            : t('cropAnalyzeBtn')}
                        </span>
                      </>
                    )}
                  </button>
                  {isAnalyzing && (
                    <button
                      type="button"
                      onClick={() => cancelActiveAnalysis(true)}
                      className="min-h-[48px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#fecaca] bg-[#fef2f2] text-[#991b1b] text-sm font-medium hover:bg-[#fee2e2] transition-colors whitespace-nowrap shrink-0"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                      <span>{t('photoCancelBtn')}</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Quick Sample Photos */}
            <div className="pt-4 border-t border-[#eaf0eb] space-y-2.5">
              <p className="text-xs font-medium text-[#4f6559]">{t('sampleLabel')}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={loadingSample || isAnalyzing || isPreparing}
                  onClick={() =>
                    void loadSamplePhoto(
                      DEMO_FARM_ASSETS.sampleHealthyLeaf,
                      'sample_healthy_paddy_leaf.jpg',
                      'Paddy (Rice)',
                    )
                  }
                  className="flex items-center gap-2.5 p-2 rounded-lg border border-[#d7e2d9] hover:border-[#8bb394] hover:bg-[#f6faf7] text-left transition-colors disabled:opacity-50"
                >
                  <img
                    src={DEMO_FARM_ASSETS.sampleHealthyLeaf}
                    alt={t('sampleHealthy')}
                    referrerPolicy="no-referrer"
                    className="h-10 w-10 rounded-md object-cover shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#0e281b] truncate">
                      {t('sampleHealthy')}
                    </p>
                    <p className="text-[11px] text-[#5d7367]">{t('sampleBadge')}</p>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={loadingSample || isAnalyzing || isPreparing}
                  onClick={() =>
                    void loadSamplePhoto(
                      DEMO_FARM_ASSETS.sampleYellowingLeaf,
                      'sample_yellowing_crop_leaf.jpg',
                      'Cotton',
                    )
                  }
                  className="flex items-center gap-2.5 p-2 rounded-lg border border-[#d7e2d9] hover:border-[#8bb394] hover:bg-[#f6faf7] text-left transition-colors disabled:opacity-50"
                >
                  <img
                    src={DEMO_FARM_ASSETS.sampleYellowingLeaf}
                    alt={t('sampleYellow')}
                    referrerPolicy="no-referrer"
                    className="h-10 w-10 rounded-md object-cover shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#0e281b] truncate">
                      {t('sampleYellow')}
                    </p>
                    <p className="text-[11px] text-[#5d7367]">{t('sampleBadge')}</p>
                  </div>
                </button>
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className={`flex items-start justify-between gap-3 rounded-lg border p-3.5 text-xs leading-relaxed ${
                  uploadStatus === 'unavailable'
                    ? 'bg-[#fffbeb] border-[#fde68a] text-[#92400e]'
                    : 'bg-[#fef2f2] border-[#fecaca] text-[#991b1b]'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  {uploadStatus === 'unavailable' ? (
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                  ) : (
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                  )}
                  <div className="min-w-0">
                    <p className="font-semibold">
                      {uploadStatus === 'unavailable'
                        ? t('photoStatusUnavailable')
                        : t('photoStatusFailed')}
                    </p>
                    <p className="mt-0.5">{errorMsg}</p>
                  </div>
                </div>
                {pendingList.length > 0 && !isAnalyzing && (
                  <button
                    type="button"
                    onClick={handleAnalyzeAll}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#991b1b] text-white text-[11px] font-semibold hover:bg-[#7f1d1d] transition-colors whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('photoRetryBtn')}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Results & "What Should I Do Next?" Column */}
        <section className="xl:col-span-7 space-y-5">
          {isAnalyzing && (
            <div className="bg-white border border-[#dde5de] rounded-xl p-8 flex flex-col items-center justify-center text-center gap-3">
              <Loader2 className="h-7 w-7 animate-spin text-[#166534]" aria-hidden="true" />
              <p className="font-display text-base font-semibold text-[#0e281b]">
                {uploadStatus === 'uploading'
                  ? t('photoStatusUploading')
                  : t('photoAnalyzingHeading')}
              </p>
              <p className="text-xs text-[#5d7367] max-w-md">
                {t('photoAnalyzingSub')}
              </p>
              <button
                type="button"
                onClick={() => cancelActiveAnalysis(true)}
                className="mt-1 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#c8d8cb] bg-white text-xs font-semibold text-[#0e281b] hover:bg-[#fef2f2] hover:border-[#fecaca] hover:text-[#991b1b] transition-colors"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('photoCancelBtn')}</span>
              </button>
            </div>
          )}

          {!isAnalyzing && displayedRecord ? (
            (() => {
              const chdMeta = getCropHealthStatusMeta(displayedRecord.analysis);
              if (reportNeedsTranslation && isTranslatingReport) {
                return (
                  <div className="bg-white dark:bg-[#0f2419] border border-[#cde0d1] dark:border-white/10 rounded-2xl p-10 flex flex-col items-center justify-center text-center gap-3">
                    <Loader2 className="h-7 w-7 animate-spin text-[#166534] dark:text-[#4ade80]" aria-hidden="true" />
                    <p className="text-sm font-medium text-[#1e3d2b] dark:text-[#dbeee1] max-w-md">
                      {t('langAutoTranslatingReport')}
                    </p>
                  </div>
                );
              }
              if (reportNeedsTranslation && reportTranslateError) {
                return (
                  <div
                    role="alert"
                    className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/45 rounded-2xl p-6 flex flex-col items-start gap-3 text-sm text-amber-950 dark:text-amber-200"
                  >
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" aria-hidden="true" />
                      <p className="leading-relaxed">{t('langReportTranslateFailed')}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const attemptKey = `${displayedRecord.id}::${language.code}::${displayedRecord.analysis.analyzedAt}`;
                        autoTranslateAttemptedRef.current.add(attemptKey);
                        void handleTranslateReport(displayedRecord);
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#14532d] dark:bg-[#22c55e] text-white dark:text-[#052e16] text-xs font-semibold hover:bg-[#0e281b] dark:hover:bg-[#16a34a] transition-colors"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t('langRetryReportTranslateBtn')}</span>
                    </button>
                  </div>
                );
              }
              return (
            <>
              {reportNeedsTranslation && (
                <div className="rounded-xl bg-[#f0f7f2] dark:bg-[#122e1d] border border-[#cde0d1] dark:border-[#245937] p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-[#1e3d2b] dark:text-[#bbf7d0]">
                  <div className="flex items-center gap-2">
                    <Languages className="h-4 w-4 text-[#166534] dark:text-[#4ade80] shrink-0" aria-hidden="true" />
                    <span>{t('langDifferentLangNote')}</span>
                  </div>
                  <button
                    type="button"
                    disabled={isTranslatingReport}
                    onClick={() => void handleTranslateReport(displayedRecord)}
                    className="px-3 py-1.5 rounded-lg bg-[#14532d] dark:bg-[#22c55e] text-white dark:text-[#052e16] font-semibold hover:bg-[#0e281b] disabled:opacity-60 transition-colors whitespace-nowrap"
                  >
                    {isTranslatingReport
                      ? t('langTranslatingRecord')
                      : t('langTranslateRecordBtn')}
                  </button>
                </div>
              )}

              {/* Dedicated Standalone Crop Photo Analysis Result Card */}
              <div className="bg-white dark:bg-[#0f2419] border border-[#dde5de] dark:border-white/10 rounded-2xl overflow-hidden">
                <div className="bg-[#0e281b] text-white px-5 py-4 border-b-4 border-[#86efac] flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#86efac]">
                      {t('brandName')}
                    </p>
                    <h2 className="font-display text-lg font-bold tracking-tight">
                      {t('cropResultTitle')}
                    </h2>
                    <p className="text-xs text-[#c7ddcf]">{t('cropResultsDisclaimer')}</p>
                  </div>
                  <button
                    type="button"
                    disabled={pdfBusy}
                    onClick={async () => {
                      setPdfBusy(true);
                      setPdfNotice(null);
                      try {
                        const confPct = displayedRecord.analysis.confidencePercent;
                        const confText =
                          typeof confPct === 'number'
                            ? `${confPct}% (${confLabel(displayedRecord.analysis.confidenceLevel)})`
                            : t('cropNoConfidence');
                        const statusText = t(chdMeta.labelKey);
                        await downloadAnalysisPdf(displayedRecord, {
                          formattedDate: formatDateTime(
                            displayedRecord.uploadedAt,
                            language.bcp47,
                            displayedRecord.uploadedAt,
                          ),
                          statusText,
                          severityText: sevLabel(displayedRecord.analysis.severity),
                          confidenceText: confText,
                          labels: {
                            brand: t('brandName'),
                            reportTitle: t('cropResultTitle'),
                            dateLabel: t('histColDate'),
                            plotLabel: t('histColPlot'),
                            cropLabel: t('identifiedCropLabel'),
                            detectedIssueLabel: t('reportAiPredictionTag'),
                            statusLabel: t('histColStatus'),
                            severityLabel: t('reportSeverityLabel'),
                            confidenceLabel: t('reportConfidencePct'),
                            healthScoreLabel: t('reportHealthScore'),
                            notScored: t('reportNotScored'),
                            summaryLabel: t('summaryLabel'),
                            confirmedSymptomsLabel: t('confirmedObsLabel'),
                            possibleCausesLabel: t('reportPossibleCauses'),
                            preventiveMeasuresLabel: t('reportPreventiveMeasures'),
                            recommendationsLabel: t('cropInspectionStepsLabel'),
                            uncertaintyLabel: t('uncertaintyLabel'),
                            disclaimerLabel: t('cropResultsDisclaimer'),
                            footerNote: t('reportFooterNote'),
                          },
                        });
                        setPdfNotice({ type: 'ok', text: t('reportPdfSuccess') });
                      } catch {
                        setPdfNotice({ type: 'err', text: t('reportPdfError') });
                      } finally {
                        setPdfBusy(false);
                      }
                    }}
                    className="inline-flex items-center gap-2 min-h-[38px] px-3.5 py-2 rounded-lg bg-[#22c55e] hover:bg-[#16a34a] text-[#052e16] text-xs font-bold transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    {pdfBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <FileDown className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>{pdfBusy ? t('reportPdfGenerating') : t('cropDownloadPdfBtn')}</span>
                  </button>
                </div>

                <div className="p-5 space-y-5">
                  {pdfNotice && (
                    <div
                      className={`rounded-lg px-3.5 py-2 text-xs border ${
                        pdfNotice.type === 'ok'
                          ? 'bg-[#ecf8ef] border-[#b7dfc0] text-[#14532d]'
                          : 'bg-red-50 border-red-200 text-red-800'
                      }`}
                    >
                      {pdfNotice.text}
                    </div>
                  )}

                  {/* Photo + Crop Metadata */}
                  <div className="flex flex-col sm:flex-row gap-4 items-start">
                    <div className="space-y-2 shrink-0 w-full sm:w-44">
                      <div className="relative rounded-xl overflow-hidden border border-[#dde5de] bg-[#f4f7f4]">
                        <img
                          src={displayedRecord.previewDataUrl}
                          alt={displayedRecord.fileName}
                          referrerPolicy="no-referrer"
                          className="h-32 w-full sm:w-44 object-cover"
                        />
                        {displayedRecord.photoCount && displayedRecord.photoCount > 1 && (
                          <span className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-md bg-[#0e281b]/90 text-[#86efac] text-[10px] font-semibold">
                            {t('multiCombinedBadge')} · {displayedRecord.photoCount}
                          </span>
                        )}
                      </div>
                      {displayedRecord.additionalImages && displayedRecord.additionalImages.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {displayedRecord.additionalImages.slice(0, 5).map((imgUrl, idx) => (
                            <img
                              key={`${displayedRecord.id}-extra-${idx}`}
                              src={imgUrl}
                              alt={
                                displayedRecord.sourceFileNames?.[idx + 1] ||
                                `${t('multiPhotoLabel')} ${idx + 2}`
                              }
                              referrerPolicy="no-referrer"
                              className="h-9 w-9 rounded-md object-cover border border-[#dde5de]"
                            />
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex-1 w-full grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                      <div className="rounded-lg bg-[#f7faf7] border border-[#e3ebe4] p-2.5">
                        <p className="text-[#5d7367]">{t('identifiedCropLabel')}</p>
                        <p className="mt-0.5 font-semibold text-[#0e281b]">
                          {confirmedCropByRecord[displayedRecord.id]
                            ? translateCropName(confirmedCropByRecord[displayedRecord.id])
                            : displayedRecord.analysis.cropIdentificationStatus === 'inconclusive' ||
                                !displayedRecord.analysis.isPhotoClear
                              ? t('cropIdInconclusive')
                              : displayedRecord.analysis.identifiedCrop ||
                                translateCropName(displayedRecord.cropType)}
                        </p>
                        {confirmedCropByRecord[displayedRecord.id] && (
                          <p className="text-[10px] text-[#166534] mt-0.5">
                            {t('cropIdConfirmedNote')}
                          </p>
                        )}
                      </div>
                      <div className="rounded-lg bg-[#f7faf7] border border-[#e3ebe4] p-2.5">
                        <p className="text-[#5d7367]">{t('severityLabel')}</p>
                        <p className="mt-0.5 font-semibold text-[#0e281b]">
                          {sevLabel(displayedRecord.analysis.severity)}
                        </p>
                      </div>
                      <div className="rounded-lg bg-[#f7faf7] border border-[#e3ebe4] p-2.5">
                        <p className="text-[#5d7367]">{t('cropConfidenceModelLabel')}</p>
                        <p className="mt-0.5 font-semibold text-[#0e281b]">
                          {typeof displayedRecord.analysis.confidencePercent === 'number'
                            ? `${displayedRecord.analysis.confidencePercent}%`
                            : t('cropNoConfidence')}
                        </p>
                      </div>
                      {typeof displayedRecord.analysis.healthScore === 'number' && (
                        <div className="rounded-lg bg-[#f7faf7] border border-[#e3ebe4] p-2.5">
                          <p className="text-[#5d7367]">{t('cropHealthScoreLabel')}</p>
                          <p className="mt-0.5 font-semibold text-[#0e281b]">
                            {displayedRecord.analysis.healthScore} / 100
                          </p>
                        </div>
                      )}
                      <div className="rounded-lg bg-[#f7faf7] border border-[#e3ebe4] p-2.5">
                        <p className="text-[#5d7367]">{t('histColPlot')}</p>
                        <p className="mt-0.5 font-semibold text-[#0e281b] truncate">
                          {translatePlotName(displayedRecord.zoneId, displayedRecord.zoneLabel)}
                        </p>
                      </div>
                      <div className="rounded-lg bg-[#f7faf7] border border-[#e3ebe4] p-2.5">
                        <p className="text-[#5d7367]">{t('cropModelUsedLabel')}</p>
                        <p className="mt-0.5 font-mono text-[11px] font-semibold text-[#0e281b] truncate">
                          {displayedRecord.analysis.modelName}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Crop Health Status Bar */}
                  <CropHealthStatusBar
                    analysis={displayedRecord.analysis}
                    onOpenDetails={() => setDetailsRecord(displayedRecord)}
                  />

                  {/* Blind Crop Identification Mismatch Confirmation Banner */}
                  {displayedRecord.analysis.cropMismatch &&
                    !confirmedCropByRecord[displayedRecord.id] && (
                      <div className="rounded-xl bg-[#fffbeb] border border-[#f59e0b]/60 p-4 space-y-3 text-xs text-[#78350f]">
                        <div className="flex items-start gap-2.5">
                          <AlertTriangle className="h-4 w-4 text-[#d97706] shrink-0 mt-0.5" aria-hidden="true" />
                          <div className="space-y-1">
                            <p className="font-bold text-[#78350f]">
                              {t('cropIdMismatchTitle')}
                            </p>
                            <p className="leading-relaxed">
                              {t('cropIdMismatchBody')}{' '}
                              <strong>{displayedRecord.analysis.identifiedCrop}</strong>{' '}
                              vs{' '}
                              <strong>{translateCropName(displayedRecord.cropType)}</strong>.
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const matched = findCropByName(displayedRecord.analysis.identifiedCrop);
                              const nextCrop = matched ? matched.id : displayedRecord.analysis.identifiedCrop;
                              setCropType(nextCrop);
                              setConfirmedCropByRecord((prev) => ({
                                ...prev,
                                [displayedRecord.id]: nextCrop,
                              }));
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#14532d] text-white font-semibold hover:bg-[#0e281b] transition-colors"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {t('cropIdUseDetectedBtn')}: {displayedRecord.analysis.identifiedCrop}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmedCropByRecord((prev) => ({
                                ...prev,
                                [displayedRecord.id]: displayedRecord.cropType,
                              }))
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#d6b26e] bg-white text-[#78350f] font-semibold hover:bg-[#fef3c7] transition-colors"
                          >
                            <span>
                              {t('cropIdKeepSelectedBtn')}: {translateCropName(displayedRecord.cropType)}
                            </span>
                          </button>
                        </div>
                        <div className="max-w-xs space-y-1">
                          <p className="text-[11px] font-medium text-[#78350f]">
                            {t('cropIdManualCorrectionLabel')}
                          </p>
                          <CropSelectDropdown
                            value={cropType}
                            onChange={(nextCrop) => {
                              setCropType(nextCrop);
                              setConfirmedCropByRecord((prev) => ({
                                ...prev,
                                [displayedRecord.id]: nextCrop,
                              }));
                            }}
                            ariaLabel={t('cropIdManualCorrectionLabel')}
                          />
                        </div>
                      </div>
                    )}

                  {/* Alternative Possible Crops when visual ID is uncertain */}
                  {(displayedRecord.analysis.alternativeCrops?.length ?? 0) > 0 && (
                    <div className="rounded-xl bg-[#f7faf7] border border-[#dce6de] p-3 text-xs flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#41574b]">
                        {t('cropIdAlternativesLabel')}:
                      </span>
                      {(displayedRecord.analysis.alternativeCrops ?? []).map((alt) => (
                        <span
                          key={alt}
                          className="px-2 py-0.5 rounded-md bg-white border border-[#c8d8cb] text-[#0e281b] font-medium"
                        >
                          {alt}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Unclear Photo Message */}
                  {!displayedRecord.analysis.isPhotoClear &&
                    displayedRecord.analysis.clarityMessage && (
                      <div className="rounded-xl bg-[#fffbeb] border border-[#fde68a] p-3.5 text-xs text-[#78350f] flex items-start gap-2">
                        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                        <p className="leading-relaxed">{displayedRecord.analysis.clarityMessage}</p>
                      </div>
                    )}

                  {/* Possible Disease / Condition & Summary */}
                  <div className="rounded-xl border border-[#e3ebe4] bg-[#fafcfa] p-4 space-y-2">
                    <p className="text-xs font-semibold text-[#5d7367]">
                      {t('cropPossibleIssueLabel')}
                    </p>
                    <p className="font-display text-base font-bold text-[#0e281b]">
                      {displayedRecord.analysis.likelyProblem || probLabel(displayedRecord.analysis.problemType)}
                    </p>
                    <p className="text-sm text-[#294033] leading-relaxed">
                      {displayedRecord.analysis.summary}
                    </p>
                  </div>

                  {/* Confirmed Observations & Possible Symptoms */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="rounded-xl border border-[#e3ebe4] p-4 space-y-2">
                      <h3 className="text-xs font-semibold text-[#14532d] flex items-center gap-1.5">
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>{t('confirmedObsLabel')}</span>
                      </h3>
                      {confirmedList.length > 0 ? (
                        <ul className="space-y-1.5 text-xs text-[#33483c] list-disc list-inside leading-relaxed">
                          {confirmedList.map((item, idx) => (
                            <li key={idx}>{item}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xs text-[#5d7367]">{t('reportNotScored')}</p>
                      )}
                    </div>

                    <div className="rounded-xl border border-[#e3ebe4] p-4 space-y-2">
                      <h3 className="text-xs font-semibold text-[#92400e] flex items-center gap-1.5">
                        <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                        <span>{t('cropPossibleCausesLabel')}</span>
                      </h3>
                      {(displayedRecord.analysis.possibleCauses?.length ?? 0) > 0 ||
                      predictedList.length > 0 ? (
                        <ul className="space-y-1.5 text-xs text-[#33483c] list-disc list-inside leading-relaxed">
                          {(displayedRecord.analysis.possibleCauses ?? []).map((cause, idx) => (
                            <li key={`c-${idx}`}>{cause}</li>
                          ))}
                          {predictedList.map((sym, idx) => (
                            <li key={`s-${idx}`}>
                              <strong className="text-[#0e281b]">{sym.label}:</strong>{' '}
                              {sym.likelihoodNote}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xs text-[#5d7367]">{t('reportNotScored')}</p>
                      )}
                    </div>
                  </div>

                  {/* Recommendations / Next Inspection Steps & Preventive Care */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="rounded-xl border border-[#e3ebe4] bg-[#f7faf7] p-4 space-y-2">
                      <h3 className="text-xs font-semibold text-[#0e281b] flex items-center gap-1.5">
                        <Sprout className="h-4 w-4 text-[#166534]" aria-hidden="true" />
                        <span>{t('cropInspectionStepsLabel')}</span>
                      </h3>
                      <ul className="space-y-1.5 text-xs text-[#33483c] list-disc list-inside leading-relaxed">
                        {(displayedRecord.analysis.suggestedInspectionSteps ?? []).map((step, idx) => (
                          <li key={idx}>{step}</li>
                        ))}
                      </ul>
                    </div>

                    {(displayedRecord.analysis.preventiveMeasures?.length ?? 0) > 0 && (
                      <div className="rounded-xl border border-[#e3ebe4] bg-[#f7faf7] p-4 space-y-2">
                        <h3 className="text-xs font-semibold text-[#0e281b] flex items-center gap-1.5">
                          <ShieldCheck className="h-4 w-4 text-[#166534]" aria-hidden="true" />
                          <span>{t('cropPreventiveLabel')}</span>
                        </h3>
                        <ul className="space-y-1.5 text-xs text-[#33483c] list-disc list-inside leading-relaxed">
                          {(displayedRecord.analysis.preventiveMeasures ?? []).map((m, idx) => (
                            <li key={idx}>{m}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>

                  {/* Expert Verification Requirement */}
                  <div
                    className={`rounded-xl border p-3.5 text-xs flex items-start gap-2.5 ${
                      displayedRecord.analysis.expertVerificationRequired
                        ? 'bg-[#fef2f2] border-[#fecaca] text-[#991b1b]'
                        : 'bg-[#f0fdf4] border-[#bbf7d0] text-[#166534]'
                    }`}
                  >
                    {displayedRecord.analysis.expertVerificationRequired ? (
                      <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                    ) : (
                      <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                    )}
                    <div className="space-y-0.5">
                      <p className="font-semibold">{t('cropExpertReqTitle')}</p>
                      <p className="leading-relaxed">
                        {displayedRecord.analysis.expertVerificationReason ||
                          (displayedRecord.analysis.expertVerificationRequired
                            ? t('unifiedExpertReqYes')
                            : t('unifiedExpertReqNo'))}
                      </p>
                    </div>
                  </div>

                  {/* Uncertainty Note */}
                  {displayedRecord.analysis.uncertainty && (
                    <div className="rounded-xl bg-[#f7faf7] border border-[#e3ebe4] p-3.5 text-xs text-[#41574b] leading-relaxed">
                      <strong className="text-[#0e281b]">{t('uncertaintyLabel')}:</strong>{' '}
                      {displayedRecord.analysis.uncertainty}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5d7367]">
                    <span>
                      {formatDateTime(
                        displayedRecord.uploadedAt,
                        language.bcp47,
                        displayedRecord.uploadedAt,
                      )}
                    </span>
                    <span>{displayedRecord.analysis.disclaimer || t('cropResultsDisclaimer')}</span>
                  </div>
                </div>
              </div>

              {/* Quick action strip: Listen, Map & Combined Analysis */}
              <div className="flex flex-wrap items-center gap-2">
                <AudioGuideButton
                  id={`photo-result-${displayedRecord.id}`}
                  text={[
                    displayedRecord.analysis.identifiedCrop,
                    displayedRecord.analysis.likelyProblem,
                    displayedRecord.analysis.summary,
                    ...confirmedList.slice(0, 3),
                    displayedRecord.analysis.uncertainty,
                  ]
                    .filter(Boolean)
                    .join('. ')}
                  speech={speech}
                  label={t('listenResultsBtn')}
                  size="sm"
                  variant="solid"
                />
                <button
                  type="button"
                  onClick={() => onSelectZone(displayedRecord.zoneId, 'satellite')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg border border-[#b9d0be] dark:border-white/15 bg-[#f0f7f2] dark:bg-[#173525] text-xs font-semibold text-[#14532d] dark:text-[#86efac] hover:bg-[#dcfce7] dark:hover:bg-[#1e4630] transition-colors whitespace-nowrap shrink-0"
                >
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('photoViewOnMapBtn')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectZone(displayedRecord.zoneId, 'combined')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg border border-[#c8d8cb] dark:border-white/15 text-xs font-medium text-[#0e281b] dark:text-[#ecf5ef] hover:bg-[#f1f6f2] dark:hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
                >
                  <span>{t('combineWithNdviBtn')}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              {/* Dedicated "What Should I Do Next?" Treatment & Pesticide Section */}
              <section className="bg-white border border-[#b9d4bf] rounded-xl p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#e5efe7]">
                  <div className="space-y-1">
                    <h2 className="font-display text-xl font-semibold text-[#0e281b]">
                      {t('nextStepsTitle')}
                    </h2>
                    <p className="text-xs text-[#4f6559] max-w-2xl leading-relaxed">
                      {t('nextStepsSub')}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {tx && (
                      <AudioGuideButton
                        id={`tx-read-${displayedRecord.id}`}
                        text={buildTreatmentSpeechText(displayedRecord)}
                        speech={speech}
                        label={t('listenResultsBtn')}
                        size="sm"
                        variant="solid"
                      />
                    )}
                    <button
                      type="button"
                      disabled={isLoadingTreatment}
                      onClick={() => void fetchTreatmentGuidance(displayedRecord)}
                      className="min-h-[38px] px-4 py-2 rounded-lg border border-[#14532d] bg-[#f0fdf4] text-[#14532d] text-xs font-semibold hover:bg-[#dcfce7] disabled:opacity-60 transition-colors whitespace-nowrap"
                    >
                      {isLoadingTreatment
                        ? t('loadingTreatmentMsg')
                        : tx
                          ? t('refreshTreatmentBtn')
                          : t('getTreatmentBtn')}
                    </button>
                  </div>
                </div>

                {isLoadingTreatment && (
                  <div className="py-6 flex items-center justify-center gap-3 text-sm text-[#1e3d2b]">
                    <Loader2 className="h-5 w-5 animate-spin text-[#166534]" aria-hidden="true" />
                    <span>{t('loadingTreatmentMsg')}</span>
                  </div>
                )}

                {treatmentError && (
                  <div className="rounded-lg bg-[#fffbeb] border border-[#fde68a] p-3.5 text-xs text-[#78350f] flex items-start gap-2.5">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#b45309]" aria-hidden="true" />
                    <span>{treatmentError}</span>
                  </div>
                )}

                {tx && !isLoadingTreatment && (
                  <div className="space-y-6">
                    {/* A. Problem Identification Summary */}
                    <div className="space-y-2">
                      <h3 className="font-display text-sm font-semibold text-[#0e281b]">
                        {t('treatmentPartA')}
                      </h3>
                      <div className="rounded-lg bg-[#f6f9f6] border border-[#e3ebe4] p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                        <div>
                          <span className="text-[#5d7367]">{t('identifiedCropLabel')}: </span>
                          <strong className="text-[#0e281b]">
                            {displayedRecord.analysis.identifiedCrop ||
                              translateCropName(displayedRecord.cropType)}
                          </strong>
                        </div>
                        <div>
                          <span className="text-[#5d7367]">{t('severityLabel')}: </span>
                          <strong className="text-[#0e281b]">
                            {sevLabel(displayedRecord.analysis.severity)}
                          </strong>
                        </div>
                        <div>
                          <span className="text-[#5d7367]">{t('confidenceLabel')}: </span>
                          <strong className="text-[#0e281b]">
                            {confLabel(displayedRecord.analysis.confidenceLevel)}
                          </strong>
                        </div>
                      </div>
                    </div>

                    {/* B. Recommended Safe Actions */}
                    <div className="space-y-3">
                      <h3 className="font-display text-sm font-semibold text-[#0e281b]">
                        {t('treatmentPartB')}
                      </h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="rounded-xl border border-[#e3ebe4] p-4 space-y-2">
                          <p className="text-xs font-semibold text-[#14532d] flex items-center gap-1.5">
                            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                            {t('txImmediateLabel')}
                          </p>
                          <ul className="space-y-1.5 text-xs text-[#33483c] list-disc list-inside leading-relaxed">
                            {tx.immediateSteps.map((s, i) => (
                              <li key={i}>{s}</li>
                            ))}
                          </ul>
                        </div>

                        <div className="rounded-xl border border-[#e3ebe4] p-4 space-y-2">
                          <p className="text-xs font-semibold text-[#14532d] flex items-center gap-1.5">
                            <Sprout className="h-4 w-4" aria-hidden="true" />
                            {t('txSafeMgmtLabel')}
                          </p>
                          <ul className="space-y-1.5 text-xs text-[#33483c] list-disc list-inside leading-relaxed">
                            {tx.safeManagement.map((s, i) => (
                              <li key={i}>{s}</li>
                            ))}
                          </ul>
                        </div>

                        <div className="rounded-xl border border-[#e3ebe4] p-4 space-y-2">
                          <p className="text-xs font-semibold text-[#14532d] flex items-center gap-1.5">
                            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                            {t('txPreventionLabel')}
                          </p>
                          <ul className="space-y-1.5 text-xs text-[#33483c] list-disc list-inside leading-relaxed">
                            {tx.preventionMethods.map((s, i) => (
                              <li key={i}>{s}</li>
                            ))}
                          </ul>
                        </div>

                        <div className="rounded-xl border border-[#e3ebe4] p-4 space-y-2">
                          <p className="text-xs font-semibold text-[#14532d] flex items-center gap-1.5">
                            <Droplets className="h-4 w-4" aria-hidden="true" />
                            {t('txWaterNutrientLabel')}
                          </p>
                          <ul className="space-y-1.5 text-xs text-[#33483c] list-disc list-inside leading-relaxed">
                            {tx.waterNutrientGuidance.map((s, i) => (
                              <li key={i}>{s}</li>
                            ))}
                          </ul>
                        </div>
                      </div>
                      {tx.monitorAgainWhen && (
                        <p className="text-xs text-[#33483c] bg-[#f4f8f5] border border-[#dce7de] rounded-lg px-3.5 py-2.5">
                          <strong className="text-[#0e281b]">{t('txMonitorWhenLabel')}:</strong>{' '}
                          {tx.monitorAgainWhen}
                        </p>
                      )}
                    </div>

                    {/* C. IPM & Verified Pesticide Guidance */}
                    <div className="space-y-3">
                      <h3 className="font-display text-sm font-semibold text-[#0e281b]">
                        {t('treatmentPartC')}
                      </h3>

                      <div className="rounded-xl bg-[#f0fdf4] border border-[#bbf7d0] p-4 space-y-2">
                        <p className="text-xs font-semibold text-[#166534] flex items-center gap-1.5">
                          <Leaf className="h-4 w-4" aria-hidden="true" />
                          {t('txIpmLabel')}
                        </p>
                        <ul className="space-y-1.5 text-xs text-[#1f3d29] list-disc list-inside leading-relaxed">
                          {tx.ipmOptions.map((item, idx) => (
                            <li key={idx}>{item}</li>
                          ))}
                        </ul>
                      </div>

                      <div className="rounded-lg bg-[#fffbeb] border border-[#fde68a] p-3.5 flex items-start gap-2.5 text-xs text-[#78350f]">
                        <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-[#b45309]" aria-hidden="true" />
                        <p className="leading-relaxed">
                          {tx.safetyWarning || t('txSafetyBanner')}
                        </p>
                      </div>

                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-[#0e281b]">
                          {t('txChemicalNoteLabel')}
                        </p>
                        <p className="text-xs text-[#41574b] leading-relaxed">
                          {tx.chemicalGuidanceNote}
                        </p>
                      </div>

                      {tx.verifiedProducts.length > 0 ? (
                        <div className="space-y-3">
                          <p className="text-xs font-semibold text-[#0e281b]">
                            {t('txVerifiedProductsLabel')}
                          </p>
                          <div className="space-y-3">
                            {tx.verifiedProducts.map((prod, idx) => (
                              <div
                                key={idx}
                                className="rounded-xl border border-[#d6e2d8] bg-[#fafcfa] p-4 space-y-2 text-xs"
                              >
                                <p className="text-sm font-semibold text-[#0e281b]">
                                  {prod.nameOrIngredient}
                                </p>
                                <p className="text-[#33483c]">
                                  <strong className="text-[#0e281b]">{t('txProductUse')}:</strong>{' '}
                                  {prod.targetUse}
                                </p>
                                <p className="text-[#33483c]">
                                  <strong className="text-[#0e281b]">
                                    {t('txProductInstructions')}:
                                  </strong>{' '}
                                  {prod.approvedInstructions}
                                </p>
                                <p className="text-[#33483c]">
                                  <strong className="text-[#0e281b]">
                                    {t('txProductSafety')}:
                                  </strong>{' '}
                                  {prod.safetyPrecautions}
                                </p>
                                <p className="text-[#33483c]">
                                  <strong className="text-[#0e281b]">{t('txProductPhi')}:</strong>{' '}
                                  {prod.harvestWaitingPeriod}
                                </p>
                                <p className="text-[#5d7367]">
                                  <strong className="text-[#0e281b]">
                                    {t('txProductRestrictions')}:
                                  </strong>{' '}
                                  {prod.restrictions}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="rounded-lg bg-[#f7faf7] border border-[#dde5de] p-3.5 text-xs text-[#41574b] leading-relaxed">
                          {t('txNoVerifiedProducts')}
                        </div>
                      )}

                      {tx.expertReferralNeeded && (
                        <p className="text-xs text-[#991b1b] bg-[#fef2f2] border border-[#fecaca] rounded-lg p-3 leading-relaxed">
                          {t('txExpertAlert')}
                        </p>
                      )}

                      {/* Grounded Sources */}
                      <div className="space-y-1.5 pt-1">
                        <p className="text-xs font-semibold text-[#0e281b]">
                          {t('txSourcesLabel')}
                        </p>
                        {tx.sources.length > 0 ? (
                          <ul className="space-y-1">
                            {tx.sources.map((src) => (
                              <li key={src.url}>
                                <a
                                  href={src.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 text-xs text-[#166534] hover:underline break-all"
                                >
                                  <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                                  <span>{src.title || src.url}</span>
                                </a>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-xs text-[#5d7367]">{t('txNoSourcesNote')}</p>
                        )}
                      </div>
                    </div>

                    {/* D. Farmer-Friendly Explanation */}
                    <div className="space-y-1.5 pt-3 border-t border-[#e5efe7]">
                      <h3 className="font-display text-sm font-semibold text-[#0e281b]">
                        {t('treatmentPartD')}
                      </h3>
                      <p className="text-sm leading-relaxed text-[#294033]">
                        {tx.whyRecommended}
                      </p>
                    </div>
                  </div>
                )}
              </section>
            </>
              );
            })()
          ) : (
            !isAnalyzing && (
              <div className="bg-white border border-[#dde5de] rounded-xl p-10 text-center space-y-3">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#f0f7f2] text-[#166534]">
                  <Camera className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="font-display text-base font-semibold text-[#0e281b]">
                  {t('resultsEmptyTitle')}
                </h3>
                <p className="text-sm text-[#5d7367] max-w-md mx-auto leading-relaxed">
                  {t('resultsEmptyBody')}
                </p>
              </div>
            )
          )}

          {/* History List */}
          {photos.length > 0 && (
            <div className="bg-white border border-[#dde5de] rounded-xl p-5 space-y-3">
              <h3 className="font-display text-sm font-semibold text-[#0e281b]">
                {t('historyTitle')} ({photos.length})
              </h3>
              <div className="divide-y divide-[#eef3ef]">
                {photos.map((item) => {
                  const isActive = displayedRecord?.id === item.id;
                  return (
                    <div
                      key={item.id}
                      className={`py-2.5 flex items-center justify-between gap-3 rounded-lg px-2 -mx-2 transition-colors ${
                        isActive ? 'bg-[#f2f8f3]' : 'hover:bg-[#f7faf7]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveRecordId(item.id)}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left"
                      >
                        <img
                          src={item.previewDataUrl}
                          alt={item.fileName}
                          referrerPolicy="no-referrer"
                          className="h-11 w-14 rounded-md object-cover border border-[#dde5de] shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-[#0e281b] truncate">
                            {translatePlotName(item.zoneId, item.zoneLabel)} ·{' '}
                            {item.analysis.likelyProblem || item.fileName}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#5d7367] dark:text-[#96b0a1]">
                            <span>{translateCropName(item.cropType)}</span>
                            <span aria-hidden="true">·</span>
                            {(() => {
                              const itemMeta = getCropHealthStatusMeta(item.analysis);
                              return (
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border whitespace-nowrap ${itemMeta.badgeClass}`}
                                >
                                  {t(itemMeta.labelKey)}
                                </span>
                              );
                            })()}
                          </div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDetailsRecord(item)}
                        className="px-2.5 py-1.5 rounded-lg border border-[#c8d8cb] dark:border-white/15 bg-white dark:bg-transparent text-[11px] font-semibold text-[#14532d] dark:text-[#86efac] hover:bg-[#eaf5ec] dark:hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
                      >
                        {t('chdOpenBtn')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDeletePhoto(item.id);
                          if (activeRecordId === item.id) {
                            setActiveRecordId(null);
                          }
                        }}
                        className="p-2 rounded-md text-[#6d8276] hover:text-[#991b1b] hover:bg-[#fef2f2] transition-colors shrink-0"
                        aria-label={t('deletePhotoAria')}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </div>

      <CropHealthDetailsPanel
        record={detailsRecord}
        speech={speech}
        onClose={() => setDetailsRecord(null)}
        onRecordTranslated={(photoId, analysis, languageCode) => {
          onUpdatePhotoAnalysis(photoId, analysis, languageCode);
        }}
      />
    </div>
  );
}
