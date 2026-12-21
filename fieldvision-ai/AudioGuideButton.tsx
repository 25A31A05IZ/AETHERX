import { Loader2, Pause, Play, Square, Volume2 } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import type { SpeechController } from '../utils/speechPlayer';

interface AudioGuideButtonProps {
  id: string;
  text: string;
  speech: SpeechController;
  label?: string;
  size?: 'sm' | 'md';
  variant?: 'outline' | 'solid';
}

export function AudioGuideButton({
  id,
  text,
  speech,
  label,
  size = 'md',
  variant = 'outline',
}: AudioGuideButtonProps) {
  const { language, t } = useLanguage();
  const isPlaying = speech.speakingId === id;
  const isPaused = speech.pausedId === id;
  const isLoading = speech.loadingId === id;

  const sizeClass =
    size === 'sm'
      ? 'px-3 py-1.5 text-xs min-h-[34px]'
      : 'px-4 py-2.5 text-sm min-h-[44px]';

  if (isPlaying || isPaused) {
    return (
      <div className="inline-flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => (isPaused ? speech.resume() : speech.pause())}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg border font-medium transition-colors whitespace-nowrap shrink-0 bg-[#f0fdf4] text-[#14532d] border-[#86efac] hover:bg-[#dcfce7] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#166534] ${sizeClass}`}
        >
          {isPaused ? (
            <Play className="h-3.5 w-3.5 fill-current shrink-0" aria-hidden="true" />
          ) : (
            <Pause className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          )}
          <span>{isPaused ? t('resumeVoiceBtn') : t('pauseVoiceBtn')}</span>
        </button>
        <button
          type="button"
          onClick={speech.stop}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg border font-medium transition-colors whitespace-nowrap shrink-0 bg-[#fef2f2] text-[#991b1b] border-[#fecaca] hover:bg-[#fee2e2] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#dc2626] ${sizeClass}`}
          aria-label={t('stopSpeakingBtn')}
        >
          <Square className="h-3 w-3 fill-current shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">{t('stopSpeakingBtn')}</span>
        </button>
      </div>
    );
  }

  const variantClass =
    variant === 'solid'
      ? 'bg-[#14532d] text-white border-[#14532d] hover:bg-[#0e281b]'
      : 'bg-white text-[#0e281b] border-[#b9d0be] hover:bg-[#f1f6f2]';

  const displayLabel = isLoading
    ? t('loadingVoiceBtn')
    : label || t('listenGuideBtn');

  return (
    <button
      type="button"
      onClick={() =>
        void speech.speak(id, {
          text,
          bcp47: language.bcp47,
          languageName: language.englishName,
          errorMessage: t('voiceAudioError'),
        })
      }
      className={`inline-flex items-center justify-center gap-2 rounded-lg border font-medium transition-colors whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#166534] ${sizeClass} ${variantClass}`}
    >
      {isLoading ? (
        <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
      ) : (
        <Volume2 className="h-4 w-4 shrink-0" aria-hidden="true" />
      )}
      <span>{displayLabel}</span>
    </button>
  );
}
