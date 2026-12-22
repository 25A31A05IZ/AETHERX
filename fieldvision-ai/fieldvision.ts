export type PageId =
  | 'landing'
  | 'dashboard'
  | 'satellite'
  | 'photo-analysis'
  | 'soil'
  | 'water'
  | 'combined'
  | 'history'
  | 'recommendations'
  | 'profile'
  | 'language'
  | 'settings'
  | 'auth'
  | 'auth-action';

export type ThemePreference = 'light' | 'dark' | 'system';
export type TempUnit = 'C' | 'F';
export type DateFormatPreference = 'DD MMM YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD';

export interface AppSettings {
  theme: ThemePreference;
  tempUnit: TempUnit;
  dateFormat: DateFormatPreference;
  notifyHighRisk: boolean;
  notifyWeatherRisk: boolean;
  notifyScanComplete: boolean;
}

export interface ActivityLogItem {
  id: string;
  type: 'scan' | 'location' | 'profile' | 'satellite' | 'checklist' | 'soil' | 'water' | 'auth';
  title: string;
  detail: string;
  timestamp: string;
}

export type FieldStatus = 'healthy' | 'monitor' | 'needs_inspection';

export type ConfidenceLevel = 'low' | 'medium' | 'high';

export type SeverityLevel = 'none' | 'low' | 'medium' | 'high';

export type ProblemCategory =
  | 'none'
  | 'disease'
  | 'pest'
  | 'nutrient_deficiency'
  | 'environmental_stress'
  | 'unclear';

export type CropType = string;

export interface FarmerProfile {
  name: string;
  photoDataUrl?: string;
  state: string;
  district: string;
  village: string;
  mobileNumber: string;
  landAreaAcres: number;
  mainCrops: CropType[];
  preferredLanguage: string;
  updatedAt: string;
}

export interface LiveGpsCoords {
  latitude: number;
  longitude: number;
  accuracyMeters?: number;
  heading?: number | null;
  speed?: number | null;
  timestamp: string;
}

export interface LocalWeatherData {
  temperatureC: number | null;
  humidityPercent: number | null;
  precipitationMm: number | null;
  windSpeedKmh: number | null;
  weatherCode: number | null;
  forecast3DayRainMm: number | null;
  maxTempTodayC: number | null;
  minTempTodayC: number | null;
  observedAt: string;
  source: 'open-meteo';
}

export interface FieldLocation {
  latitude: number;
  longitude: number;
  accuracyMeters?: number;
  village?: string;
  mandal?: string;
  district?: string;
  state?: string;
  source: 'gps' | 'manual';
  consentGranted: boolean;
  updatedAt: string;
}

export interface PhotoLocation {
  latitude: number;
  longitude: number;
  accuracyMeters?: number;
  village?: string;
  mandal?: string;
  district?: string;
  state?: string;
  source: 'gps' | 'manual' | 'field_default';
  capturedAt: string;
}

export interface Sentinel2Scene {
  id: string;
  acquisitionDate: string;
  cloudCoverPercent: number | null;
  platform: string;
  thumbnailUrl?: string;
  previewUrl?: string;
  bbox?: [number, number, number, number];
  sourceProvider: 'earth-search-stac' | 'earth-engine' | 'sentinel-hub';
  tileUrlTemplate?: string;
  ndviAvailable: boolean;
  sunElevation?: number | null;
}

export interface SatelliteServiceStatus {
  earthEngineConfigured: boolean;
  sentinelHubConfigured: boolean;
  openStacEnabled: boolean;
  activeMode: 'earth-engine-sentinel2' | 'sentinel-hub' | 'open-stac-metadata' | 'demo';
  messageCode: string;
}

export type GeeErrorCode =
  | 'GEE_NOT_CONFIGURED'
  | 'GEE_INVALID_PROJECT_ID'
  | 'GEE_INVALID_SERVICE_ACCOUNT'
  | 'GEE_INVALID_PRIVATE_KEY'
  | 'GEE_AUTH_FAILED'
  | 'GEE_NO_IMAGES'
  | 'GEE_CLOUDY_IMAGES'
  | 'GEE_API_ERROR'
  | 'GEE_TIMEOUT'
  | 'INVALID_COORDS';

export interface GeeConfigStatus {
  configured: boolean;
  hasProjectId: boolean;
  hasServiceAccountEmail: boolean;
  hasPrivateKey: boolean;
  missingVariables: string[];
  validationErrorCode?: GeeErrorCode;
}

