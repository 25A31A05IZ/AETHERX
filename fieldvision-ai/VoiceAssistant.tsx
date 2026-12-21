import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  Mic,
  MicOff,
  Navigation,
  Pause,
  Play,
  RotateCcw,
  Send,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import type { PageId } from '../types/fieldvision';
import { useLanguage } from '../contexts/LanguageContext';
import type { SpeechController } from '../utils/speechPlayer';

export interface VoiceTurn {
  id: string;
  question: string;
  answer: string;
  followUpQuestions: string[];
  navigatedTo?: PageId | null;
  languageCode: string;
  createdAt: string;
}

interface VoiceAssistantProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (page: PageId) => void;
  farmContext: string;
  speech: SpeechController;
  initialPrompt?: string | null;
  onClearInitialPrompt?: () => void;
}

type SpeechRecognitionCtor = new () => {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('read_error'));
    };
    reader.onerror = () => reject(new Error('read_error'));
    reader.readAsDataURL(blob);
  });
}

const VALID_NAV_PAGES: PageId[] = [
  'dashboard',
  'satellite',
  'photo-analysis',
  'combined',
  'recommendations',
  'profile',
  'language',
];

export function VoiceAssistant({
  open,
  onClose,
  onNavigate,
  farmContext,
  speech,
  initialPrompt,
  onClearInitialPrompt,
}: VoiceAssistantProps) {
  const { language, t } = useLanguage();
  const [questionInput, setQuestionInput] = useState('');
  const [turns, setTurns] = useState<VoiceTurn[]>([]);
  const [isListening, setIsListening] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isAsking, setIsAsking] = useState(false);
  const [voiceStatusMsg, setVoiceStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const recognitionRef = useRef<InstanceType<SpeechRecognitionCtor> | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  const browserSttAvailable = Boolean(getSpeechRecognitionCtor());
  const canRecordAudio =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined';

  useEffect(() => {
    if (open) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [turns, open]);

  const stopAllCapture = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsListening(false);
    setIsRecording(false);
  }, []);

  useEffect(() => {
    if (!open) {
      stopAllCapture();
    }
  }, [open, stopAllCapture]);

  const getLocalizedPageLabel = useCallback(
    (page: PageId): string => {
      switch (page) {
        case 'landing':
          return t('navLandingHome');
        case 'dashboard':
          return t('navDashboard');
        case 'satellite':
          return t('navSatellite');
        case 'photo-analysis':
          return t('navPhoto');
        case 'soil':
          return t('navSoil');
        case 'water':
          return t('navWater');
        case 'auth':
          return t('authPageTitle');
        case 'auth-action':
          return t('authActionPageTitle');
        case 'combined':
          return t('navCombined');
        case 'history':
          return t('navHistory');
        case 'recommendations':
          return t('navRecommendations');
        case 'profile':
          return t('navProfile');
        case 'language':
          return t('navLanguage');
        case 'settings':
          return t('navSettings');
      }
    },
    [t],
  );

  const askQuestion = useCallback(
    async (rawQuestion: string) => {
      const clean = rawQuestion.trim();
      if (!clean || isAsking) return;

      setErrorMsg(null);
      setVoiceStatusMsg(null);
      setIsAsking(true);
      setQuestionInput('');

      try {
        const res = await fetch('/api/voice-assistant', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question: clean,
            targetLanguage: language.englishName,
            targetNativeName: language.nativeName,
            farmContext,
          }),
        });
        const data = (await res.json().catch(() => null)) as {
          answer?: string;
          followUpQuestions?: string[];
          navigateTo?: string;
          error?: string;
        } | null;

        if (!res.ok || !data?.answer) {
          throw new Error('voice_api_failed');
        }

        const matchedNav =
          typeof data.navigateTo === 'string' &&
          VALID_NAV_PAGES.includes(data.navigateTo as PageId)
            ? (data.navigateTo as PageId)
            : null;

        if (matchedNav) {
          onNavigate(matchedNav);
        }

        const newTurn: VoiceTurn = {
          id: `turn-${Date.now()}`,
          question: clean,
          answer: data.answer,
          followUpQuestions: data.followUpQuestions ?? [],
          navigatedTo: matchedNav,
          languageCode: language.bcp47,
          createdAt: new Date().toISOString(),
        };
        setTurns((prev) => [...prev, newTurn]);

        // Auto-read answer aloud in the selected language
        void speech.speak(newTurn.id, {
          text: newTurn.answer,
          bcp47: language.bcp47,
          languageName: language.englishName,
          errorMessage: t('voiceAudioError'),
        });
      } catch {
        setErrorMsg(t('voiceNetworkError'));
      } finally {
        setIsAsking(false);
      }
    },
    [
      isAsking,
      language.englishName,
      language.nativeName,
      language.bcp47,
      farmContext,
      speech,
      onNavigate,
      t,
    ],
  );

  // Run preset prompt passed from Dashboard microphone shortcuts
  useEffect(() => {
    if (open && initialPrompt) {
      void askQuestion(initialPrompt);
      onClearInitialPrompt?.();
    }
  }, [open, initialPrompt, askQuestion, onClearInitialPrompt]);

  const startMediaRecordingFallback = useCallback(async () => {
    if (!canRecordAudio) {
      setVoiceStatusMsg(t('voiceNoSpeechMsg'));
      return;
    }
    setErrorMsg(null);
    setVoiceStatusMsg(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredMime = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/ogg')
          ? 'audio/ogg'
          : '';
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      recordedChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        setIsRecording(false);
        const audioBlob = new Blob(recordedChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (audioBlob.size < 400) return;

        setIsTranscribing(true);
        try {
          const audioBase64 = await blobToBase64(audioBlob);
          const res = await fetch('/api/transcribe-audio', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              audioBase64,
              mimeType: audioBlob.type.split(';')[0] || 'audio/webm',
              languageName: language.englishName,
            }),
          });
          const data = (await res.json().catch(() => null)) as {
            transcript?: string;
            error?: string;
          } | null;
          if (!res.ok || !data?.transcript) {
            throw new Error('transcribe_failed');
          }
          setQuestionInput(data.transcript);
          void askQuestion(data.transcript);
        } catch {
          setErrorMsg(t('voiceTranscribeError'));
        } finally {
          setIsTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setErrorMsg(t('voiceMicDeniedMsg'));
    }
  }, [canRecordAudio, language.englishName, t, askQuestion]);

  const handleMicPress = () => {
    speech.stop();
    setErrorMsg(null);
    setVoiceStatusMsg(null);

    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor || !language.browserSttLikely) {
      if (canRecordAudio) {
        if (!language.browserSttLikely) {
          setVoiceStatusMsg(t('voiceNoSpeechMsg'));
        }
        void startMediaRecordingFallback();
      } else {
        setVoiceStatusMsg(t('voiceNoSpeechMsg'));
      }
      return;
    }

    try {
      const recognition = new Ctor();
      recognition.lang = language.bcp47;
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.continuous = false;

      let capturedTranscript = '';

      recognition.onresult = (event) => {
        const res = event.results?.[0]?.[0]?.transcript?.trim() ?? '';
        if (res) {
          capturedTranscript = res;
          setQuestionInput(res);
          void askQuestion(res);
        }
      };
      recognition.onerror = (event) => {
        setIsListening(false);
        recognitionRef.current = null;
        if (event.error === 'not-allowed' || event.error === 'permission-denied') {
          setErrorMsg(t('voiceMicDeniedMsg'));
        } else if (
          event.error === 'language-not-supported' ||
          event.error === 'service-not-allowed'
        ) {
          setVoiceStatusMsg(t('voiceNoSpeechMsg'));
        } else if (event.error !== 'no-speech' && !capturedTranscript) {
          setVoiceStatusMsg(t('voiceNoSpeechMsg'));
        }
      };
      recognition.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
      };

      recognitionRef.current = recognition;
      recognition.start();
      setIsListening(true);
    } catch {
      if (canRecordAudio) {
        void startMediaRecordingFallback();
      } else {
        setVoiceStatusMsg(t('voiceNoSpeechMsg'));
      }
    }
  };

  if (!open) return null;

  const quickPrompts = [
    t('vaQuickPrompt1'),
    t('vaQuickPrompt2'),
    t('vaQuickPrompt3'),
    t('vaQuickPrompt4'),
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:justify-end bg-[#07150e]/55 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={t('voiceTitle')}
    >
      <div className="w-full sm:max-w-lg h-[92vh] sm:h-full bg-white flex flex-col shadow-2xl border-l border-[#dde5de] rounded-t-2xl sm:rounded-none overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 bg-[#0e281b] text-white">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold truncate">
              {t('voiceTitle')}
            </h2>
            <p className="text-xs text-[#b7d1c1] truncate">
              {language.nativeName}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              speech.stop();
              stopAllCapture();
              onClose();
            }}
            className="p-2 rounded-lg text-[#d7e8dc] hover:bg-white/10 hover:text-white transition-colors"
            aria-label={t('voiceClose')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Conversation Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5 bg-[#f7faf7]">
          {/* Big Microphone Control */}
          <div className="bg-white border border-[#dde5de] rounded-2xl p-5 flex flex-col items-center text-center gap-3">
            <button
              type="button"
              onClick={handleMicPress}
              disabled={isAsking || isTranscribing}
              className={`h-20 w-20 rounded-full flex items-center justify-center transition-all focus:outline-none focus-visible:ring-4 focus-visible:ring-[#86efac] disabled:opacity-60 shadow-md ${
                isListening || isRecording
                  ? 'bg-[#dc2626] text-white scale-105'
                  : 'bg-[#14532d] text-white hover:bg-[#0e281b]'
              }`}
              aria-label={
                isListening
                  ? t('micListening')
                  : isRecording
                    ? t('micRecordingFallback')
                    : t('micTapToSpeak')
              }
            >
              {isTranscribing ? (
                <Loader2 className="h-8 w-8 animate-spin" aria-hidden="true" />
              ) : isListening || isRecording ? (
                <MicOff className="h-8 w-8" aria-hidden="true" />
              ) : (
                <Mic className="h-8 w-8" aria-hidden="true" />
              )}
            </button>

            <p className="text-sm font-semibold text-[#0e281b]">
              {isTranscribing
                ? t('micTranscribing')
                : isListening
                  ? t('micListening')
                  : isRecording
                    ? t('micRecordingFallback')
                    : t('micTapToSpeak')}
            </p>
            <p className="text-xs text-[#5d7367] max-w-xs leading-relaxed">
              {t('voiceSubtitle')}
            </p>

            {/* Explicit Record Audio fallback button when Web Speech API is available too */}
            {browserSttAvailable && canRecordAudio && !isListening && !isRecording && (
              <button
                type="button"
                onClick={() => void startMediaRecordingFallback()}
                disabled={isAsking || isTranscribing}
                className="text-xs font-medium text-[#166534] hover:underline"
              >
                {t('micRecordAlt')}
              </button>
            )}
          </div>

          {/* Language voice capability or playback notice */}
          {(voiceStatusMsg || speech.audioError) && (
            <div className="flex items-start gap-2.5 rounded-lg bg-[#fffbeb] border border-[#fde68a] p-3.5 text-xs text-[#78350f] leading-relaxed">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#b45309]" aria-hidden="true" />
              <span>{voiceStatusMsg || speech.audioError}</span>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg bg-[#fef2f2] border border-[#fecaca] p-3.5 text-xs text-[#991b1b] leading-relaxed"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Quick Tap Questions */}
          {turns.length === 0 && (
            <div className="space-y-2.5">
              <p className="text-xs font-medium text-[#4f6559]">
                {t('voiceQuickPromptsLabel')}
              </p>
              <div className="grid grid-cols-1 gap-2">
                {quickPrompts.map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={isAsking}
                    onClick={() => void askQuestion(q)}
                    className="w-full text-left rounded-xl bg-white border border-[#d6e2d8] hover:border-[#166534] hover:bg-[#f0fdf4] px-4 py-3 text-sm font-medium text-[#0e281b] transition-colors min-h-[46px]"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Spoken Conversation Transcript */}
          <div className="space-y-4">
            {turns.map((turn) => {
              const isPlaying = speech.speakingId === turn.id;
              const isPaused = speech.pausedId === turn.id;
              const isLoadingVoice = speech.loadingId === turn.id;
              return (
                <div key={turn.id} className="space-y-2.5">
                  <div className="ml-6 rounded-xl bg-[#0e281b] text-white px-4 py-3 text-sm leading-relaxed">
                    <p className="text-[11px] text-[#86efac] mb-0.5">{t('voiceYouSaid')}</p>
                    <p>{turn.question}</p>
                  </div>

                  <div className="mr-4 rounded-xl bg-white border border-[#cde0d1] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[11px] font-medium text-[#166534]">
                        {t('voiceReplyLabel')}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {isPlaying || isPaused ? (
                          <>
                            <button
                              type="button"
                              onClick={() => (isPaused ? speech.resume() : speech.pause())}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#f0fdf4] text-[#14532d] border border-[#86efac] text-xs font-medium hover:bg-[#dcfce7]"
                            >
                              {isPaused ? (
                                <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                              ) : (
                                <Pause className="h-3 w-3" aria-hidden="true" />
                              )}
                              <span>{isPaused ? t('resumeVoiceBtn') : t('pauseVoiceBtn')}</span>
                            </button>
                            <button
                              type="button"
                              onClick={speech.stop}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#fef2f2] text-[#991b1b] border border-[#fecaca] text-xs font-medium hover:bg-[#fee2e2]"
                            >
                              <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                              <span>{t('stopSpeakingBtn')}</span>
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              void speech.speak(turn.id, {
                                text: turn.answer,
                                bcp47: turn.languageCode,
                                languageName: language.englishName,
                                errorMessage: t('voiceAudioError'),
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#f0f7f2] text-[#14532d] border border-[#c8dfc9] text-xs font-medium hover:bg-[#dcfce7]"
                          >
                            {isLoadingVoice ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <RotateCcw className="h-3 w-3" aria-hidden="true" />
                            )}
                            <span>{isLoadingVoice ? t('loadingVoiceBtn') : t('replayBtn')}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {turn.navigatedTo && (
                      <div className="inline-flex items-center gap-1.5 rounded-md bg-[#eef6f0] border border-[#cde0d1] px-2.5 py-1 text-xs font-medium text-[#14532d]">
                        <Navigation className="h-3 w-3" aria-hidden="true" />
                        <span>
                          {t('voiceNavOpenedLabel')} {getLocalizedPageLabel(turn.navigatedTo)}
                        </span>
                      </div>
                    )}

                    <p className="text-[15px] leading-relaxed text-[#0e281b]">
                      {turn.answer}
                    </p>

                    {turn.followUpQuestions.length > 0 && (
                      <div className="pt-2 border-t border-[#eef3ef] flex flex-wrap gap-2">
                        {turn.followUpQuestions.map((fq) => (
                          <button
                            key={fq}
                            type="button"
                            disabled={isAsking}
                            onClick={() => void askQuestion(fq)}
                            className="text-left text-xs font-medium text-[#166534] bg-[#f4faf5] hover:bg-[#e3f5e7] border border-[#d2e6d5] rounded-lg px-3 py-1.5 transition-colors"
                          >
                            {fq}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {isAsking && (
              <div className="mr-4 rounded-xl bg-white border border-[#cde0d1] p-4 flex items-center gap-3 text-sm text-[#33483c]">
                <Loader2 className="h-4 w-4 animate-spin text-[#166534] shrink-0" aria-hidden="true" />
                <span>{t('voiceThinking')}</span>
              </div>
            )}
            <div ref={listEndRef} />
          </div>

          <p className="text-[11px] leading-relaxed text-[#5d7367] text-center px-2">
            {t('voiceDisclaimer')}
          </p>
        </div>

        {/* Typed Input Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void askQuestion(questionInput);
          }}
          className="border-t border-[#dde5de] bg-white p-3.5 flex items-center gap-2"
        >
          <input
            type="text"
            value={questionInput}
            onChange={(e) => setQuestionInput(e.target.value)}
            placeholder={t('typeQuestionPlaceholder')}
            className="flex-1 min-h-[46px] rounded-xl border border-[#c8d8cb] bg-[#f8fbf8] px-3.5 text-sm text-[#0e281b] focus:outline-none focus:ring-2 focus:ring-[#166534]"
          />
          <button
            type="submit"
            disabled={isAsking || !questionInput.trim()}
            className="min-h-[46px] px-4 rounded-xl bg-[#0e281b] text-white text-sm font-medium inline-flex items-center gap-1.5 hover:bg-[#1a4b32] disabled:opacity-45 transition-colors shrink-0"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>{t('sendQuestion')}</span>
          </button>
        </form>

        {/* Sticky playback controls banner while reading aloud */}
        {(speech.speakingId || speech.pausedId) && (
          <div className="bg-[#14532d] text-white px-4 py-2 flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-2 truncate">
              <Volume2 className="h-4 w-4 text-[#86efac] shrink-0" aria-hidden="true" />
              <span className="truncate">{language.nativeName}</span>
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => (speech.pausedId ? speech.resume() : speech.pause())}
                className="px-2.5 py-1 rounded-md bg-white/15 hover:bg-white/25 font-medium"
              >
                {speech.pausedId ? t('resumeVoiceBtn') : t('pauseVoiceBtn')}
              </button>
              <button
                type="button"
                onClick={speech.stop}
                className="px-2.5 py-1 rounded-md bg-white/15 hover:bg-white/25 font-medium"
              >
                {t('stopSpeakingBtn')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
