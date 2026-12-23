import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AUDIO_RATE_OPTIONS,
  AUDIO_RATE_STORAGE_KEY,
  AUDIO_VOICE_STORAGE_KEY,
  isSpeechSynthesisSupported,
  scoreVoice,
} from '../lib/articleAudio';

export type SpeechPlaybackStatus = 'idle' | 'playing' | 'paused';

interface UseArticleSpeechOptions {
  chunks: string[];
  onComplete?: () => void;
}

export function useArticleSpeech({ chunks, onComplete }: UseArticleSpeechOptions) {
  const supported = isSpeechSynthesisSupported();

  const [status, setStatus] = useState<SpeechPlaybackStatus>('idle');
  const [chunkIndex, setChunkIndex] = useState(0);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [rate, setRate] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(AUDIO_RATE_STORAGE_KEY));
      return AUDIO_RATE_OPTIONS.includes(saved as (typeof AUDIO_RATE_OPTIONS)[number]) ? saved : 1;
    } catch {
      return 1;
    }
  });
  const [selectedVoiceURI, setSelectedVoiceURI] = useState<string>(() => {
    try {
      return localStorage.getItem(AUDIO_VOICE_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });

  // Retain active utterance in a ref so Chromium/Android GC cannot collect it mid-sentence
  const activeUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const pendingStartTimerRef = useRef<number | null>(null);
  const playSessionRef = useRef(0);
  const rateRef = useRef(rate);
  const voiceRef = useRef<SpeechSynthesisVoice | null>(null);
  const chunksRef = useRef(chunks);
  const chunkIndexRef = useRef(chunkIndex);
  const onCompleteRef = useRef(onComplete);

  rateRef.current = rate;
  chunksRef.current = chunks;
  chunkIndexRef.current = chunkIndex;
  onCompleteRef.current = onComplete;

  const clearPendingTimer = useCallback(() => {
    if (pendingStartTimerRef.current !== null) {
      window.clearTimeout(pendingStartTimerRef.current);
      pendingStartTimerRef.current = null;
    }
  }, []);

  // Load device voices (populates asynchronously on Chrome/Edge/Android)
  useEffect(() => {
    if (!supported) return;

    const loadVoices = () => {
      const all = window.speechSynthesis.getVoices();
      if (all.length === 0) return;

      const english = all
        .filter((v) => v.lang.toLowerCase().startsWith('en'))
        .sort((a, b) => scoreVoice(b) - scoreVoice(a));

      const ordered =
        english.length > 0 ? english : all.slice().sort((a, b) => scoreVoice(b) - scoreVoice(a));
      setVoices(ordered);

      setSelectedVoiceURI((prev) => {
        if (prev && ordered.some((v) => v.voiceURI === prev)) return prev;
        return ordered[0]?.voiceURI || '';
      });
    };

    loadVoices();
    window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', loadVoices);
    };
  }, [supported]);

  useEffect(() => {
    voiceRef.current = voices.find((v) => v.voiceURI === selectedVoiceURI) || voices[0] || null;
  }, [voices, selectedVoiceURI]);

  const stop = useCallback(() => {
    playSessionRef.current += 1;
    clearPendingTimer();
    activeUtteranceRef.current = null;
    if (supported) {
      window.speechSynthesis.cancel();
    }
    setStatus('idle');
    setChunkIndex(0);
  }, [supported, clearPendingTimer]);

  const speakChunksFrom = useCallback(
    (overrideChunks: string[] | null, startIndex: number) => {
      if (!supported) return;
      const list = overrideChunks ?? chunksRef.current;
      if (overrideChunks) {
        chunksRef.current = overrideChunks;
      }

      if (startIndex < 0 || startIndex >= list.length) {
        stop();
        return;
      }

      const session = ++playSessionRef.current;
      clearPendingTimer();
      activeUtteranceRef.current = null;
      window.speechSynthesis.cancel();
      setChunkIndex(startIndex);
      setStatus('playing');

      const playStep = (idx: number) => {
        if (playSessionRef.current !== session) return;
        const currentList = chunksRef.current;
        if (idx >= currentList.length) {
          activeUtteranceRef.current = null;
          setStatus('idle');
          setChunkIndex(0);
          onCompleteRef.current?.();
          return;
        }

        const text = currentList[idx];
        if (!text || !text.trim()) {
          playStep(idx + 1);
          return;
        }

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = rateRef.current;
        if (voiceRef.current) {
          utterance.voice = voiceRef.current;
          utterance.lang = voiceRef.current.lang;
        } else {
          utterance.lang = 'en-US';
        }

        let finished = false;
        const advance = () => {
          if (finished || playSessionRef.current !== session) return;
          finished = true;
          playStep(idx + 1);
        };

        utterance.onstart = () => {
          if (playSessionRef.current !== session) return;
          setChunkIndex(idx);
          setStatus('playing');
        };

        utterance.onend = () => {
          advance();
        };

        utterance.onerror = (event) => {
          if (playSessionRef.current !== session) return;
          if (event.error === 'canceled' || event.error === 'interrupted') {
            return;
          }
          // Skip transient synthesis error so the rest of the article continues playing
          advance();
        };

        // Hold strong reference to prevent GC from swallowing onend mid-article
        activeUtteranceRef.current = utterance;

        try {
          window.speechSynthesis.speak(utterance);
        } catch {
          advance();
        }
      };

      // Small delay after cancel() avoids dropped utterances in Chrome/Safari/Android
      pendingStartTimerRef.current = window.setTimeout(() => {
        pendingStartTimerRef.current = null;
        playStep(startIndex);
      }, 60);
    },
    [supported, stop, clearPendingTimer]
  );

  const playFrom = useCallback(
    (startIndex: number) => {
      speakChunksFrom(null, startIndex);
    },
    [speakChunksFrom]
  );

  const playChunks = useCallback(
    (nextChunks: string[], startIndex = 0) => {
      speakChunksFrom(nextChunks, startIndex);
    },
    [speakChunksFrom]
  );

  const pause = useCallback(() => {
    if (!supported || status !== 'playing') return;
    window.speechSynthesis.pause();
    setStatus('paused');
  }, [supported, status]);

  const resume = useCallback(() => {
    if (!supported || status !== 'paused') return;
    window.speechSynthesis.resume();
    setStatus('playing');
    // Fallback if mobile browser cleared the paused queue silently
    window.setTimeout(() => {
      if (
        playSessionRef.current > 0 &&
        !window.speechSynthesis.speaking &&
        !window.speechSynthesis.paused
      ) {
        speakChunksFrom(null, chunkIndexRef.current);
      }
    }, 150);
  }, [supported, status, speakChunksFrom]);

  const togglePlayPause = useCallback(() => {
    if (status === 'playing') {
      pause();
    } else if (status === 'paused') {
      resume();
    } else {
      playFrom(chunkIndexRef.current);
    }
  }, [status, pause, resume, playFrom]);

  const skip = useCallback(
    (delta: number) => {
      const len = chunksRef.current.length;
      if (len === 0) return;
      const nextIdx = Math.max(0, Math.min(len - 1, chunkIndexRef.current + delta));
      if (status === 'idle') {
        setChunkIndex(nextIdx);
      } else {
        playFrom(nextIdx);
      }
    },
    [status, playFrom]
  );

  const changeRate = useCallback(
    (nextRate: number) => {
      setRate(nextRate);
      rateRef.current = nextRate;
      try {
        localStorage.setItem(AUDIO_RATE_STORAGE_KEY, String(nextRate));
      } catch {
        // Ignore storage limits
      }
      if (status === 'playing') {
        speakChunksFrom(null, chunkIndexRef.current);
      }
    },
    [status, speakChunksFrom]
  );

  const cycleRate = useCallback(() => {
    const idx = AUDIO_RATE_OPTIONS.indexOf(rateRef.current as (typeof AUDIO_RATE_OPTIONS)[number]);
    changeRate(AUDIO_RATE_OPTIONS[(idx + 1) % AUDIO_RATE_OPTIONS.length]);
  }, [changeRate]);

  const changeVoice = useCallback(
    (voiceURI: string) => {
      setSelectedVoiceURI(voiceURI);
      voiceRef.current = voices.find((v) => v.voiceURI === voiceURI) || voices[0] || null;
      try {
        localStorage.setItem(AUDIO_VOICE_STORAGE_KEY, voiceURI);
      } catch {
        // Ignore storage limits
      }
      if (status === 'playing') {
        speakChunksFrom(null, chunkIndexRef.current);
      }
    },
    [voices, status, speakChunksFrom]
  );

  // Cancel cleanly on unmount
  useEffect(() => {
    return () => {
      playSessionRef.current += 1;
      clearPendingTimer();
      activeUtteranceRef.current = null;
      if (supported) {
        window.speechSynthesis.cancel();
      }
    };
  }, [supported, clearPendingTimer]);

  return {
    supported,
    status,
    chunkIndex,
    setChunkIndex,
    voices,
    rate,
    selectedVoiceURI,
    playFrom,
    playChunks,
    pause,
    resume,
    togglePlayPause,
    stop,
    skip,
    changeRate,
    cycleRate,
    changeVoice,
  };
}
