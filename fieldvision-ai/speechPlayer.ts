import { useCallback, useEffect, useRef, useState } from 'react';

export interface SpeakOptions {
  text: string;
  bcp47: string;
  languageName: string;
  errorMessage?: string;
}

export interface SpeechController {
  speakingId: string | null;
  pausedId: string | null;
  loadingId: string | null;
  audioError: string | null;
  speak: (id: string, opts: SpeakOptions) => Promise<void>;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  clearError: () => void;
}

function findBestBrowserVoice(bcp47: string): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const target = bcp47.toLowerCase();
  const baseLang = target.split('-')[0];

  return (
    voices.find((v) => v.lang.toLowerCase() === target) ??
    voices.find((v) => v.lang.toLowerCase().startsWith(`${baseLang}-`)) ??
    voices.find((v) => v.lang.toLowerCase() === baseLang) ??
    null
  );
}

/**
 * Shared text-to-speech playback hook supporting Listen, Pause, Resume, Replay, and Stop.
 * Uses server-side Gemini TTS (`/api/tts`, returning playable WAV audio) for accurate
 * pronunciation across Indian languages, and falls back gracefully to browser `speechSynthesis`.
 */
export function useSpeechPlayer(): SpeechController {
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [pausedId, setPausedId] = useState<string | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const cacheRef = useRef<Map<string, string>>(new Map());
  const activeIdRef = useRef<string | null>(null);
  const modeRef = useRef<'audio' | 'browser' | null>(null);

  const stop = useCallback(() => {
    activeIdRef.current = null;
    modeRef.current = null;
    setSpeakingId(null);
    setPausedId(null);
    setLoadingId(null);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const pause = useCallback(() => {
    if (!activeIdRef.current || !speakingId) return;
    if (modeRef.current === 'audio' && audioRef.current) {
      audioRef.current.pause();
      setPausedId(activeIdRef.current);
      setSpeakingId(null);
    } else if (
      modeRef.current === 'browser' &&
      typeof window !== 'undefined' &&
      'speechSynthesis' in window
    ) {
      window.speechSynthesis.pause();
      setPausedId(activeIdRef.current);
      setSpeakingId(null);
    }
  }, [speakingId]);

  const resume = useCallback(() => {
    if (!activeIdRef.current || !pausedId) return;
    if (modeRef.current === 'audio' && audioRef.current) {
      void audioRef.current.play().then(() => {
        setSpeakingId(activeIdRef.current);
        setPausedId(null);
      });
    } else if (
      modeRef.current === 'browser' &&
      typeof window !== 'undefined' &&
      'speechSynthesis' in window
    ) {
      window.speechSynthesis.resume();
      setSpeakingId(activeIdRef.current);
      setPausedId(null);
    }
  }, [pausedId]);

  useEffect(() => {
    return () => {
      stop();
    };
  }, [stop]);

  const speakWithBrowser = useCallback(
    (id: string, text: string, bcp47: string, fallbackErr?: string): boolean => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        return false;
      }
      const matchedVoice = findBestBrowserVoice(bcp47);
      if (!matchedVoice) {
        return false;
      }

      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.voice = matchedVoice;
      utterance.lang = matchedVoice.lang || bcp47;
      utterance.rate = 0.94;
      modeRef.current = 'browser';
      utterance.onstart = () => {
        if (activeIdRef.current === id) {
          setLoadingId(null);
          setPausedId(null);
          setSpeakingId(id);
        }
      };
      utterance.onend = () => {
        if (activeIdRef.current === id) {
          activeIdRef.current = null;
          modeRef.current = null;
          setSpeakingId(null);
          setPausedId(null);
        }
      };
      utterance.onerror = () => {
        if (activeIdRef.current === id) {
          activeIdRef.current = null;
          modeRef.current = null;
          setSpeakingId(null);
          setPausedId(null);
          setLoadingId(null);
          setAudioError(fallbackErr || 'Voice playback failed on this device.');
        }
      };
      window.speechSynthesis.speak(utterance);
      return true;
    },
    [],
  );

  const playBase64Wav = useCallback(
    (id: string, dataUrl: string): Promise<void> => {
      return new Promise((resolve, reject) => {
        const audio = new Audio(dataUrl);
        audioRef.current = audio;
        modeRef.current = 'audio';
        audio.onended = () => {
          if (activeIdRef.current === id) {
            activeIdRef.current = null;
            modeRef.current = null;
            setSpeakingId(null);
            setPausedId(null);
            audioRef.current = null;
          }
          resolve();
        };
        audio.onerror = () => {
          reject(new Error('Audio playback failed'));
        };
        audio
          .play()
          .then(() => {
            if (activeIdRef.current === id) {
              setLoadingId(null);
              setPausedId(null);
              setSpeakingId(id);
            }
          })
          .catch((err) => reject(err));
      });
    },
    [],
  );

  const speak = useCallback(
    async (id: string, opts: SpeakOptions) => {
      const cleanText = opts.text.trim();
      if (!cleanText) return;

      // Resume if currently paused on this same item
      if (pausedId === id) {
        resume();
        return;
      }

      // Stop if clicking the actively playing or loading item
      if (speakingId === id || loadingId === id) {
        stop();
        return;
      }

      stop();
      setAudioError(null);
      activeIdRef.current = id;
      setLoadingId(id);

      const cacheKey = `${opts.bcp47}::${cleanText.slice(0, 300)}`;
      const cachedAudio = cacheRef.current.get(cacheKey);
      if (cachedAudio) {
        try {
          await playBase64Wav(id, cachedAudio);
          return;
        } catch {
          cacheRef.current.delete(cacheKey);
        }
      }

      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: cleanText.slice(0, 1200),
            languageCode: opts.bcp47,
            languageName: opts.languageName,
          }),
        });
        const data = (await res.json().catch(() => null)) as {
          audioBase64?: string;
          mimeType?: string;
          error?: string;
        } | null;

        if (activeIdRef.current !== id) return;

        if (res.ok && data?.audioBase64) {
          const mime = data.mimeType || 'audio/wav';
          const dataUrl = `data:${mime};base64,${data.audioBase64}`;
          cacheRef.current.set(cacheKey, dataUrl);
          await playBase64Wav(id, dataUrl);
          return;
        }
        throw new Error(data?.error || 'TTS service unavailable');
      } catch {
        if (activeIdRef.current !== id) return;
        const ok = speakWithBrowser(id, cleanText, opts.bcp47, opts.errorMessage);
        if (!ok) {
          activeIdRef.current = null;
          modeRef.current = null;
          setLoadingId(null);
          setSpeakingId(null);
          setPausedId(null);
          setAudioError(
            opts.errorMessage ||
              `Voice playback is unavailable for ${opts.languageName} right now.`,
          );
        }
      }
    },
    [speakingId, pausedId, loadingId, stop, resume, playBase64Wav, speakWithBrowser],
  );

  const clearError = useCallback(() => setAudioError(null), []);

  return {
    speakingId,
    pausedId,
    loadingId,
    audioError,
    speak,
    pause,
    resume,
    stop,
    clearError,
  };
}
