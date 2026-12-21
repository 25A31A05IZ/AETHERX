import { useCallback, useEffect, useMemo, useState } from 'react';
import { Camera, CheckCircle2, LogIn, Menu, Mic, Moon, Square, Sun, UserRound } from 'lucide-react';
import {
  DEFAULT_COMPARE_DATE,
  DEFAULT_OBSERVATION_DATE,
  DEFAULT_SELECTED_ZONE_ID,
  DEMO_FARM,
  DEMO_SATELLITE_OBSERVATIONS,
} from './data/demoData';
import type {
  ActivityLogItem,
  AnalyzedPhotoRecord,
  FarmerProfile,
  FieldLocation,
  GeeConfigStatus,
  GeeNdviResponse,
  LocalWeatherData,
  PageId,
  PhotoAnalysisResult,
  SatelliteHistoryRecord,
  SavedFieldRecord,
  SoilAnalysisRecord,
  TreatmentGuidance,
  WaterManagementRecord,
} from './types/fieldvision';
import {
  fetchGeeSentinel2Ndvi,
  fetchGeeStatus,
} from './services/satelliteProvider';
import { evaluateZone } from './utils/combinedAnalysis';
import { useLanguage } from './contexts/LanguageContext';
import { useSettings } from './contexts/SettingsContext';
import { useAuth } from './contexts/AuthContext';
import {
  deleteCropAnalysisMeta,
  deleteSavedField,
  deleteSoilAnalysis,
  deleteWaterRecord,
  listSavedFields,
  listSatelliteHistory,
  listSoilAnalyses,
  listWaterRecords,
  saveCropAnalysisMeta,
  saveFieldLocation,
  saveSatelliteHistoryRecord,
  saveSoilAnalysis,
  saveWaterRecord,
} from './firebase/firestoreService';
import { useSpeechPlayer } from './utils/speechPlayer';
import { Sidebar } from './components/Sidebar';
import { FieldVisionLogo } from './components/Logo';
import { LanguageSelector } from './components/LanguageSelector';
import { VoiceAssistant } from './components/VoiceAssistant';
import { LocationConsentModal } from './components/LocationConsentModal';
import { LandingPage } from './pages/LandingPage';
import { DashboardPage } from './pages/DashboardPage';
import { SatelliteMonitoringPage } from './pages/SatelliteMonitoringPage';
import { CropPhotoAnalysisPage } from './pages/CropPhotoAnalysisPage';
import { CombinedAnalysisPage } from './pages/CombinedAnalysisPage';
import { HistoryPage } from './pages/HistoryPage';
import { RecommendationsPage } from './pages/RecommendationsPage';
import { FarmerProfilePage } from './pages/FarmerProfilePage';
import { LanguageSelectionPage } from './pages/LanguageSelectionPage';
import { SettingsPage } from './pages/SettingsPage';
import { AuthPage } from './pages/AuthPage';
import { AuthActionPage, type FirebaseActionParams } from './pages/AuthActionPage';
import { SoilAnalysisPage } from './pages/SoilAnalysisPage';
import { WaterManagementPage } from './pages/WaterManagementPage';

function readInitialFirebaseAction(): FirebaseActionParams | null {
  try {
    const sp = new URLSearchParams(window.location.search);
    const mode = sp.get('mode')?.trim() ?? '';
    const oobCode = sp.get('oobCode')?.trim() ?? '';
    // Only open AuthActionPage when Firebase action parameters (mode + oobCode) are present
    if (
      oobCode &&
      (mode === 'resetPassword' || mode === 'verifyEmail' || mode === 'recoverEmail')
    ) {
      return {
        mode,
        oobCode,
        continueUrl: sp.get('continueUrl') ?? undefined,
      };
    }
  } catch {
    // Ignore URL parsing errors
  }
  return null;
}

function isBareAuthActionRedirect(): boolean {
  try {
    return window.location.pathname === '/auth/action' && !readInitialFirebaseAction();
  } catch {
    return false;
  }
}

const STORAGE_KEY = 'fieldvision_demo_state_v1';
const PROFILE_STORAGE_KEY = 'fieldvision_farmer_profile_v1';
const LOCATION_STORAGE_KEY = 'fieldvision_field_location_v1';
const ACTIVITIES_STORAGE_KEY = 'fieldvision_activities_v1';

function loadActivities(): ActivityLogItem[] {
  try {
    const raw = localStorage.getItem(ACTIVITIES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as ActivityLogItem[]).slice(0, 30) : [];
  } catch {
    return [];
  }
}