export interface GeeNdviData {
  source: 'google-earth-engine';
  dataset: 'COPERNICUS/S2_SR_HARMONIZED';
  sceneId: string;
  platform: string;
  acquisitionDate: string;
  cloudCoverPercent: number | null;
  isCloudy: boolean;
  avgNdvi: number | null;
  minNdvi: number | null;
  maxNdvi: number | null;
  validPixelEstimate: number | null;
  aoiBounds: {
    south: number;
    west: number;
    north: number;
    east: number;
  };
  ndviLayer: {
    formula: string;
    bands: ['B8', 'B4'];
    min: number;
    max: number;
    palette: string[];
    tileUrlTemplate: string | null;
  };
  rgbLayer: {
    bands: ['B4', 'B3', 'B2'];
    tileUrlTemplate: string | null;
  };
  fetchedAt: string;
}

export interface GeeNdviResponse {
  ok: boolean;
  data?: GeeNdviData;
  errorCode?: GeeErrorCode;
  message?: string;
  missingVariables?: string[];
  minCloudCoverFound?: number | null;
  totalScenesInWindow?: number;
  searchedDays?: number;
  maxCloudPercent?: number;
}

export interface NdviCell {
  id: string;
  row: number;
  col: number;
  zoneId: string;
  zoneLabel: string;
  ndvi: number;
  note: string;
}

export interface SatelliteObservation {
  date: string;
  displayDate: string;
  shortDate: string;
  sourceLabel: string;
  cloudNote: string;
  rainfallMmRecent: number;
  avgTempC: number;
  cells: NdviCell[];
}

export interface FieldZone {
  id: string;
  name: string;
  crop: CropType;
  areaAcres: number;
  irrigationType: string;
  soilType: string;
  rowRange: [number, number];
  colRange: [number, number];
  defaultNote: string;
}

export interface FarmProfile {
  id: string;
  name: string;
  location: string;
  coordinatesLabel: string;
  totalAreaAcres: number;
  primaryCrops: string[];
  seasonLabel: string;
  zones: FieldZone[];
}

export interface PossibleSymptom {
  label: string;
  likelihoodNote: string;
}

export interface GroundedSource {
  url: string;
  title?: string;
}

export interface VerifiedProductGuidance {
  nameOrIngredient: string;
  targetUse: string;
  approvedInstructions: string;
  safetyPrecautions: string;
  harvestWaitingPeriod: string;
  restrictions: string;
}

export interface TreatmentGuidance {
  immediateSteps: string[];
  safeManagement: string[];
  preventionMethods: string[];
  waterNutrientGuidance: string[];
  monitorAgainWhen: string;
  whyRecommended: string;
  ipmOptions: string[];
  chemicalGuidanceNote: string;
  verifiedProducts: VerifiedProductGuidance[];
  expertReferralNeeded: boolean;
  safetyWarning: string;
  sources: GroundedSource[];
  groundedWithSearch: boolean;
  generatedAt: string;
  languageCode?: string;
}

export interface PhotoAnalysisResult {
  isPhotoClear: boolean;
  clarityMessage: string;
  identifiedCrop: string;
  cropConfidence: ConfidenceLevel;
  likelyProblem: string;
  problemType: ProblemCategory;
  severity: SeverityLevel;
  confidenceLevel: ConfidenceLevel;
  confidencePercent?: number | null;
  healthScore?: number | null;
  confirmedObservations: string[];
  possiblePredictions: PossibleSymptom[];
  possibleCauses?: string[];
  preventiveMeasures?: string[];
  visibleObservations: string[];
  possibleSymptoms: PossibleSymptom[];
  uncertainty: string;
  suggestedInspectionSteps: string[];
  visualCondition: FieldStatus;
  summary: string;
  disclaimer: string;
  analyzedAt: string;
  modelName: string;
  languageCode?: string;
  alternativeCrops?: string[];
  cropIdentificationStatus?: 'matched' | 'mismatch' | 'inconclusive' | 'unconfirmed';
  cropMismatch?: boolean;
  unsupportedCropWarning?: boolean;
  expertVerificationRequired?: boolean;
  expertVerificationReason?: string;
  soilVisibleInPhoto?: boolean;
  visibleSoilTypeGuess?: SoilTypeCategory;
  visibleSoilCharacteristics?: string[];
  visibleWaterStressSigns?: string[];
  possibleUnderwatering?: string;
  possibleOverwatering?: string;
  treatmentGuidance?: TreatmentGuidance;
}

export interface AnalyzedPhotoRecord {
  id: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  previewDataUrl: string;
  zoneId: string;
  zoneLabel: string;
  cropType: CropType;
  uploadedAt: string;
  isSampleAsset: boolean;
  analysisLanguageCode?: string;
  location?: PhotoLocation;
  analysis: PhotoAnalysisResult;
  growthStage?: CropGrowthStage;
  soilResult?: SoilAnalysisRecord;
  waterResult?: WaterManagementRecord;
  photoCount?: number;
  sourceFileNames?: string[];
  additionalImages?: string[];
}

