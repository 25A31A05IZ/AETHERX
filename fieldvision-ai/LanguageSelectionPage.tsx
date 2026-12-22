import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Languages,
  Mic,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { SUPPORTED_LANGUAGES } from '../data/languages';
import { DEFAULT_DEMO_LANGUAGE, useLanguage } from '../contexts/LanguageContext';
import type { SpeechController } from '../utils/speechPlayer';
import type { TranslationKey } from '../data/translations';
import { AudioGuideButton } from '../components/AudioGuideButton';

interface LanguageSelectionPageProps {
  speech: SpeechController;
  onAfterSelect?: () => void;
}

const SCREEN_CHECK_GROUPS: {
  labelKey: TranslationKey;
  keys: TranslationKey[];
}[] = [
  {
    labelKey: 'langScreenDashboard',
    keys: ['pageDashboardTitle', 'cardTotalFarms', 'cardSatellite', 'cardPhotos', 'cardAlerts', 'dashMapPreviewTitle'],
  },
  {
    labelKey: 'langScreenSatellite',
    keys: ['pageSatelliteTitle', 'satTabLiveMap', 'satTabNdviGrid', 'satScenesTitle', 'satPhotoPinDisclosure', 'gpsCardTitle'],
  },
  {
    labelKey: 'langScreenPhoto',
    keys: ['pagePhotoTitle', 'uploadTitle', 'analysePhotoBtn', 'nextStepsTitle', 'gpsLinkedToPhoto', 'obsModalTitle'],
  },
  {
    labelKey: 'langScreenCombined',
    keys: ['pageCombinedTitle', 'satPanelTitle', 'photoPanelTitle', 'allPlotsCombinedTitle'],
  },
  {
    labelKey: 'langScreenRecs',
    keys: ['pageRecommendationsTitle', 'recCatWater', 'recCatSoil', 'recCatLeaves'],
  },
  {
    labelKey: 'langScreenProfile',
    keys: ['pageProfileTitle', 'profileNameLabel', 'profileSaveBtn', 'profilePrivacyTitle'],
  },
  {
    labelKey: 'langScreenLanguage',
    keys: ['languagePageTitle', 'langStrictTitle', 'langCoverageLabel', 'langRunAuditBtn'],
  },
];