function loadFieldLocation(): FieldLocation | null {
  try {
    const raw = localStorage.getItem(LOCATION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FieldLocation>;
    if (
      parsed.consentGranted === true &&
      (parsed.source === 'gps' || parsed.source === 'manual') &&
      typeof parsed.latitude === 'number' &&
      typeof parsed.longitude === 'number' &&
      Number.isFinite(parsed.latitude) &&
      Number.isFinite(parsed.longitude) &&
      parsed.latitude >= -90 &&
      parsed.latitude <= 90 &&
      parsed.longitude >= -180 &&
      parsed.longitude <= 180
    ) {
      return {
        latitude: parsed.latitude,
        longitude: parsed.longitude,
        accuracyMeters:
          typeof parsed.accuracyMeters === 'number' ? parsed.accuracyMeters : undefined,
        village: typeof parsed.village === 'string' ? parsed.village.slice(0, 80) : undefined,
        mandal: typeof parsed.mandal === 'string' ? parsed.mandal.slice(0, 80) : undefined,
        district: typeof parsed.district === 'string' ? parsed.district.slice(0, 60) : undefined,
        state: typeof parsed.state === 'string' ? parsed.state.slice(0, 60) : undefined,
        source: parsed.source,
        consentGranted: true,
        updatedAt:
          typeof parsed.updatedAt === 'string'
            ? parsed.updatedAt
            : new Date().toISOString(),
      };
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

interface PersistedState {
  photos: AnalyzedPhotoRecord[];
  checkedTaskIds: string[];
  selectedDate: string;
  compareDate: string;
  selectedZoneId: string;
}

function isSafeImageDataUrl(url: unknown): url is string {
  return (
    typeof url === 'string' &&
    /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(url)
  );
}

function loadFarmerProfile(): FarmerProfile | null {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FarmerProfile>;
    if (!parsed || typeof parsed.name !== 'string' || !parsed.name.trim()) {
      return null;
    }
    return {
      name: parsed.name.trim().slice(0, 80),
      photoDataUrl: isSafeImageDataUrl(parsed.photoDataUrl)
        ? parsed.photoDataUrl
        : undefined,
      state: typeof parsed.state === 'string' ? parsed.state.slice(0, 60) : '',
      district: typeof parsed.district === 'string' ? parsed.district.slice(0, 60) : '',
      village: typeof parsed.village === 'string' ? parsed.village.slice(0, 80) : '',
      mobileNumber:
        typeof parsed.mobileNumber === 'string'
          ? parsed.mobileNumber.replace(/\D/g, '').slice(0, 10)
          : '',
      landAreaAcres:
        typeof parsed.landAreaAcres === 'number' && parsed.landAreaAcres > 0
          ? parsed.landAreaAcres
          : 0,
      mainCrops: Array.isArray(parsed.mainCrops) && parsed.mainCrops.length > 0
        ? parsed.mainCrops
        : ['Paddy (Rice)'],
      preferredLanguage:
        typeof parsed.preferredLanguage === 'string' ? parsed.preferredLanguage : 'te',
      updatedAt:
        typeof parsed.updatedAt === 'string'
          ? parsed.updatedAt
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function loadPersistedState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) throw new Error('empty');
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    const safePhotos = Array.isArray(parsed.photos)
      ? parsed.photos.filter(
          (item): item is AnalyzedPhotoRecord =>
            Boolean(item) &&
            typeof item === 'object' &&
            isSafeImageDataUrl((item as AnalyzedPhotoRecord).previewDataUrl),
        )
      : [];
    return {
      photos: safePhotos,
      checkedTaskIds: Array.isArray(parsed.checkedTaskIds)
        ? parsed.checkedTaskIds
        : [],
      selectedDate:
        typeof parsed.selectedDate === 'string' &&
        DEMO_SATELLITE_OBSERVATIONS.some((o) => o.date === parsed.selectedDate)
          ? parsed.selectedDate
          : DEFAULT_OBSERVATION_DATE,
      compareDate:
        typeof parsed.compareDate === 'string' &&
        DEMO_SATELLITE_OBSERVATIONS.some((o) => o.date === parsed.compareDate)
          ? parsed.compareDate
          : DEFAULT_COMPARE_DATE,
      selectedZoneId:
        typeof parsed.selectedZoneId === 'string' &&
        DEMO_FARM.zones.some((z) => z.id === parsed.selectedZoneId)
          ? parsed.selectedZoneId
          : DEFAULT_SELECTED_ZONE_ID,
    };
  } catch {
    return {
      photos: [],
      checkedTaskIds: [],
      selectedDate: DEFAULT_OBSERVATION_DATE,
      compareDate: DEFAULT_COMPARE_DATE,
      selectedZoneId: DEFAULT_SELECTED_ZONE_ID,
    };
  }
}

export default function App() {
  const { t, resetLanguage, translationNotice, translationFailed, retryTranslation } =
    useLanguage();
  const { settings, updateSettings, isDarkActive } = useSettings();
  const { user, logout, saveCloudProfile } = useAuth();
  const speech = useSpeechPlayer();
  const initial = useMemo(() => loadPersistedState(), []);
  const [farmerProfile, setFarmerProfile] = useState<FarmerProfile | null>(() =>
    loadFarmerProfile(),
  );
  const [fieldLocation, setFieldLocation] = useState<FieldLocation | null>(() =>
    loadFieldLocation(),
  );
  const [activities, setActivities] = useState<ActivityLogItem[]>(() => loadActivities());
  const [soilRecords, setSoilRecords] = useState<SoilAnalysisRecord[]>([]);
  const [waterRecords, setWaterRecords] = useState<WaterManagementRecord[]>([]);
  const [savedFields, setSavedFields] = useState<SavedFieldRecord[]>([]);
  const [satelliteHistory, setSatelliteHistory] = useState<SatelliteHistoryRecord[]>([]);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [firebaseAction, setFirebaseAction] = useState<FirebaseActionParams | null>(() =>
    readInitialFirebaseAction(),
  );
  const [authInitialTab, setAuthInitialTab] = useState<'login' | 'register' | 'reset'>('login');
  const [authInitialEmail, setAuthInitialEmail] = useState('');
  const [activePage, setActivePage] = useState<PageId>(() => {
    if (readInitialFirebaseAction()) return 'auth-action';
    if (isBareAuthActionRedirect()) {
      try {
        window.history.replaceState({}, document.title, '/');
      } catch {
        // Ignore history restrictions
      }
      return 'auth';
    }
    return 'landing';
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [voiceInitialPrompt, setVoiceInitialPrompt] = useState<string | null>(null);

  const [selectedDate, setSelectedDate] = useState<string>(initial.selectedDate);
  const [compareDate, setCompareDate] = useState<string>(initial.compareDate);
  const [compareMode, setCompareMode] = useState<boolean>(false);
  const [selectedZoneId, setSelectedZoneId] = useState<string>(initial.selectedZoneId);
  const [photos, setPhotos] = useState<AnalyzedPhotoRecord[]>(initial.photos);
  const [checkedTaskIds, setCheckedTaskIds] = useState<string[]>(initial.checkedTaskIds);

  const [geeStatus, setGeeStatus] = useState<GeeConfigStatus | null>(null);
  const [geeResult, setGeeResult] = useState<GeeNdviResponse | null>(null);
  const [geeLoading, setGeeLoading] = useState<boolean>(false);
  const [geeMaxCloud, setGeeMaxCloud] = useState<number>(35);

  const [weather, setWeather] = useState<LocalWeatherData | null>(null);
  const [weatherLoading, setWeatherLoading] = useState<boolean>(false);

  // Load authenticated farmer's cloud records from Firestore
  useEffect(() => {
    if (!user) return;
    let active = true;
    void Promise.allSettled([
      listSoilAnalyses(user.uid),
      listWaterRecords(user.uid),
      listSavedFields(user.uid),
      listSatelliteHistory(user.uid),
    ]).then(([soilRes, waterRes, fieldsRes, satRes]) => {
      if (!active) return;
      if (soilRes.status === 'fulfilled') setSoilRecords(soilRes.value);
      if (waterRes.status === 'fulfilled') setWaterRecords(waterRes.value);
      if (fieldsRes.status === 'fulfilled') setSavedFields(fieldsRes.value);
      if (satRes.status === 'fulfilled') setSatelliteHistory(satRes.value);
    });
    return () => {
      active = false;
    };
  }, [user]);

  const logActivity = useCallback(
    (type: ActivityLogItem['type'], title: string, detail: string) => {
      const entry: ActivityLogItem = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        type,
        title,
        detail,
        timestamp: new Date().toISOString(),
      };
      setActivities((prev) => {
        const next = [entry, ...prev].slice(0, 30);
        try {
          localStorage.setItem(ACTIVITIES_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Ignore storage quota errors
        }
        return next;
      });
    },
    [],
  );

  const showToast = useCallback((message: string) => {
    setToastMsg(message);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === message ? null : prev));
    }, 3400);
  }, []);

  const refreshWeather = useCallback(async () => {
    if (!fieldLocation) {
      setWeather(null);
      return;
    }
    setWeatherLoading(true);
    try {
      const resp = await fetch(
        `/api/weather?lat=${encodeURIComponent(fieldLocation.latitude)}&lng=${encodeURIComponent(fieldLocation.longitude)}`,
      );
      if (resp.ok) {
        const data = (await resp.json()) as LocalWeatherData & { weather?: LocalWeatherData };
        const nextWeather = data.weather ?? (data.source === 'open-meteo' ? data : null);
        if (nextWeather) setWeather(nextWeather);
      }
    } catch {
      // Ignore transient weather fetch failures
    } finally {
      setWeatherLoading(false);
    }
  }, [fieldLocation]);

  useEffect(() => {
    void refreshWeather();
  }, [refreshWeather]);

  useEffect(() => {
    let active = true;
    fetchGeeStatus()
      .then((status) => {
        if (active) setGeeStatus(status);
      })
      .catch(() => {
        if (active) setGeeStatus(null);
      });
    return () => {
      active = false;
    };
  }, []);

  const refreshGeeNdvi = useCallback(
    async (lat?: number | null, lng?: number | null, maxCloudOverride?: number) => {
      const targetLat = lat ?? fieldLocation?.latitude ?? null;
      const targetLng = lng ?? fieldLocation?.longitude ?? null;
      if (targetLat === null || targetLng === null) {
        setGeeResult(null);
        return;
      }
      setGeeLoading(true);
      try {
        const res = await fetchGeeSentinel2Ndvi(targetLat, targetLng, {
          daysBack: 90,
          maxCloudPercent: maxCloudOverride ?? geeMaxCloud,
        });
        setGeeResult(res);
        if (res.ok && res.data && user) {
          const satEntry = {
            sceneId: res.data.sceneId,
            platform: res.data.platform,
            acquisitionDate: res.data.acquisitionDate,
            latitude: targetLat,
            longitude: targetLng,
            cloudCoverPercent: res.data.cloudCoverPercent,
            avgNdvi: res.data.avgNdvi,
            minNdvi: res.data.minNdvi,
            maxNdvi: res.data.maxNdvi,
            formula: res.data.ndviLayer.formula,
          };
          void saveSatelliteHistoryRecord(user.uid, satEntry)
            .then((id) => {
              setSatelliteHistory((prev) => [
                { ...satEntry, id, createdAt: new Date().toISOString() },
                ...prev.filter((item) => item.id !== id),
              ]);
            })
            .catch(() => {});
        }
        // Keep geeStatus synced if credentials were added/removed on server
        if (res.errorCode === 'GEE_NOT_CONFIGURED' && res.missingVariables) {
          setGeeStatus((prev) => ({
            configured: false,
            hasProjectId: prev?.hasProjectId ?? !res.missingVariables?.includes('GEE_PROJECT_ID'),
            hasServiceAccountEmail:
              prev?.hasServiceAccountEmail ??
              !res.missingVariables?.includes('GEE_SERVICE_ACCOUNT_EMAIL'),
            hasPrivateKey:
              prev?.hasPrivateKey ?? !res.missingVariables?.includes('GEE_PRIVATE_KEY'),
            missingVariables: res.missingVariables ?? [],
            validationErrorCode: 'GEE_NOT_CONFIGURED',
          }));
        }
      } catch {
        setGeeResult({
          ok: false,
          errorCode: 'GEE_API_ERROR',
          message: 'Could not reach the server Earth Engine endpoint.',
        });
      } finally {
        setGeeLoading(false);
      }
    },
    [fieldLocation, geeMaxCloud],
  );

  // Auto-fetch live Sentinel-2 NDVI whenever GEE is configured and a saved field location exists
  useEffect(() => {
    if (!fieldLocation) {
      setGeeResult(null);
      return;
    }
    if (geeStatus?.configured) {
      void refreshGeeNdvi(fieldLocation.latitude, fieldLocation.longitude, geeMaxCloud);
    }
  }, [fieldLocation, geeStatus?.configured, geeMaxCloud, refreshGeeNdvi]);

  useEffect(() => {
    try {
      const payload: PersistedState = {
        photos,
        checkedTaskIds,
        selectedDate,
        compareDate,
        selectedZoneId,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Retry keeping the most recent compressed photos so map markers persist
      try {
        const trimmedPayload: PersistedState = {
          photos: photos.slice(0, 6),
          checkedTaskIds,
          selectedDate,
          compareDate,
          selectedZoneId,
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmedPayload));
      } catch {
        // Retry without extra thumbnail copies so combined reports stay persisted
        try {
          const compactPayload: PersistedState = {
            photos: photos.slice(0, 6).map((p) => ({ ...p, additionalImages: undefined })),
            checkedTaskIds,
            selectedDate,
            compareDate,
            selectedZoneId,
          };
          localStorage.setItem(STORAGE_KEY, JSON.stringify(compactPayload));
        } catch {
          // Ignore storage quota overflow if browser storage is full
        }
      }
    }
  }, [photos, checkedTaskIds, selectedDate, compareDate, selectedZoneId]);

  const handleSaveProfile = (profile: FarmerProfile) => {
    setFarmerProfile(profile);
    logActivity('profile', t('actProfileSaved'), profile.name);
    try {
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
    } catch {
      // Ignore storage errors
    }
    if (user) {
      void saveCloudProfile({
        fullName: profile.name,
        email: user.email || '',
        mobileNumber: profile.mobileNumber,
        state: profile.state,
        district: profile.district,
        village: profile.village,
        preferredLanguage: profile.preferredLanguage,
        landAreaAcres: profile.landAreaAcres,
        mainCrops: profile.mainCrops,
      }).catch(() => {});
    }
  };

  const handleDeleteProfile = () => {
    setFarmerProfile(null);
    try {
      localStorage.removeItem(PROFILE_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  const handleSaveFieldLocation = (loc: FieldLocation) => {
    if (!loc.consentGranted) return;
    setFieldLocation(loc);
    const locLabel =
      [loc.village, loc.district, loc.state].filter(Boolean).join(', ') ||
      `${loc.latitude.toFixed(4)}°, ${loc.longitude.toFixed(4)}°`;
    logActivity('location', t('actLocationSaved'), locLabel);
    try {
      localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(loc));
    } catch {
      // Ignore storage errors
    }
  };

  const handleClearFieldLocation = () => {
    setFieldLocation(null);
    try {
      localStorage.removeItem(LOCATION_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  const currentObservation = useMemo(
    () =>
      DEMO_SATELLITE_OBSERVATIONS.find((o) => o.date === selectedDate) ??
      DEMO_SATELLITE_OBSERVATIONS[DEMO_SATELLITE_OBSERVATIONS.length - 1],
    [selectedDate],
  );

  const baselineObservation = useMemo(
    () => DEMO_SATELLITE_OBSERVATIONS.find((o) => o.date === compareDate) ?? null,
    [compareDate],
  );

  const evaluations = useMemo(
    () =>
      DEMO_FARM.zones.map((zone) =>
        evaluateZone(zone, currentObservation, baselineObservation, photos),
      ),
    [currentObservation, baselineObservation, photos],
  );

  const alertCount = useMemo(
    () => evaluations.filter((e) => e.combinedStatus !== 'healthy').length,
    [evaluations],
  );

  const handleSelectZone = (zoneId: string, goToPage?: PageId) => {
    setSelectedZoneId(zoneId);
    if (goToPage) setActivePage(goToPage);
  };

  const handleAddAnalyzedPhoto = (record: AnalyzedPhotoRecord) => {
    setPhotos((prev) => [record, ...prev]);
    setSelectedZoneId(record.zoneId);
    logActivity(
      'scan',
      t('actScanCompleted'),
      `${record.analysis.identifiedCrop || record.cropType} · ${record.analysis.likelyProblem || record.zoneLabel}`,
    );
    if (settings.notifyScanComplete) {
      showToast(t('toastScanComplete'));
    }
    if (user) {
      void saveCropAnalysisMeta(user.uid, record).catch(() => {});
    }
  };

  const handleSaveSoilRecord = (record: SoilAnalysisRecord) => {
    setSoilRecords((prev) => [record, ...prev.filter((r) => r.id !== record.id)]);
    logActivity('soil', t('soilPageTitle'), `${record.cropType} · ${record.fertilityStatus}`);
    if (user) {
      void saveSoilAnalysis(user.uid, record).catch(() => {});
    }
  };

  const handleDeleteSoilRecord = (id: string) => {
    setSoilRecords((prev) => prev.filter((r) => r.id !== id));
    if (user) {
      void deleteSoilAnalysis(user.uid, id).catch(() => {});
    }
  };

  const handleSaveWaterRecord = (record: WaterManagementRecord) => {
    setWaterRecords((prev) => [record, ...prev.filter((r) => r.id !== record.id)]);
    logActivity('water', t('waterPageTitle'), `${record.cropType} · ${record.supplyStatus}`);
    if (user) {
      void saveWaterRecord(user.uid, record).catch(() => {});
    }
  };

  const handleDeleteWaterRecord = (id: string) => {
    setWaterRecords((prev) => prev.filter((r) => r.id !== id));
    if (user) {
      void deleteWaterRecord(user.uid, id).catch(() => {});
    }
  };

  const handleSaveCurrentFieldToCloud = () => {
    if (!fieldLocation) return;
    const name =
      [fieldLocation.village, fieldLocation.district].filter(Boolean).join(', ') ||
      `Field ${fieldLocation.latitude.toFixed(3)}, ${fieldLocation.longitude.toFixed(3)}`;
    if (!user) {
      showToast(t('profSignInCardTitle'));
      setActivePage('auth');
      return;
    }
    void saveFieldLocation(user.uid, {
      name,
      latitude: fieldLocation.latitude,
      longitude: fieldLocation.longitude,
      accuracyMeters: fieldLocation.accuracyMeters ?? null,
      village: fieldLocation.village,
      mandal: fieldLocation.mandal,
      district: fieldLocation.district,
      state: fieldLocation.state,
      source: fieldLocation.source,
      consentGranted: true,
    })
      .then((saved) => {
        setSavedFields((prev) => [saved, ...prev]);
        showToast(t('profFieldSavedMsg'));
      })
      .catch(() => {});
  };

  const handleDeleteSavedField = (id: string) => {
    setSavedFields((prev) => prev.filter((f) => f.id !== id));
    if (user) {
      void deleteSavedField(user.uid, id).catch(() => {});
    }
  };

  const handleUpdatePhotoTreatment = (photoId: string, guidance: TreatmentGuidance) => {
    setPhotos((prev) =>
      prev.map((item) =>
        item.id === photoId
          ? {
              ...item,
              analysis: {
                ...item.analysis,
                treatmentGuidance: guidance,
              },
            }
          : item,
      ),
    );
  };

  const handleUpdatePhotoAnalysis = (
    photoId: string,
    analysis: PhotoAnalysisResult,
    languageCode: string,
  ) => {
    setPhotos((prev) =>
      prev.map((item) =>
        item.id === photoId
          ? {
              ...item,
              analysisLanguageCode: languageCode,
              analysis,
            }
          : item,
      ),
    );
  };

  const handleUpdatePhotoSoil = (photoId: string, soilResult: SoilAnalysisRecord) => {
    setPhotos((prev) =>
      prev.map((item) =>
        item.id === photoId ? { ...item, soilResult } : item,
      ),
    );
    handleSaveSoilRecord(soilResult);
  };

  const handleUpdatePhotoWater = (photoId: string, waterResult: WaterManagementRecord) => {
    setPhotos((prev) =>
      prev.map((item) =>
        item.id === photoId ? { ...item, waterResult } : item,
      ),
    );
    handleSaveWaterRecord(waterResult);
  };

  const handleDeletePhoto = (id: string) => {
    setPhotos((prev) => prev.filter((item) => item.id !== id));
    if (user) {
      void deleteCropAnalysisMeta(user.uid, id).catch(() => {});
    }
  };

  const handleToggleTask = (taskId: string) => {
    setCheckedTaskIds((prev) =>
      prev.includes(taskId)
        ? prev.filter((id) => id !== taskId)
        : [...prev, taskId],
    );
    logActivity('checklist', t('actChecklistUpdated'), taskId);
  };

  const openVoiceWithPrompt = (prompt?: string) => {
    if (prompt) setVoiceInitialPrompt(prompt);
    setVoiceOpen(true);
  };

  // Never include personal mobile numbers in AI prompts!
  const farmContextSummary = useMemo(() => {
    const profileLine = farmerProfile
      ? `Farmer profile: ${farmerProfile.name}, ${[farmerProfile.village, farmerProfile.district, farmerProfile.state].filter(Boolean).join(', ')}, ${farmerProfile.landAreaAcres || 'unspecified'} acres, crops: ${farmerProfile.mainCrops.join(', ')}.`
      : '';
    const plotLines = evaluations.map(
      (ev) =>
        `- ${ev.zone.name} (${ev.zone.crop}): avg NDVI ${ev.avgNdvi.toFixed(2)}, min ${ev.minNdvi.toFixed(2)}, status=${ev.combinedStatus}${ev.latestPhoto ? `, latest photo says: ${ev.latestPhoto.analysis.summary}` : ', no photo uploaded'}`,
    );
    return [
      profileLine,
      `Farm: ${DEMO_FARM.name} (${DEMO_FARM.totalAreaAcres} acres, DEMO DATA sample satellite grid).`,
      `Selected observation date: ${currentObservation.displayDate}.`,
      `Currently focused plot: ${selectedZoneId}.`,
      'Plots:',
      ...plotLines,
    ]
      .filter(Boolean)
      .join('\n');
  }, [evaluations, currentObservation, selectedZoneId, farmerProfile]);

  const handleResetDemo = () => {
    speech.stop();
    resetLanguage();
    setFarmerProfile(null);
    setFieldLocation(null);
    setPhotos([]);
    setActivities([]);
    setCheckedTaskIds([]);
    setSelectedDate(DEFAULT_OBSERVATION_DATE);
    setCompareDate(DEFAULT_COMPARE_DATE);
    setCompareMode(false);
    setSelectedZoneId(DEFAULT_SELECTED_ZONE_ID);
    setActivePage('dashboard');
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(PROFILE_STORAGE_KEY);
      localStorage.removeItem(LOCATION_STORAGE_KEY);
      localStorage.removeItem(ACTIVITIES_STORAGE_KEY);
    } catch {
      // Ignore storage removal errors
    }
  };

  const headerTitle =
    activePage === 'dashboard'
      ? t('pageDashboardTitle')
      : activePage === 'satellite'
        ? t('pageSatelliteTitle')
        : activePage === 'photo-analysis'
          ? t('pagePhotoTitle')
          : activePage === 'soil'
            ? t('soilPageTitle')
            : activePage === 'water'
              ? t('waterPageTitle')
              : activePage === 'auth'
                ? t('authPageTitle')
                : activePage === 'combined'
                  ? t('pageCombinedTitle')
                  : activePage === 'history'
                    ? t('histTitle')
                    : activePage === 'recommendations'
                      ? t('pageRecommendationsTitle')
                      : activePage === 'profile'
                        ? t('pageProfileTitle')
                        : activePage === 'settings'
                          ? t('settingsTitle')
                          : t('languagePageTitle');

  const headerSubtitle =
    activePage === 'dashboard'
      ? t('pageDashboardSub')
      : activePage === 'satellite'
        ? t('pageSatelliteSub')
        : activePage === 'photo-analysis'
          ? t('pagePhotoSub')
          : activePage === 'soil'
            ? t('soilPageSub')
            : activePage === 'water'
              ? t('waterPageSub')
              : activePage === 'auth'
                ? t('authPageSub')
                : activePage === 'combined'
                  ? t('pageCombinedSub')
                  : activePage === 'history'
                    ? t('histSubtitle')
                    : activePage === 'recommendations'
                      ? t('pageRecommendationsSub')
                      : activePage === 'profile'
                        ? t('pageProfileSub')
                        : activePage === 'settings'
                          ? t('settingsSubtitle')
                          : t('languagePageSub');

  if (activePage === 'auth-action' && firebaseAction) {
    return (
      <AuthActionPage
        params={firebaseAction}
        onGoLogin={(prefillEmail) => {
          setFirebaseAction(null);
          setAuthInitialTab('login');
          setAuthInitialEmail(prefillEmail ?? '');
          setActivePage('auth');
        }}
        onGoResetRequest={(prefillEmail) => {
          setFirebaseAction(null);
          setAuthInitialTab('reset');
          setAuthInitialEmail(prefillEmail ?? '');
          setActivePage('auth');
        }}
        onGoDashboard={() => {
          setFirebaseAction(null);
          setActivePage('dashboard');
        }}
        onGoProfile={() => {
          setFirebaseAction(null);
          setActivePage('profile');
        }}
      />
    );
  }

  if (activePage === 'landing') {
    return (
      <>
        <LandingPage
          onNavigate={setActivePage}
          totalScans={photos.length}
          geeConnected={Boolean(geeStatus?.configured)}
        />
        <VoiceAssistant
          open={voiceOpen}
          onClose={() => setVoiceOpen(false)}
          onNavigate={(page) => setActivePage(page)}
          farmContext={farmContextSummary}
          speech={speech}
          initialPrompt={voiceInitialPrompt}
          onClearInitialPrompt={() => setVoiceInitialPrompt(null)}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#f5f8f5] dark:bg-[#09150f] text-[#13221a] dark:text-[#ecf5ef]">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        onOpenVoice={() => openVoiceWithPrompt()}
        onResetDemo={handleResetDemo}
        photoCount={photos.length}
        alertCount={alertCount}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        userEmail={user?.email ?? null}
        onSignOut={() => void logout()}
      />

      <div className="lg:pl-64 flex flex-col min-h-screen">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 h-16 bg-white/95 dark:bg-[#0c1e15]/95 backdrop-blur-sm border-b border-[#dde5de] dark:border-white/10 px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-1 rounded-lg text-[#0e281b] dark:text-white hover:bg-[#eef3ef] dark:hover:bg-white/10 transition-colors shrink-0"
              aria-label={t('openMenuAria')}
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="lg:hidden">
              <FieldVisionLogo compact inverted={isDarkActive} />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-base sm:text-lg font-bold text-[#0e281b] dark:text-white truncate">
                {headerTitle}
              </h1>
              <p className="hidden md:block text-xs text-[#5d7367] dark:text-[#96b0a1] truncate">
                {headerSubtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <LanguageSelector compact />
            <button
              type="button"
              onClick={() => updateSettings({ theme: isDarkActive ? 'light' : 'dark' })}
              className="h-8 w-8 rounded-lg border border-[#c8d8cb] dark:border-white/15 bg-white dark:bg-[#0f2419] text-[#1e3528] dark:text-[#dbeee1] hover:bg-[#f0f7f2] dark:hover:bg-white/10 flex items-center justify-center shrink-0 transition-colors"
              aria-label={t('uiToggleTheme')}
              title={`${t('uiThemeLabel')}: ${settings.theme}`}
            >
              {isDarkActive ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            {(speech.speakingId || speech.pausedId) && (
              <button
                type="button"
                onClick={speech.stop}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] text-xs font-medium hover:bg-[#fee2e2] transition-colors whitespace-nowrap shrink-0"
                aria-label={t('stopSpeakingBtn')}
              >
                <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                <span className="hidden sm:inline">{t('stopSpeakingBtn')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => openVoiceWithPrompt()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#15803d] text-white text-xs font-semibold hover:bg-[#14532d] transition-colors whitespace-nowrap shrink-0"
              aria-label={t('askAssistantBtn')}
            >
              <Mic className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{t('askAssistantBtn')}</span>
            </button>
            {user ? (
              <button
                type="button"
                onClick={() => setActivePage('profile')}
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#c8d8cb] dark:border-white/15 bg-white dark:bg-[#0f2419] text-[#1e3528] dark:text-[#dbeee1] text-xs font-medium hover:bg-[#f0f7f2] whitespace-nowrap shrink-0"
                title={user.email ?? ''}
              >
                <UserRound className="h-3.5 w-3.5 text-[#166534] dark:text-[#86efac]" />
                <span className="max-w-[96px] truncate">{user.displayName || t('navProfile')}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActivePage('auth')}
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#b7dfc0] dark:border-[#245937] bg-[#e9f7ed] dark:bg-[#133321] text-[#14532d] dark:text-[#86efac] text-xs font-semibold hover:bg-[#dcfce7] whitespace-nowrap shrink-0"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>{t('navAuthSignIn')}</span>
              </button>
            )}
            {activePage !== 'photo-analysis' && (
              <button
                type="button"
                onClick={() => setActivePage('photo-analysis')}
                className="hidden sm:inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#0e281b] dark:bg-[#22c55e] text-white dark:text-[#052e16] text-xs font-semibold hover:bg-[#1a4b32] dark:hover:bg-[#16a34a] transition-colors whitespace-nowrap shrink-0"
              >
                <Camera className="h-3.5 w-3.5 text-[#86efac] dark:text-[#052e16]" aria-hidden="true" />
                <span>{t('analysePhotoBtn')}</span>
              </button>
            )}
          </div>
        </header>

        {translationNotice && (
          <div className="bg-[#fffbeb] border-b border-[#fde68a] px-4 sm:px-6 lg:px-8 py-2 text-xs text-[#78350f] flex flex-wrap items-center justify-between gap-2">
            <span>{translationNotice}</span>
            {translationFailed && (
              <button
                type="button"
                onClick={retryTranslation}
                className="px-2.5 py-1 rounded-md bg-[#78350f] text-white font-semibold hover:bg-[#451a03] transition-colors whitespace-nowrap"
              >
                {t('langRetryTranslateBtn')}
              </button>
            )}
          </div>
        )}

        {toastMsg && (
          <div className="fixed top-20 right-5 z-50 rounded-xl bg-[#14532d] dark:bg-[#22c55e] text-white dark:text-[#052e16] px-4 py-2.5 shadow-lg text-xs font-semibold inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{toastMsg}</span>
          </div>
        )}

        {/* Main Viewport */}
        <main className="flex-1 w-full max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 pb-24 lg:pb-10">
          {activePage === 'dashboard' && (
            <DashboardPage
              farm={DEMO_FARM}
              farmerProfile={farmerProfile}
              fieldLocation={fieldLocation}
              onOpenLocationModal={() => setLocationModalOpen(true)}
              currentObservation={currentObservation}
              evaluations={evaluations}
              photos={photos}
              activities={activities}
              weather={weather}
              weatherLoading={weatherLoading}
              onRefreshWeather={() => void refreshWeather()}
              onNavigate={setActivePage}
              onSelectZone={handleSelectZone}
              onUpdatePhotoAnalysis={handleUpdatePhotoAnalysis}
              onDeletePhoto={handleDeletePhoto}
              speech={speech}
              onOpenVoice={openVoiceWithPrompt}
              geeStatus={geeStatus}
              geeResult={geeResult}
              geeLoading={geeLoading}
            />
          )}

          {activePage === 'satellite' && (
            <SatelliteMonitoringPage
              farm={DEMO_FARM}
              fieldLocation={fieldLocation}
              onOpenLocationModal={() => setLocationModalOpen(true)}
              onUpdateFieldLocation={handleSaveFieldLocation}
              onClearFieldLocation={handleClearFieldLocation}
              observations={DEMO_SATELLITE_OBSERVATIONS}
              selectedDate={selectedDate}
              onChangeDate={setSelectedDate}
              compareDate={compareDate}
              onChangeCompareDate={setCompareDate}
              compareMode={compareMode}
              onToggleCompareMode={setCompareMode}
              selectedZoneId={selectedZoneId}
              onSelectZone={handleSelectZone}
              photos={photos}
              evaluations={evaluations}
              onDeletePhoto={handleDeletePhoto}
              speech={speech}
              geeStatus={geeStatus}
              geeResult={geeResult}
              geeLoading={geeLoading}
              geeMaxCloud={geeMaxCloud}
              onChangeGeeMaxCloud={setGeeMaxCloud}
              onRefreshGee={refreshGeeNdvi}
            />
          )}

          {activePage === 'photo-analysis' && (
            <CropPhotoAnalysisPage
              farm={DEMO_FARM}
              farmerProfile={farmerProfile}
              fieldLocation={fieldLocation}
              onOpenLocationModal={() => setLocationModalOpen(true)}
              selectedZoneId={selectedZoneId}
              onSelectZone={handleSelectZone}
              photos={photos}
              onAddAnalyzedPhoto={handleAddAnalyzedPhoto}
              onUpdatePhotoTreatment={handleUpdatePhotoTreatment}
              onUpdatePhotoAnalysis={handleUpdatePhotoAnalysis}
              onUpdatePhotoSoil={handleUpdatePhotoSoil}
              onUpdatePhotoWater={handleUpdatePhotoWater}
              onDeletePhoto={handleDeletePhoto}
              speech={speech}
            />
          )}

          {activePage === 'soil' && (
            <SoilAnalysisPage
              records={soilRecords}
              fieldLocation={fieldLocation}
              onOpenLocationModal={() => setLocationModalOpen(true)}
              onSaveRecord={handleSaveSoilRecord}
              onDeleteRecord={handleDeleteSoilRecord}
            />
          )}

          {activePage === 'water' && (
            <WaterManagementPage
              records={waterRecords}
              fieldLocation={fieldLocation}
              onSaveRecord={handleSaveWaterRecord}
              onDeleteRecord={handleDeleteWaterRecord}
            />
          )}

          {activePage === 'auth' && (
            <AuthPage
              key={`${authInitialTab}:${authInitialEmail}`}
              initialTab={authInitialTab}
              initialEmail={authInitialEmail}
              onSuccess={() => {
                setAuthInitialTab('login');
                setAuthInitialEmail('');
                setActivePage('profile');
              }}
            />
          )}

          {activePage === 'combined' && (
            <CombinedAnalysisPage
              evaluations={evaluations}
              currentObservation={currentObservation}
              selectedZoneId={selectedZoneId}
              photos={photos}
              onSelectZone={handleSelectZone}
              onNavigate={setActivePage}
              speech={speech}
            />
          )}

          {activePage === 'history' && (
            <HistoryPage
              photos={photos}
              soilRecords={soilRecords}
              waterRecords={waterRecords}
              satelliteHistory={satelliteHistory}
              speech={speech}
              onDeletePhoto={handleDeletePhoto}
              onDeleteSoil={handleDeleteSoilRecord}
              onDeleteWater={handleDeleteWaterRecord}
              onNavigate={setActivePage}
              onUpdatePhotoAnalysis={handleUpdatePhotoAnalysis}
            />
          )}

          {activePage === 'recommendations' && (
            <RecommendationsPage
              evaluations={evaluations}
              selectedZoneId={selectedZoneId}
              onSelectZone={handleSelectZone}
              checkedTaskIds={checkedTaskIds}
              onToggleTask={handleToggleTask}
              speech={speech}
            />
          )}

          {activePage === 'profile' && (
            <FarmerProfilePage
              profile={farmerProfile}
              onSaveProfile={handleSaveProfile}
              onDeleteProfile={handleDeleteProfile}
              speech={speech}
              fieldLocation={fieldLocation}
              savedFields={savedFields}
              onSaveCurrentField={handleSaveCurrentFieldToCloud}
              onDeleteSavedField={handleDeleteSavedField}
              cropCount={photos.length}
              soilCount={soilRecords.length}
              waterCount={waterRecords.length}
              satelliteCount={satelliteHistory.length}
              onNavigate={setActivePage}
            />
          )}

          {activePage === 'language' && (
            <LanguageSelectionPage speech={speech} />
          )}

          {activePage === 'settings' && (
            <SettingsPage
              profile={farmerProfile}
              onNavigate={setActivePage}
            />
          )}
        </main>

        {/* Quiet Footer */}
        <footer className="border-t border-[#e3ebe4] dark:border-white/10 bg-white dark:bg-[#0c1e15] px-4 sm:px-6 lg:px-8 py-4 text-xs text-[#5d7367] dark:text-[#96b0a1] flex flex-wrap items-center justify-between gap-2">
          <span>{t('footerLeft')}</span>
          <span>{t('footerRight')}</span>
        </footer>
      </div>

      {/* Prominent Floating Microphone Button for Mobile & Quick Access */}
      {!voiceOpen && (
        <button
          type="button"
          onClick={() => openVoiceWithPrompt()}
          className="fixed bottom-5 right-5 z-40 h-14 w-14 sm:h-16 sm:w-16 rounded-full bg-[#14532d] text-white shadow-xl border-2 border-[#86efac] flex items-center justify-center hover:bg-[#0e281b] active:scale-95 transition-all focus:outline-none focus-visible:ring-4 focus-visible:ring-[#86efac]"
          aria-label={t('micTapToSpeak')}
          title={t('voiceTitle')}
        >
          <Mic className="h-6 w-6 sm:h-7 sm:w-7" aria-hidden="true" />
        </button>
      )}

      <VoiceAssistant
        open={voiceOpen}
        onClose={() => setVoiceOpen(false)}
        onNavigate={(page) => setActivePage(page)}
        farmContext={farmContextSummary}
        speech={speech}
        initialPrompt={voiceInitialPrompt}
        onClearInitialPrompt={() => setVoiceInitialPrompt(null)}
      />

      <LocationConsentModal
        open={locationModalOpen}
        currentLocation={fieldLocation}
        onClose={() => setLocationModalOpen(false)}
        onSaveLocation={handleSaveFieldLocation}
        onClearLocation={handleClearFieldLocation}
      />
    </div>
  );
}
