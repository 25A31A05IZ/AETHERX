import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  getLanguageByCode,
  SUPPORTED_LANGUAGES,
  type LanguageOption,
} from '../data/languages';
import {
  BUILTIN_TRANSLATIONS,
  EN_STRINGS,
  type TranslationBundle,
  type TranslationKey,
} from '../data/translations';
import { getCropDisplayLabel } from '../data/crops';
import type {
  AnalyzedPhotoRecord,
  CropType,
  FieldStatus,
  PhotoAnalysisResult,
} from '../types/fieldvision';

const LANG_STORAGE_KEY = 'fieldvision_selected_language_v1';
const CACHE_PREFIX = 'fieldvision_i18n_cache_v2_';
const TRANSLATION_CHUNK_SIZE = 45;
export const DEFAULT_DEMO_LANGUAGE = 'te';

interface LanguageContextValue {
  language: LanguageOption;
  setLanguageCode: (code: string) => void;
  resetLanguage: () => void;
  t: (key: TranslationKey) => string;
  translatePlotName: (zoneId: string, fallback?: string) => string;
  translatePlotNote: (zoneId: string, fallback?: string) => string;
  translateCropName: (crop: CropType | string) => string;
  translateIrrigation: (irrigation: string) => string;
  translateSoil: (soil: string) => string;
  translateStatus: (status: FieldStatus) => string;
  formatShortDate: (isoDate: string, fallback: string) => string;
  formatLongDate: (isoDate: string, fallback: string) => string;
  isTranslatingUi: boolean;
  translationNotice: string | null;
  translationFailed: boolean;
  totalKeys: number;
  translatedCount: number;
  missingKeys: TranslationKey[];
  retryTranslation: () => void;
  translateDynamicText: (text: string, cacheKey?: string) => Promise<string>;
  translateAnalysisRecord: (
    record: AnalyzedPhotoRecord,
  ) => Promise<PhotoAnalysisResult>;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function loadInitialLangCode(): string {
  try {
    const saved =
      localStorage.getItem(LANG_STORAGE_KEY) ||
      sessionStorage.getItem(LANG_STORAGE_KEY);
    if (saved && SUPPORTED_LANGUAGES.some((l) => l.code === saved)) {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_DEMO_LANGUAGE;
}

function loadCachedBundle(langCode: string): Partial<TranslationBundle> | null {
  try {
    const raw =
      localStorage.getItem(`${CACHE_PREFIX}${langCode}`) ||
      sessionStorage.getItem(`${CACHE_PREFIX}${langCode}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Partial<TranslationBundle>;
    }
  } catch {
    // Ignore cache parse issues
  }
  return null;
}

function persistCachedBundle(langCode: string, bundle: Partial<TranslationBundle>) {
  try {
    const serialized = JSON.stringify(bundle);
    localStorage.setItem(`${CACHE_PREFIX}${langCode}`, serialized);
    sessionStorage.setItem(`${CACHE_PREFIX}${langCode}`, serialized);
  } catch {
    // Ignore storage quota issues
  }
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [langCode, setLangCode] = useState<string>(loadInitialLangCode);
  const [dynamicBundles, setDynamicBundles] = useState<
    Record<string, Partial<TranslationBundle>>
  >({});
  const [isTranslatingUi, setIsTranslatingUi] = useState(false);
  const [translationNotice, setTranslationNotice] = useState<string | null>(null);
  const [translationFailed, setTranslationFailed] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);
  const textCacheRef = useRef<Map<string, string>>(new Map());
  const recordCacheRef = useRef<Map<string, PhotoAnalysisResult>>(new Map());
  const inflightUiRef = useRef<Set<string>>(new Set());

  const language = useMemo(() => getLanguageByCode(langCode), [langCode]);

  // Apply RTL/LTR direction & HTML lang attribute gracefully
  useEffect(() => {
    document.documentElement.lang = language.bcp47;
    document.documentElement.dir = language.rtl ? 'rtl' : 'ltr';
  }, [language]);

  // Fetch missing keys for any non-English, non-complete language in safe chunks
  useEffect(() => {
    if (langCode === 'en') {
      setTranslationNotice(null);
      setTranslationFailed(false);
      setIsTranslatingUi(false);
      return;
    }

    const builtin = BUILTIN_TRANSLATIONS[langCode] ?? {};
    const cached = dynamicBundles[langCode] ?? loadCachedBundle(langCode) ?? {};
    const merged = { ...cached, ...builtin };

    if (!dynamicBundles[langCode] && Object.keys(cached).length > 0) {
      setDynamicBundles((prev) => ({ ...prev, [langCode]: cached }));
    }

    const allKeys = Object.keys(EN_STRINGS) as TranslationKey[];
    const missing = allKeys.filter((k) => !merged[k]);

    if (missing.length === 0) {
      setTranslationNotice(null);
      setTranslationFailed(false);
      setIsTranslatingUi(false);
      return;
    }
    if (inflightUiRef.current.has(langCode)) {
      return;
    }

    inflightUiRef.current.add(langCode);
    setIsTranslatingUi(true);
    setTranslationNotice(null);
    setTranslationFailed(false);

    let cancelled = false;
    const chunks: TranslationKey[][] = [];
    for (let i = 0; i < missing.length; i += TRANSLATION_CHUNK_SIZE) {
      chunks.push(missing.slice(i, i + TRANSLATION_CHUNK_SIZE));
    }

    const runChunks = async () => {
      const accumulated: Partial<TranslationBundle> = { ...cached };
      let anyFailed = false;

      for (const chunk of chunks) {
        if (cancelled) break;
        const payloadEntries: Record<string, string> = {};
        for (const k of chunk) {
          payloadEntries[k] = EN_STRINGS[k];
        }
        try {
          const res = await fetch('/api/translate-ui', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              targetLanguage: language.englishName,
              targetNativeName: language.nativeName,
              entries: payloadEntries,
            }),
          });
          const data = (await res.json().catch(() => null)) as {
            translations?: Record<string, string>;
            error?: string;
            code?: string;
          } | null;
          if (!res.ok || !data?.translations) {
            anyFailed = true;
            if (res.status === 429 || data?.code === 'RATE_LIMITED') {
              // Stop firing further chunks on rate limit to protect quota
              break;
            }
            continue;
          }
          for (const k of chunk) {
            const val = data.translations[k];
            if (typeof val === 'string' && val.trim().length > 0) {
              accumulated[k] = val.trim();
            }
          }
          if (!cancelled) {
            setDynamicBundles((prev) => ({
              ...prev,
              [langCode]: { ...accumulated },
            }));
            persistCachedBundle(langCode, accumulated);
          }
        } catch {
          anyFailed = true;
        }
      }

      if (!cancelled) {
        if (anyFailed) {
          setTranslationFailed(true);
          const builtinFallback = BUILTIN_TRANSLATIONS[langCode]?.langAuditFallbackBanner;
          setTranslationNotice(
            builtinFallback || EN_STRINGS.langAuditFallbackBanner,
          );
        }
        setIsTranslatingUi(false);
      }
      inflightUiRef.current.delete(langCode);
    };

    void runChunks();

    return () => {
      cancelled = true;
    };
  }, [langCode, language.englishName, language.nativeName, dynamicBundles, retryNonce]);

  const retryTranslation = useCallback(() => {
    inflightUiRef.current.delete(langCode);
    setTranslationFailed(false);
    setTranslationNotice(null);
    setRetryNonce((n) => n + 1);
  }, [langCode]);

  const setLanguageCode = useCallback((code: string) => {
    const valid = getLanguageByCode(code);
    setLangCode(valid.code);
    setTranslationNotice(null);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, valid.code);
      sessionStorage.setItem(LANG_STORAGE_KEY, valid.code);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const resetLanguage = useCallback(() => {
    setLangCode(DEFAULT_DEMO_LANGUAGE);
    setTranslationNotice(null);
    try {
      localStorage.removeItem(LANG_STORAGE_KEY);
      sessionStorage.removeItem(LANG_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const t = useCallback(
    (key: TranslationKey): string => {
      if (langCode === 'en') return EN_STRINGS[key];
      const builtin = BUILTIN_TRANSLATIONS[langCode]?.[key];
      if (builtin) return builtin;
      const dynamicVal = dynamicBundles[langCode]?.[key];
      if (dynamicVal) return dynamicVal;
      return EN_STRINGS[key];
    },
    [langCode, dynamicBundles],
  );

  const translatePlotName = useCallback(
    (zoneId: string, fallback = ''): string => {
      switch (zoneId) {
        case 'north-canal':
          return t('plot_north_canal');
        case 'northeast-block':
          return t('plot_northeast_block');
        case 'west-central':
          return t('plot_west_central');
        case 'east-ridge':
          return t('plot_east_ridge');
        case 'south-well':
          return t('plot_south_well');
        case 'southeast-corner':
          return t('plot_southeast_corner');
        default:
          return fallback || zoneId;
      }
    },
    [t],
  );

  const translatePlotNote = useCallback(
    (zoneId: string, fallback = ''): string => {
      switch (zoneId) {
        case 'north-canal':
          return t('plotNote_north_canal');
        case 'northeast-block':
          return t('plotNote_northeast_block');
        case 'west-central':
          return t('plotNote_west_central');
        case 'east-ridge':
          return t('plotNote_east_ridge');
        case 'south-well':
          return t('plotNote_south_well');
        case 'southeast-corner':
          return t('plotNote_southeast_corner');
        default:
          return fallback;
      }
    },
    [t],
  );

  const translateCropName = useCallback(
    (crop: CropType | string): string => {
      switch (crop) {
        case 'Paddy (Rice)':
          return t('crop_paddy');
        case 'Chili':
        case 'Chilli':
          return t('crop_chili');
        case 'Cotton':
          return t('crop_cotton');
        case 'Maize':
          return t('crop_maize');
        case 'Other Crop':
        case 'Other / Unknown':
          return t('crop_other');
        default:
          return getCropDisplayLabel(crop, langCode);
      }
    },
    [t, langCode],
  );

  const translateIrrigation = useCallback(
    (irrigation: string): string => {
      const lower = irrigation.toLowerCase();
      if (lower.includes('canal')) return t('irrig_canal');
      if (lower.includes('drip')) return t('irrig_drip');
      if (lower.includes('rain')) return t('irrig_rainfed');
      if (lower.includes('furrow')) return t('irrig_furrow');
      if (lower.includes('sprinkler') || lower.includes('borewell')) return t('irrig_sprinkler');
      return irrigation;
    },
    [t],
  );

  const translateSoil = useCallback(
    (soil: string): string => {
      const lower = soil.toLowerCase();
      if (lower.includes('alluvial')) return t('soil_alluvial');
      if (lower.includes('red')) return t('soil_red_sandy');
      if (lower.includes('black')) return t('soil_black_loam');
      if (lower.includes('sandy')) return t('soil_sandy_clay');
      if (lower.includes('clay')) return t('soil_clay_loam');
      return soil;
    },
    [t],
  );

  const translateStatus = useCallback(
    (status: FieldStatus): string => {
      if (status === 'healthy') return t('statusHealthy');
      if (status === 'monitor') return t('statusMonitor');
      return t('statusNeedsInspection');
    },
    [t],
  );

  const formatShortDate = useCallback(
    (isoDate: string, fallback: string): string => {
      try {
        const dt = new Date(`${isoDate}T00:00:00`);
        if (Number.isNaN(dt.getTime())) return fallback;
        return new Intl.DateTimeFormat(language.bcp47, {
          day: '2-digit',
          month: 'short',
        }).format(dt);
      } catch {
        return fallback;
      }
    },
    [language.bcp47],
  );

  const formatLongDate = useCallback(
    (isoDate: string, fallback: string): string => {
      try {
        const dt = new Date(`${isoDate}T00:00:00`);
        if (Number.isNaN(dt.getTime())) return fallback;
        return new Intl.DateTimeFormat(language.bcp47, {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }).format(dt);
      } catch {
        return fallback;
      }
    },
    [language.bcp47],
  );

  const translateDynamicText = useCallback(
    async (text: string, cacheKey?: string): Promise<string> => {
      const trimmed = text.trim();
      if (!trimmed || langCode === 'en') return text;

      const lookupKey = `${langCode}::${cacheKey ?? trimmed.slice(0, 120)}`;
      const cached = textCacheRef.current.get(lookupKey);
      if (cached) return cached;

      const res = await fetch('/api/translate-ui', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetLanguage: language.englishName,
          targetNativeName: language.nativeName,
          entries: { text: trimmed },
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        translations?: Record<string, string>;
        error?: string;
      } | null;
      const result = data?.translations?.text?.trim();
      if (res.ok && result) {
        textCacheRef.current.set(lookupKey, result);
        return result;
      }
      throw new Error(data?.error || 'Translation unavailable');
    },
    [langCode, language.englishName, language.nativeName],
  );

  const translateAnalysisRecord = useCallback(
    async (record: AnalyzedPhotoRecord): Promise<PhotoAnalysisResult> => {
      const sampleText = [
        record.analysis.summary,
        record.analysis.likelyProblem,
        record.analysis.identifiedCrop,
      ].join(' ');
      const hasNonLatin = /[^\u0000-\u024F\u2000-\u206F\u00B0]/.test(sampleText);
      const sourceCode = record.analysisLanguageCode || record.analysis.languageCode || '';
      if (
        langCode === 'en' &&
        sourceCode === 'en' &&
        !hasNonLatin
      ) {
        return record.analysis;
      }
      if (langCode === sourceCode && (langCode !== 'en' || !hasNonLatin)) {
        return record.analysis;
      }
      const cacheKey = `${record.id}::${langCode}::${record.analysis.analyzedAt}::${record.analysis.treatmentGuidance?.generatedAt ?? ''}`;
      const cached = recordCacheRef.current.get(cacheKey);
      if (cached) return cached;

      const res = await fetch('/api/translate-record', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetLanguage: language.englishName,
          targetNativeName: language.nativeName,
          sourceLanguageCode: sourceCode,
          analysis: record.analysis,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        analysis?: PhotoAnalysisResult;
        error?: string;
        code?: string;
      } | null;
      if (!res.ok || !data?.analysis) {
        throw new Error(data?.error || 'Report translation unavailable');
      }
      recordCacheRef.current.set(cacheKey, data.analysis);
      return data.analysis;
    },
    [langCode, language.englishName, language.nativeName],
  );

  const auditStats = useMemo(() => {
    const allKeys = Object.keys(EN_STRINGS) as TranslationKey[];
    if (langCode === 'en') {
      return {
        totalKeys: allKeys.length,
        translatedCount: allKeys.length,
        missingKeys: [] as TranslationKey[],
      };
    }
    const builtin = BUILTIN_TRANSLATIONS[langCode] ?? {};
    const dynamic = dynamicBundles[langCode] ?? {};
    const missing = allKeys.filter((k) => !builtin[k] && !dynamic[k]);
    return {
      totalKeys: allKeys.length,
      translatedCount: allKeys.length - missing.length,
      missingKeys: missing,
    };
  }, [langCode, dynamicBundles]);

  const value = useMemo(
    () => ({
      language,
      setLanguageCode,
      resetLanguage,
      t,
      translatePlotName,
      translatePlotNote,
      translateCropName,
      translateIrrigation,
      translateSoil,
      translateStatus,
      formatShortDate,
      formatLongDate,
      isTranslatingUi,
      translationNotice,
      translationFailed,
      totalKeys: auditStats.totalKeys,
      translatedCount: auditStats.translatedCount,
      missingKeys: auditStats.missingKeys,
      retryTranslation,
      translateDynamicText,
      translateAnalysisRecord,
    }),
    [
      language,
      setLanguageCode,
      resetLanguage,
      t,
      translatePlotName,
      translatePlotNote,
      translateCropName,
      translateIrrigation,
      translateSoil,
      translateStatus,
      formatShortDate,
      formatLongDate,
      isTranslatingUi,
      translationNotice,
      translationFailed,
      auditStats,
      retryTranslation,
      translateDynamicText,
      translateAnalysisRecord,
    ],
  );

  return (
    <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
}