export function LanguageSelectionPage({
  speech,
  onAfterSelect,
}: LanguageSelectionPageProps) {
  const {
    language,
    setLanguageCode,
    isTranslatingUi,
    translationFailed,
    totalKeys,
    translatedCount,
    missingKeys,
    retryTranslation,
    t,
  } = useLanguage();
  const [query, setQuery] = useState('');
  const [auditOpen, setAuditOpen] = useState(true);

  const orderedLanguages = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? SUPPORTED_LANGUAGES.filter(
          (l) =>
            l.nativeName.toLowerCase().includes(q) ||
            l.englishName.toLowerCase().includes(q) ||
            l.code.toLowerCase().includes(q),
        )
      : SUPPORTED_LANGUAGES;

    // Keep Telugu (default demo language) at the very top for instant discovery
    return [...list].sort((a, b) => {
      if (a.code === DEFAULT_DEMO_LANGUAGE) return -1;
      if (b.code === DEFAULT_DEMO_LANGUAGE) return 1;
      return 0;
    });
  }, [query]);

  const missingSet = useMemo(() => new Set(missingKeys), [missingKeys]);
  const coveragePct = totalKeys > 0 ? Math.round((translatedCount / totalKeys) * 100) : 100;
  const isComplete = missingKeys.length === 0;

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#dde5de] rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#e8f5eb] text-[#14532d] shrink-0">
            <Languages className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="space-y-1">
            <h2 className="font-display text-lg font-semibold text-[#0e281b]">
              {t('languagePageTitle')}
            </h2>
            <p className="text-sm text-[#4f6559] leading-relaxed">
              {t('languagePageSub')}
            </p>
            <p className="text-xs text-[#166534]">
              {isTranslatingUi ? t('translatingUi') : t('languageSavedNote')}
            </p>
          </div>
        </div>
        <AudioGuideButton
          id="guide-language"
          text={t('guideLanguage')}
          speech={speech}
          size="sm"
        />
      </div>

      {/* Built-in Strict Language Consistency Audit Panel */}
      <section className="bg-white border border-[#cde0d1] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <span
              className={`flex h-9 w-9 items-center justify-center rounded-lg shrink-0 ${
                isComplete
                  ? 'bg-[#dcfce7] text-[#166534]'
                  : 'bg-[#fef3c7] text-[#92400e]'
              }`}
            >
              {isComplete ? (
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              ) : (
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0">
              <h3 className="font-display text-sm font-semibold text-[#0e281b]">
                {t('langStrictTitle')} — {language.nativeName}
              </h3>
              <p className="text-xs text-[#4f6559] mt-0.5 leading-relaxed">
                {t('langStrictSub')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(!isComplete || translationFailed) && (
              <button
                type="button"
                onClick={retryTranslation}
                disabled={isTranslatingUi}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#14532d] text-white text-xs font-semibold hover:bg-[#0e281b] disabled:opacity-60 transition-colors"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isTranslatingUi ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{t('langRetryTranslateBtn')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setAuditOpen((prev) => !prev)}
              className="px-3 py-1.5 rounded-lg border border-[#c8d8cb] text-xs font-medium text-[#0e281b] hover:bg-[#f1f6f2] transition-colors"
            >
              {t('langRunAuditBtn')}
            </button>
          </div>
        </div>

        {/* Summary Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-lg bg-[#f6faf7] border border-[#e3ebe4] p-3">
            <p className="text-[#5d7367]">{t('langCoverageLabel')}</p>
            <p className="mt-1 font-mono text-lg font-semibold text-[#0e281b] tabular-nums">
              {translatedCount} / {totalKeys} ({coveragePct}%)
            </p>
          </div>
          <div className="rounded-lg bg-[#f6faf7] border border-[#e3ebe4] p-3">
            <p className="text-[#5d7367]">{t('langMissingLabel')}</p>
            <p className="mt-1 font-mono text-lg font-semibold text-[#0e281b] tabular-nums">
              {missingKeys.length}
            </p>
          </div>
          <div className="rounded-lg bg-[#f6faf7] border border-[#e3ebe4] p-3 flex items-center gap-2">
            <Mic className="h-4 w-4 text-[#166534] shrink-0" aria-hidden="true" />
            <span className="font-medium text-[#0e281b]">
              {language.browserSttLikely
                ? t('langVoiceSupportYes')
                : t('langVoiceSupportFallback')}
            </span>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="h-2.5 w-full rounded-full bg-[#e6efe7] overflow-hidden">
          <div
            className="h-full transition-all duration-300"
            style={{
              width: `${coveragePct}%`,
              backgroundColor: isComplete ? '#15803d' : '#d97706',
            }}
          />
        </div>

        <p
          className={`text-xs font-medium ${
            isComplete ? 'text-[#166534]' : 'text-[#92400e]'
          }`}
        >
          {isComplete ? t('langStatusComplete') : t('langStatusPartial')}
        </p>

        {/* Per-screen completeness grid */}
        {auditOpen && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-1">
            {SCREEN_CHECK_GROUPS.map((grp) => {
              const allOk = grp.keys.every((k) => !missingSet.has(k));
              return (
                <div
                  key={grp.labelKey}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                    allOk
                      ? 'bg-[#f0fdf4] border-[#bbf7d0] text-[#14532d]'
                      : 'bg-[#fffbeb] border-[#fde68a] text-[#92400e]'
                  }`}
                >
                  <span className="font-medium truncate">{t(grp.labelKey)}</span>
                  <span className="inline-flex items-center gap-1 shrink-0 font-semibold">
                    {allOk ? (
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {allOk ? t('langAllScreensPass') : t('langAllScreensPending')}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Simple Search */}
      <div className="relative max-w-md">
        <Search
          className="h-4 w-4 text-[#6d8276] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('languageSearchPlaceholder')}
          className="w-full min-h-[44px] rounded-lg border border-[#c8d8cb] bg-white pl-10 pr-4 text-sm text-[#0e281b] focus:outline-none focus:ring-2 focus:ring-[#166534]"
        />
      </div>

      {/* Touch-friendly Language Tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
        {orderedLanguages.map((lang) => {
          const isSelected = lang.code === language.code;
          const isDefault = lang.code === DEFAULT_DEMO_LANGUAGE;
          return (
            <button
              key={lang.code}
              type="button"
              onClick={() => {
                setLanguageCode(lang.code);
                onAfterSelect?.();
              }}
              aria-pressed={isSelected}
              className={`text-left rounded-xl border p-4 min-h-[82px] flex items-center justify-between gap-3 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#166534] ${
                isSelected
                  ? 'bg-[#0e281b] text-white border-[#0e281b]'
                  : 'bg-white text-[#0e281b] border-[#d6e2d8] hover:border-[#166534] hover:bg-[#f2f9f4]'
              }`}
            >
              <div className="min-w-0 space-y-1">
                <p className="text-lg font-semibold leading-tight truncate">
                  {lang.nativeName}
                </p>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className={isSelected ? 'text-[#c7ddd0]' : 'text-[#5d7367]'}>
                    {lang.code === 'en' ? lang.englishName : lang.englishName}
                  </span>
                  {isDefault && (
                    <span
                      className={`text-[11px] font-medium ${
                        isSelected ? 'text-[#86efac]' : 'text-[#166534]'
                      }`}
                    >
                      · {t('languageDefaultTag')}
                    </span>
                  )}
                  {!lang.browserSttLikely && (
                    <span
                      className={`text-[11px] ${
                        isSelected ? 'text-[#fde68a]' : 'text-[#8a5a00]'
                      }`}
                    >
                      · {t('voiceLimitedBadge')}
                    </span>
                  )}
                </div>
              </div>

              {isSelected && (
                <span className="h-7 w-7 rounded-full bg-[#22c55e] text-[#0a1f15] flex items-center justify-center shrink-0">
                  <Check className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