export interface CombinedZoneEvaluation {
  zone: FieldZone;
  observationDate: string;
  avgNdvi: number;
  minNdvi: number;
  maxNdvi: number;
  ndviTrendDelta: number | null;
  satelliteStatus: FieldStatus;
  latestPhoto: AnalyzedPhotoRecord | null;
  combinedStatus: FieldStatus;
  headline: string;
  rationale: string;
  basisLabel: string;
  caveats: string[];
}

export interface ChecklistItem {
  id: string;
  category: 'water' | 'soil' | 'symptoms';
  title: string;
  detail: string;
  priority: 'high' | 'normal';
}

export interface ZoneRecommendation {
  zoneId: string;
  zoneName: string;
  status: FieldStatus;
  plainSummary: string;
  watchReason: string;
  checks: ChecklistItem[];
  sourceNote: string;
}

export interface ApiErrorPayload {
  error: string;
  code?: string;
}

export type SoilTypeCategory = 'Sandy' | 'Clay' | 'Silt' | 'Loamy' | 'Unknown';

export type SoilFertilityStatus =
  | 'Fertile'
  | 'Moderately Fertile'
  | 'Low Fertility'
  | 'Soil Testing Required';

export type CropGrowthStage = 'initial' | 'vegetative' | 'flowering' | 'maturity';

export type IrrigationMethod =
  | 'drip'
  | 'sprinkler'
  | 'furrow'
  | 'flood'
  | 'rainfed'
  | 'other';

export type WaterSupplyStatus =
  | 'Water Supplied'
  | 'No Irrigation Recorded'
  | 'Insufficient Data'
  | 'Monitoring Required';

export interface SoilTestInput {
  ph?: number | null;
  nitrogen?: number | null;
  phosphorus?: number | null;
  potassium?: number | null;
  organicMatterPercent?: number | null;
  labUnit?: string;
}

export interface SoilAnalysisResult {
  soilType: SoilTypeCategory;
  soilTypeSource: 'visual_estimate' | 'lab_measured' | 'unknown';
  fertilityStatus: SoilFertilityStatus;
  dataSource: 'photo_only' | 'lab_test' | 'combined';
  visualObservations: string[];
  recommendations: string[];
  uncertaintyNote: string;
  ph: number | null;
  nitrogen: number | null;
  phosphorus: number | null;
  potassium: number | null;
  organicMatterPercent: number | null;
  labUnit: string;
  languageCode?: string;
  analyzedAt: string;
}

export interface SoilAnalysisRecord extends SoilAnalysisResult {
  id: string;
  cropType: CropType;
  growthStage: CropGrowthStage;
  locationLabel?: string;
  latitude?: number | null;
  longitude?: number | null;
  fileName?: string;
  previewDataUrl?: string;
  createdAt: string;
}

export interface WaterManagementRecord {
  id: string;
  cropType: CropType;
  fieldAreaAcres: number;
  soilType: SoilTypeCategory;
  growthStage: CropGrowthStage;
  irrigationMethod: IrrigationMethod;
  lastIrrigationDate?: string;
  waterSuppliedUnit: 'litres' | 'mm';
  waterSuppliedValue: number | null;
  waterSuppliedMm: number | null;
  waterSuppliedLitres?: number | null;
  estimatedRequiredMm: number | null;
  estimatedRequiredLitres: number | null;
  differenceMm: number | null;
  differenceLitres?: number | null;
  soilMoisturePercent: number | null;
  rainfallMm: number | null;
  supplyStatus: WaterSupplyStatus;
  requirementSource: 'estimated_weather' | 'estimated_baseline' | 'insufficient_data';
  missingFields?: string[];
  daysSinceLastIrrigation?: number | null;
  maxTempC?: number | null;
  humidityPercent?: number | null;
  recommendations: string[];
  languageCode?: string;
  createdAt: string;
}

export interface SavedFieldRecord {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  accuracyMeters?: number | null;
  village?: string;
  mandal?: string;
  district?: string;
  state?: string;
  source: 'gps' | 'manual';
  consentGranted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SatelliteHistoryRecord {
  id: string;
  sceneId: string;
  platform: string;
  acquisitionDate: string;
  latitude: number;
  longitude: number;
  cloudCoverPercent: number | null;
  avgNdvi: number | null;
  minNdvi: number | null;
  maxNdvi: number | null;
  formula: string;
  createdAt: string;
}

export interface FarmerUserProfile {
  uid: string;
  fullName: string;
  email: string;
  mobileNumber: string;
  state: string;
  district: string;
  village: string;
  preferredLanguage: string;
  landAreaAcres?: number | null;
  mainCrops?: string[];
  createdAt: string;
  updatedAt: string;
}
