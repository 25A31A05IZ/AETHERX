import { Globe, Loader2 } from 'lucide-react';
import { SUPPORTED_LANGUAGES } from '../data/languages';
import { useLanguage } from '../contexts/LanguageContext';

interface LanguageSelectorProps {
  compact?: boolean;
  onOpenAll?: () => void;
}

export function LanguageSelector({ compact = false, onOpenAll }: LanguageSelectorProps) {
  const { language, setLanguageCode, t, isTranslatingUi } = useLanguage();

  if (compact) {
    return (
      <label className="inline-flex items-center gap-2 rounded-lg border border-[#c8d8cb] dark:border-white/15 bg-white dark:bg-[#0f2419] px-2.5 py-1.5 text-xs font-medium text-[#0e281b] dark:text-[#ecf5ef] hover:border-[#8bb394] transition-colors shrink-0">
        {isTranslatingUi ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#166534] dark:text-[#86efac] shrink-0" aria-hidden="true" />
        ) : (
          <Globe className="h-3.5 w-3.5 text-[#166534] dark:text-[#86efac] shrink-0" aria-hidden="true" />
        )}
        <select
          aria-label={t('languageLabel')}
          value={language.code}
          onChange={(e) => setLanguageCode(e.target.value)}
          className="bg-transparent text-xs font-medium text-[#0e281b] dark:text-[#ecf5ef] focus:outline-none cursor-pointer max-w-[125px] sm:max-w-[165px]"
        >
          {SUPPORTED_LANGUAGES.map((lang) => (
            <option key={lang.code} value={lang.code} className="bg-white dark:bg-[#0f2419] text-[#0e281b] dark:text-[#ecf5ef]">
              {lang.nativeName}
            </option>
          ))}
        </select>
      </label>
    );
  }

  return (
    <div className="bg-white dark:bg-[#0f2419] border border-[#dde5de] dark:border-white/10 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div className="flex items-start gap-3 min-w-0">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#e8f5eb] dark:bg-[#183827] text-[#14532d] dark:text-[#86efac] shrink-0">
          {isTranslatingUi ? (
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
          ) : (
            <Globe className="h-5 w-5" aria-hidden="true" />
          )}
        </span>
        <div className="min-w-0">
          <p className="font-display text-sm font-bold text-[#0e281b] dark:text-white">
            {t('languageLabel')}
          </p>
          <p className="text-xs text-[#4f6559] dark:text-[#96b0a1] mt-0.5 leading-relaxed">
            {isTranslatingUi ? t('translatingUi') : t('languageHint')}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <select
          aria-label={t('languageLabel')}
          value={language.code}
          onChange={(e) => setLanguageCode(e.target.value)}
          className="w-full sm:w-auto min-w-[210px] min-h-[42px] rounded-xl border border-[#b9d0be] dark:border-white/15 bg-[#f8fbf8] dark:bg-[#0a1a12] px-3.5 py-2 text-sm font-medium text-[#0e281b] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#166534] cursor-pointer"
        >
          {SUPPORTED_LANGUAGES.map((lang) => (
            <option key={lang.code} value={lang.code} className="bg-white dark:bg-[#0f2419] text-[#0e281b] dark:text-[#ecf5ef]">
              {lang.nativeName} — {lang.englishName}
            </option>
          ))}
        </select>
        {onOpenAll && (
          <button
            type="button"
            onClick={onOpenAll}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-[#c8d8cb] dark:border-white/15 bg-white dark:bg-transparent text-xs font-semibold text-[#14532d] dark:text-[#86efac] hover:bg-[#f0f7f2] dark:hover:bg-white/10 transition-colors whitespace-nowrap"
          >
            {t('languageOpenAllBtn')}
          </button>
        )}
      </div>
    </div>
  );
}
