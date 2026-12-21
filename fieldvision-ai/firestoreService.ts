import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './config';
import type {
  AnalyzedPhotoRecord,
  CropGrowthStage,
  CropType,
  FarmerUserProfile,
  IrrigationMethod,
  SatelliteHistoryRecord,
  SavedFieldRecord,
  SoilAnalysisRecord,
  SoilFertilityStatus,
  SoilTypeCategory,
  WaterManagementRecord,
  WaterSupplyStatus,
} from '../types/fieldvision';

const MAX_LIST_LIMIT = 50;

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string' && val.length > 0) {
    return val;
  }
  return new Date().toISOString();
}

function clampStr(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function clampList(arr: unknown, maxItems = 10, maxItemLen = 600): string[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .slice(0, maxItems)
    .map((item) => item.trim().slice(0, maxItemLen));
}

function optNumber(val: unknown, min: number, max: number): number | null {
  if (typeof val !== 'number' || !Number.isFinite(val)) return null;
  if (val < min || val > max) return null;
  return val;
}

function safeDocId(raw?: string): string {
  const cleaned = (raw || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 100);
  if (cleaned.length >= 4) return cleaned;
  return `rec_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

// ---------------------------------------------------------------------------
// Farmer Profile
// ---------------------------------------------------------------------------
export async function getFarmerProfile(uid: string): Promise<FarmerUserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      uid: String(d.uid ?? uid),
      fullName: String(d.fullName ?? ''),
      email: String(d.email ?? ''),
      mobileNumber: String(d.mobileNumber ?? ''),
      state: String(d.state ?? ''),
      district: String(d.district ?? ''),
      village: String(d.village ?? ''),
      preferredLanguage: String(d.preferredLanguage ?? 'en'),
      landAreaAcres: typeof d.landAreaAcres === 'number' ? d.landAreaAcres : null,
      mainCrops: Array.isArray(d.mainCrops) ? d.mainCrops.map(String) : [],
      createdAt: toIsoString(d.createdAt),
      updatedAt: toIsoString(d.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createFarmerProfile(
  uid: string,
  profile: Omit<FarmerUserProfile, 'uid' | 'createdAt' | 'updatedAt'>,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const payload: Record<string, unknown> = {
      uid,
      fullName: clampStr(profile.fullName, 120) || 'Farmer',
      email: clampStr(profile.email, 160),
      mobileNumber: clampStr(profile.mobileNumber, 20),
      state: clampStr(profile.state, 80),
      district: clampStr(profile.district, 80),
      village: clampStr(profile.village, 100),
      preferredLanguage: clampStr(profile.preferredLanguage, 12) || 'en',
      landAreaAcres: optNumber(profile.landAreaAcres, 0, 100000),
      mainCrops: clampList(profile.mainCrops, 10, 60),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateFarmerProfileDoc(
  uid: string,
  updates: Partial<Omit<FarmerUserProfile, 'uid' | 'createdAt' | 'updatedAt'>>,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.fullName !== undefined) {
      payload.fullName = clampStr(updates.fullName, 120) || 'Farmer';
    }
    if (updates.email !== undefined) {
      payload.email = clampStr(updates.email, 160);
    }
    if (updates.mobileNumber !== undefined) {
      payload.mobileNumber = clampStr(updates.mobileNumber, 20);
    }
    if (updates.state !== undefined) {
      payload.state = clampStr(updates.state, 80);
    }
    if (updates.district !== undefined) {
      payload.district = clampStr(updates.district, 80);
    }
    if (updates.village !== undefined) {
      payload.village = clampStr(updates.village, 100);
    }
    if (updates.preferredLanguage !== undefined) {
      payload.preferredLanguage = clampStr(updates.preferredLanguage, 12) || 'en';
    }
    if (updates.landAreaAcres !== undefined) {
      payload.landAreaAcres = optNumber(updates.landAreaAcres, 0, 100000);
    }
    if (updates.mainCrops !== undefined) {
      payload.mainCrops = clampList(updates.mainCrops, 10, 60);
    }
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------------------------------------------------------------------------
// Saved Field Locations
// ---------------------------------------------------------------------------
export async function listSavedFields(uid: string): Promise<SavedFieldRecord[]> {
  const path = `users/${uid}/fields`;
  try {
    const q = query(
      collection(db, 'users', uid, 'fields'),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(MAX_LIST_LIMIT),
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        name: String(d.name ?? ''),
        latitude: Number(d.latitude ?? 0),
        longitude: Number(d.longitude ?? 0),
        accuracyMeters: typeof d.accuracyMeters === 'number' ? d.accuracyMeters : null,
        village: d.village ? String(d.village) : undefined,
        mandal: d.mandal ? String(d.mandal) : undefined,
        district: d.district ? String(d.district) : undefined,
        state: d.state ? String(d.state) : undefined,
        source: d.source === 'gps' ? 'gps' : 'manual',
        consentGranted: Boolean(d.consentGranted),
        createdAt: toIsoString(d.createdAt),
        updatedAt: toIsoString(d.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveFieldLocation(
  uid: string,
  field: Omit<SavedFieldRecord, 'id' | 'createdAt' | 'updatedAt'> & { id?: string },
): Promise<SavedFieldRecord> {
  const id = safeDocId(field.id);
  const path = `users/${uid}/fields/${id}`;
  try {
    const payload: Record<string, unknown> = {
      ownerId: uid,
      name: clampStr(field.name, 100) || 'My Field',
      latitude: Math.max(-90, Math.min(90, field.latitude)),
      longitude: Math.max(-180, Math.min(180, field.longitude)),
      accuracyMeters: optNumber(field.accuracyMeters, 0, 100000),
      village: clampStr(field.village, 100),
      mandal: clampStr(field.mandal, 100),
      district: clampStr(field.district, 80),
      state: clampStr(field.state, 80),
      source: field.source === 'gps' ? 'gps' : 'manual',
      consentGranted: Boolean(field.consentGranted),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'users', uid, 'fields', id), payload);
    const now = new Date().toISOString();
    return {
      ...field,
      id,
      name: String(payload.name),
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteSavedField(uid: string, fieldId: string): Promise<void> {
  const path = `users/${uid}/fields/${fieldId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'fields', safeDocId(fieldId)));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Soil Analysis Records
// ---------------------------------------------------------------------------
export async function listSoilAnalyses(uid: string): Promise<SoilAnalysisRecord[]> {
  const path = `users/${uid}/soilAnalyses`;
  try {
    const q = query(
      collection(db, 'users', uid, 'soilAnalyses'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(MAX_LIST_LIMIT),
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      const createdAt = toIsoString(d.createdAt);
      return {
        id: docSnap.id,
        cropType: (d.cropType || 'Other Crop') as CropType,
        growthStage: (d.growthStage || 'vegetative') as CropGrowthStage,
        locationLabel: d.locationLabel ? String(d.locationLabel) : undefined,
        latitude: typeof d.latitude === 'number' ? d.latitude : null,
        longitude: typeof d.longitude === 'number' ? d.longitude : null,
        dataSource: (d.dataSource || 'photo_only') as SoilAnalysisRecord['dataSource'],
        soilType: (d.soilType || 'Unknown') as SoilTypeCategory,
        soilTypeSource: (d.soilTypeSource || 'unknown') as SoilAnalysisRecord['soilTypeSource'],
        fertilityStatus: (d.fertilityStatus || 'Soil Testing Required') as SoilFertilityStatus,
        ph: typeof d.ph === 'number' ? d.ph : null,
        nitrogen: typeof d.nitrogen === 'number' ? d.nitrogen : null,
        phosphorus: typeof d.phosphorus === 'number' ? d.phosphorus : null,
        potassium: typeof d.potassium === 'number' ? d.potassium : null,
        organicMatterPercent: typeof d.organicMatterPercent === 'number' ? d.organicMatterPercent : null,
        labUnit: d.labUnit ? String(d.labUnit) : 'kg/ha',
        visualObservations: Array.isArray(d.visualObservations) ? d.visualObservations.map(String) : [],
        recommendations: Array.isArray(d.recommendations) ? d.recommendations.map(String) : [],
        uncertaintyNote: String(d.uncertaintyNote ?? ''),
        languageCode: d.languageCode ? String(d.languageCode) : undefined,
        fileName: d.fileName ? String(d.fileName) : undefined,
        analyzedAt: createdAt,
        createdAt,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveSoilAnalysis(
  uid: string,
  record: SoilAnalysisRecord,
): Promise<string> {
  const id = safeDocId(record.id);
  const path = `users/${uid}/soilAnalyses/${id}`;
  try {
    const payload: Record<string, unknown> = {
      ownerId: uid,
      locationLabel: clampStr(record.locationLabel, 200),
      latitude: optNumber(record.latitude, -90, 90),
      longitude: optNumber(record.longitude, -180, 180),
      cropType: clampStr(record.cropType, 60) || 'Other Crop',
      growthStage: clampStr(record.growthStage, 40) || 'vegetative',
      dataSource: record.dataSource,
      soilType: record.soilType,
      soilTypeSource: record.soilTypeSource,
      fertilityStatus: record.fertilityStatus,
      ph: optNumber(record.ph, 0, 14),
      nitrogen: optNumber(record.nitrogen, 0, 10000),
      phosphorus: optNumber(record.phosphorus, 0, 10000),
      potassium: optNumber(record.potassium, 0, 10000),
      organicMatterPercent: optNumber(record.organicMatterPercent, 0, 100),
      labUnit: clampStr(record.labUnit, 40) || 'kg/ha',
      visualObservations: clampList(record.visualObservations, 10, 600),
      recommendations: clampList(record.recommendations, 10, 600),
      uncertaintyNote: clampStr(record.uncertaintyNote, 600),
      languageCode: clampStr(record.languageCode, 12) || 'en',
      fileName: clampStr(record.fileName, 160),
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'users', uid, 'soilAnalyses', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteSoilAnalysis(uid: string, recordId: string): Promise<void> {
  const path = `users/${uid}/soilAnalyses/${recordId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'soilAnalyses', safeDocId(recordId)));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Water Management Records
// ---------------------------------------------------------------------------
export async function listWaterRecords(uid: string): Promise<WaterManagementRecord[]> {
  const path = `users/${uid}/waterRecords`;
  try {
    const q = query(
      collection(db, 'users', uid, 'waterRecords'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(MAX_LIST_LIMIT),
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        cropType: (d.cropType || 'Other Crop') as CropType,
        fieldAreaAcres: Number(d.fieldAreaAcres ?? 1),
        soilType: (d.soilType || 'Unknown') as SoilTypeCategory,
        growthStage: (d.growthStage || 'vegetative') as CropGrowthStage,
        irrigationMethod: (d.irrigationMethod || 'drip') as IrrigationMethod,
        lastIrrigationDate: d.lastIrrigationDate ? String(d.lastIrrigationDate) : undefined,
        waterSuppliedUnit: d.waterSuppliedUnit === 'mm' ? 'mm' : 'litres',
        waterSuppliedValue: typeof d.waterSuppliedValue === 'number' ? d.waterSuppliedValue : null,
        waterSuppliedMm: typeof d.waterSuppliedMm === 'number' ? d.waterSuppliedMm : null,
        estimatedRequiredMm: typeof d.estimatedRequiredMm === 'number' ? d.estimatedRequiredMm : null,
        estimatedRequiredLitres:
          typeof d.estimatedRequiredLitres === 'number' ? d.estimatedRequiredLitres : null,
        differenceMm: typeof d.differenceMm === 'number' ? d.differenceMm : null,
        soilMoisturePercent: typeof d.soilMoisturePercent === 'number' ? d.soilMoisturePercent : null,
        rainfallMm: typeof d.rainfallMm === 'number' ? d.rainfallMm : null,
        supplyStatus: (d.supplyStatus || 'Insufficient Data') as WaterSupplyStatus,
        requirementSource: (d.requirementSource || 'estimated_baseline') as WaterManagementRecord['requirementSource'],
        recommendations: Array.isArray(d.recommendations) ? d.recommendations.map(String) : [],
        languageCode: d.languageCode ? String(d.languageCode) : undefined,
        createdAt: toIsoString(d.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveWaterRecord(
  uid: string,
  record: WaterManagementRecord,
): Promise<string> {
  const id = safeDocId(record.id);
  const path = `users/${uid}/waterRecords/${id}`;
  try {
    const payload: Record<string, unknown> = {
      ownerId: uid,
      cropType: clampStr(record.cropType, 60) || 'Other Crop',
      fieldAreaAcres: Math.max(0.01, Math.min(100000, record.fieldAreaAcres)),
      soilType: record.soilType,
      growthStage: clampStr(record.growthStage, 40) || 'vegetative',
      irrigationMethod: clampStr(record.irrigationMethod, 40) || 'drip',
      lastIrrigationDate: clampStr(record.lastIrrigationDate, 30),
      waterSuppliedUnit: record.waterSuppliedUnit === 'mm' ? 'mm' : 'litres',
      waterSuppliedValue: optNumber(record.waterSuppliedValue, 0, 100000000),
      waterSuppliedMm: optNumber(record.waterSuppliedMm, 0, 5000),
      estimatedRequiredMm: optNumber(record.estimatedRequiredMm, 0, 5000),
      estimatedRequiredLitres: optNumber(record.estimatedRequiredLitres, 0, 1000000000),
      differenceMm: optNumber(record.differenceMm, -5000, 5000),
      soilMoisturePercent: optNumber(record.soilMoisturePercent, 0, 100),
      rainfallMm: optNumber(record.rainfallMm, 0, 2000),
      supplyStatus: record.supplyStatus,
      requirementSource: record.requirementSource,
      recommendations: clampList(record.recommendations, 10, 600),
      languageCode: clampStr(record.languageCode, 12) || 'en',
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'users', uid, 'waterRecords', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteWaterRecord(uid: string, recordId: string): Promise<void> {
  const path = `users/${uid}/waterRecords/${recordId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'waterRecords', safeDocId(recordId)));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Crop Analysis Metadata (NO base64 image blobs stored in Firestore)
// ---------------------------------------------------------------------------
export async function listCropAnalysesMeta(uid: string): Promise<AnalyzedPhotoRecord[]> {
  const path = `users/${uid}/cropAnalyses`;
  try {
    const q = query(
      collection(db, 'users', uid, 'cropAnalyses'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(MAX_LIST_LIMIT),
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      const createdAt = toIsoString(d.createdAt);
      const hasCoords = typeof d.latitude === 'number' && typeof d.longitude === 'number';
      return {
        id: docSnap.id,
        fileName: String(d.fileName ?? ''),
        mimeType: 'image/jpeg',
        fileSizeBytes: 0,
        previewDataUrl: '', // Kept local only
        zoneId: String(d.zoneId ?? ''),
        zoneLabel: String(d.zoneLabel ?? ''),
        cropType: (d.cropType || 'Other Crop') as CropType,
        uploadedAt: createdAt,
        isSampleAsset: false,
        analysisLanguageCode: d.languageCode ? String(d.languageCode) : undefined,
        location: hasCoords
          ? {
              latitude: d.latitude,
              longitude: d.longitude,
              village: d.locationLabel ? String(d.locationLabel) : undefined,
              source: 'gps',
              capturedAt: createdAt,
            }
          : undefined,
        analysis: {
          isPhotoClear: true,
          clarityMessage: '',
          identifiedCrop: String(d.identifiedCrop ?? d.cropType ?? ''),
          cropConfidence: (d.confidenceLevel || 'low') as 'low' | 'medium' | 'high',
          likelyProblem: String(d.likelyProblem ?? ''),
          problemType: (d.problemType || 'unclear') as AnalyzedPhotoRecord['analysis']['problemType'],
          severity: (d.severity || 'low') as AnalyzedPhotoRecord['analysis']['severity'],
          confidenceLevel: (d.confidenceLevel || 'low') as 'low' | 'medium' | 'high',
          confidencePercent: typeof d.confidencePercent === 'number' ? d.confidencePercent : null,
          healthScore: typeof d.healthScore === 'number' ? d.healthScore : null,
          confirmedObservations: Array.isArray(d.confirmedObservations)
            ? d.confirmedObservations.map(String)
            : [],
          possiblePredictions: [],
          possibleCauses: Array.isArray(d.possibleCauses) ? d.possibleCauses.map(String) : [],
          preventiveMeasures: Array.isArray(d.preventiveMeasures)
            ? d.preventiveMeasures.map(String)
            : [],
          visibleObservations: Array.isArray(d.confirmedObservations)
            ? d.confirmedObservations.map(String)
            : [],
          possibleSymptoms: [],
          uncertainty: String(d.uncertainty ?? ''),
          suggestedInspectionSteps: Array.isArray(d.suggestedInspectionSteps)
            ? d.suggestedInspectionSteps.map(String)
            : [],
          visualCondition: (d.visualCondition || 'monitor') as AnalyzedPhotoRecord['analysis']['visualCondition'],
          summary: String(d.summary ?? ''),
          disclaimer: '',
          analyzedAt: createdAt,
          modelName: 'cloud-saved',
          languageCode: d.languageCode ? String(d.languageCode) : undefined,
        },
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCropAnalysisMeta(
  uid: string,
  record: AnalyzedPhotoRecord,
): Promise<string> {
  const id = safeDocId(record.id);
  const path = `users/${uid}/cropAnalyses/${id}`;
  try {
    const locationLabel = [record.location?.village, record.location?.district, record.location?.state]
      .filter(Boolean)
      .join(', ');
    const payload: Record<string, unknown> = {
      ownerId: uid,
      zoneId: clampStr(record.zoneId, 80),
      zoneLabel: clampStr(record.zoneLabel, 120),
      cropType: clampStr(record.cropType, 60) || 'Other Crop',
      fileName: clampStr(record.fileName, 160),
      identifiedCrop: clampStr(record.analysis.identifiedCrop, 120),
      likelyProblem: clampStr(record.analysis.likelyProblem, 260),
      problemType: record.analysis.problemType,
      visualCondition: record.analysis.visualCondition,
      severity: record.analysis.severity,
      confidenceLevel: record.analysis.confidenceLevel,
      confidencePercent: optNumber(record.analysis.confidencePercent, 0, 100),
      healthScore: optNumber(record.analysis.healthScore, 0, 100),
      summary: clampStr(record.analysis.summary, 1200),
      confirmedObservations: clampList(record.analysis.confirmedObservations, 10, 600),
      possibleCauses: clampList(record.analysis.possibleCauses, 10, 600),
      preventiveMeasures: clampList(record.analysis.preventiveMeasures, 10, 600),
      suggestedInspectionSteps: clampList(record.analysis.suggestedInspectionSteps, 10, 600),
      uncertainty: clampStr(record.analysis.uncertainty, 800),
      languageCode: clampStr(record.analysisLanguageCode ?? record.analysis.languageCode, 12) || 'en',
      latitude: optNumber(record.location?.latitude, -90, 90),
      longitude: optNumber(record.location?.longitude, -180, 180),
      locationLabel: clampStr(locationLabel, 200),
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'users', uid, 'cropAnalyses', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCropAnalysisMeta(uid: string, recordId: string): Promise<void> {
  const path = `users/${uid}/cropAnalyses/${recordId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'cropAnalyses', safeDocId(recordId)));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Real Sentinel-2 Satellite History Records
// ---------------------------------------------------------------------------
export async function listSatelliteHistory(uid: string): Promise<SatelliteHistoryRecord[]> {
  const path = `users/${uid}/satelliteHistory`;
  try {
    const q = query(
      collection(db, 'users', uid, 'satelliteHistory'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(MAX_LIST_LIMIT),
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        sceneId: String(d.sceneId ?? ''),
        platform: String(d.platform ?? 'Sentinel-2'),
        acquisitionDate: String(d.acquisitionDate ?? ''),
        latitude: Number(d.latitude ?? 0),
        longitude: Number(d.longitude ?? 0),
        cloudCoverPercent: typeof d.cloudCoverPercent === 'number' ? d.cloudCoverPercent : null,
        avgNdvi: typeof d.avgNdvi === 'number' ? d.avgNdvi : null,
        minNdvi: typeof d.minNdvi === 'number' ? d.minNdvi : null,
        maxNdvi: typeof d.maxNdvi === 'number' ? d.maxNdvi : null,
        formula: String(d.formula ?? '(B8-B4)/(B8+B4)'),
        createdAt: toIsoString(d.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveSatelliteHistoryRecord(
  uid: string,
  record: Omit<SatelliteHistoryRecord, 'id' | 'createdAt'> & { id?: string },
): Promise<string> {
  const id = safeDocId(record.id ?? `sat_${record.sceneId.slice(-24)}`);
  const path = `users/${uid}/satelliteHistory/${id}`;
  try {
    const payload: Record<string, unknown> = {
      ownerId: uid,
      sceneId: clampStr(record.sceneId, 180) || 'scene',
      platform: clampStr(record.platform, 60) || 'Sentinel-2',
      acquisitionDate: clampStr(record.acquisitionDate, 40),
      latitude: Math.max(-90, Math.min(90, record.latitude)),
      longitude: Math.max(-180, Math.min(180, record.longitude)),
      cloudCoverPercent: optNumber(record.cloudCoverPercent, 0, 100),
      avgNdvi: optNumber(record.avgNdvi, -1, 1),
      minNdvi: optNumber(record.minNdvi, -1, 1),
      maxNdvi: optNumber(record.maxNdvi, -1, 1),
      formula: clampStr(record.formula, 40) || '(B8-B4)/(B8+B4)',
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'users', uid, 'satelliteHistory', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
