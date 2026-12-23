import React, { useEffect, useMemo, useState } from 'react';
import {
  Headphones,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Square,
  Volume2,
} from 'lucide-react';
import {
  AUDIO_RATE_OPTIONS,
  countWords,
  estimateSpeechSeconds,
  extractArticleSpeechChunks,
  formatAudioDuration,
} from '../lib/articleAudio';
import { useArticleSpeech } from '../hooks/useArticleSpeech';

interface ArticleAudioPlayerProps {
  articleId: string;
  title: string;
  author?: string;
  excerpt?: string;
  content: string;
}

export function ArticleAudioPlayer({
  articleId,
  title,
  author,
  excerpt,
  content,
}: ArticleAudioPlayerProps) {
  const chunks = useMemo(
    () => extractArticleSpeechChunks(title, author, content, excerpt),
    [title, author, content, excerpt]
  );

  const wordCounts = useMemo(() => countWords(chunks), [chunks]);
  const [showSettings, setShowSettings] = useState(false);

  const {
    supported,
    status,
    chunkIndex,
    voices,
    rate,
    selectedVoiceURI,
    togglePlayPause,
    stop,
    skip,
    changeRate,
    cycleRate,
    changeVoice,
  } = useArticleSpeech({ chunks });

  useEffect(() => {
    stop();
  }, [articleId, stop]);

  if (!supported || chunks.length === 0) {
    return null;
  }

  const wordsBeforeCurrent = wordCounts.counts
    .slice(0, chunkIndex)
    .reduce((sum, count) => sum + count, 0);
  const progressPercent =
    status === 'idle' && chunkIndex === 0
      ? 0
      : Math.min(
          100,
          Math.round(
            ((wordsBeforeCurrent + (wordCounts.counts[chunkIndex] || 0) * 0.5) /
              Math.max(1, wordCounts.total)) *
              100
          )
        );

  const remainingWords = Math.max(0, wordCounts.total - wordsBeforeCurrent);
  const estimatedDuration = formatAudioDuration(estimateSpeechSeconds(remainingWords, rate));

  return (
    <div
      className="rounded-2xl border border-[#D8C19B]/90 bg-[#E9E0CE]/55 lk-vintage-grain px-4 py-3.5 sm:px-5 sm:py-4 shadow-[0_8px_24px_rgba(22,59,89,0.06)]"
      aria-label="Listen to this article"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Left: Primary play button + label */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={togglePlayPause}
            aria-label={
              status === 'playing'
                ? 'Pause reading aloud'
                : status === 'paused'
                  ? 'Resume reading aloud'
                  : 'Listen to this article'
            }
            className="cursor-pointer shrink-0 w-10 h-10 rounded-full bg-[#163B59] text-white flex items-center justify-center hover:bg-[#1E4D73] active:scale-[0.97] transition-all shadow-sm"
          >
            {status === 'playing' ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[10px] font-engraved uppercase tracking-[0.2em] text-[#7A6238] font-semibold">
              {status === 'playing' ? (
                <Volume2 className="w-3.5 h-3.5 text-[#163B59]" />
              ) : (
                <Headphones className="w-3.5 h-3.5" />
              )}
              <span>
                {status === 'playing'
                  ? 'Reading Aloud'
                  : status === 'paused'
                    ? 'Paused'
                    : 'Listen to Full Article'}
              </span>
            </div>
            <p className="text-xs text-[#2E4D66] truncate mt-0.5">
              {status === 'idle' && chunkIndex === 0
                ? `${estimatedDuration} · ${chunks.length} sections · Device voice`
                : `Section ${chunkIndex + 1} of ${chunks.length} · ${estimatedDuration} left`}
            </p>
          </div>
        </div>

        {/* Right: Playback controls */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => skip(-1)}
            disabled={chunkIndex === 0}
            aria-label="Previous section"
            title="Previous section"
            className="cursor-pointer w-8 h-8 rounded-full border border-[#D8C19B] bg-[#FBF9F4] text-[#163B59] flex items-center justify-center hover:border-[#163B59] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => skip(1)}
            disabled={chunkIndex >= chunks.length - 1}
            aria-label="Next section"
            title="Next section"
            className="cursor-pointer w-8 h-8 rounded-full border border-[#D8C19B] bg-[#FBF9F4] text-[#163B59] flex items-center justify-center hover:border-[#163B59] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>

          {status !== 'idle' && (
            <button
              type="button"
              onClick={stop}
              aria-label="Stop reading"
              title="Stop reading"
              className="cursor-pointer w-8 h-8 rounded-full border border-[#D8C19B] bg-[#FBF9F4] text-[#163B59] flex items-center justify-center hover:border-[#8B3A2B] hover:text-[#8B3A2B] transition-colors"
            >
              <Square className="w-3 h-3 fill-current" />
            </button>
          )}

          <button
            type="button"
            onClick={cycleRate}
            aria-label={`Playback speed ${rate}x. Click to change.`}
            title="Change reading speed"
            className="cursor-pointer px-2.5 h-8 rounded-full border border-[#D8C19B] bg-[#FBF9F4] text-[11px] font-semibold tabular-nums text-[#163B59] hover:border-[#163B59] transition-colors"
          >
            {rate}x
          </button>

          {voices.length > 0 && (
            <button
              type="button"
              onClick={() => setShowSettings((prev) => !prev)}
              aria-expanded={showSettings}
              aria-label="Choose voice and speed"
              title="Voice settings"
              className={`cursor-pointer w-8 h-8 rounded-full border flex items-center justify-center transition-colors ${
                showSettings
                  ? 'bg-[#163B59] border-[#163B59] text-white'
                  : 'border-[#D8C19B] bg-[#FBF9F4] text-[#163B59] hover:border-[#163B59]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Progress Bar */}
      {(status !== 'idle' || chunkIndex > 0) && (
        <div className="mt-3 h-1.5 w-full rounded-full bg-[#D8C19B]/55 overflow-hidden">
          <div
            className="h-full rounded-full bg-[#163B59] transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      )}

      {/* Expandable Voice & Speed Selector */}
      {showSettings && (
        <div className="mt-3.5 pt-3 border-t border-[#B69A62]/40 flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex-1 min-w-0">
            <label
              htmlFor={`audio-voice-${articleId}`}
              className="block text-[10px] font-engraved uppercase tracking-[0.18em] text-[#7A6238] font-semibold mb-1"
            >
              Device Voice
            </label>
            <select
              id={`audio-voice-${articleId}`}
              value={selectedVoiceURI}
              onChange={(e) => changeVoice(e.target.value)}
              className="w-full h-9 rounded-lg border border-[#D8C19B] bg-[#FBF9F4] px-3 text-xs text-[#163B59] focus:outline-none focus:border-[#163B59]"
            >
              {voices.map((voice) => (
                <option key={voice.voiceURI} value={voice.voiceURI}>
                  {voice.name} ({voice.lang})
                </option>
              ))}
            </select>
          </div>

          <div className="shrink-0">
            <span className="block text-[10px] font-engraved uppercase tracking-[0.18em] text-[#7A6238] font-semibold mb-1">
              Reading Speed
            </span>
            <div className="flex items-center gap-1.5">
              {AUDIO_RATE_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => changeRate(option)}
                  className={`cursor-pointer px-2.5 h-9 rounded-lg border text-xs font-semibold tabular-nums transition-colors ${
                    rate === option
                      ? 'bg-[#163B59] border-[#163B59] text-white'
                      : 'border-[#D8C19B] bg-[#FBF9F4] text-[#163B59] hover:border-[#163B59]'
                  }`}
                >
                  {option}x
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
