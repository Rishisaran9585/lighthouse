import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Headphones,
  ListMusic,
  Pause,
  Play,
  SlidersHorizontal,
  Square,
  Volume2,
} from 'lucide-react';
import { ArticleRecord } from '../data/lighthouseData';
import {
  AUDIO_RATE_OPTIONS,
  countWords,
  estimateSpeechSeconds,
  extractArticleSpeechChunks,
  formatAudioDuration,
} from '../lib/articleAudio';
import { useArticleSpeech } from '../hooks/useArticleSpeech';

interface ArticleAudioLibraryProps {
  articles: ArticleRecord[];
  onOpenArticle: (slug: string) => void;
  onResetFilters: () => void;
}

export function ArticleAudioLibrary({
  articles,
  onOpenArticle,
  onResetFilters,
}: ArticleAudioLibraryProps) {
  const tracks = useMemo(() => {
    return articles.map((article) => {
      const chunks = extractArticleSpeechChunks(
        article.title,
        article.author,
        article.content,
        article.excerpt
      );
      const words = countWords(chunks);
      return {
        article,
        chunks,
        wordCounts: words,
      };
    });
  }, [articles]);

  const [activeId, setActiveId] = useState<string | null>(null);
  const [autoPlayNext, setAutoPlayNext] = useState(true);
  const [showSettings, setShowSettings] = useState(false);

  const activeIndex = useMemo(() => {
    if (!activeId) return 0;
    const idx = tracks.findIndex((t) => t.article.id === activeId);
    return idx >= 0 ? idx : 0;
  }, [activeId, tracks]);

  const currentTrack = tracks[activeIndex] || null;
  const activeIndexRef = useRef(activeIndex);
  const tracksRef = useRef(tracks);
  const autoPlayNextRef = useRef(autoPlayNext);

  activeIndexRef.current = activeIndex;
  tracksRef.current = tracks;
  autoPlayNextRef.current = autoPlayNext;

  const playChunksRef = useRef<((nextChunks: string[], startIndex?: number) => void) | null>(null);

  const handleTrackComplete = useCallback(() => {
    if (!autoPlayNextRef.current) return;
    const nextIdx = activeIndexRef.current + 1;
    const nextTrack = tracksRef.current[nextIdx];
    if (nextTrack && nextTrack.chunks.length > 0 && playChunksRef.current) {
      setActiveId(nextTrack.article.id);
      playChunksRef.current(nextTrack.chunks, 0);
    }
  }, []);

  const {
    supported,
    status,
    chunkIndex,
    voices,
    rate,
    selectedVoiceURI,
    playChunks,
    togglePlayPause,
    stop,
    skip,
    changeRate,
    cycleRate,
    changeVoice,
  } = useArticleSpeech({
    chunks: currentTrack?.chunks ?? [],
    onComplete: handleTrackComplete,
  });

  playChunksRef.current = playChunks;

  const totalLibrarySeconds = useMemo(() => {
    const totalWords = tracks.reduce((sum, t) => sum + t.wordCounts.total, 0);
    return estimateSpeechSeconds(totalWords, rate);
  }, [tracks, rate]);

  const handleSelectTrack = (index: number) => {
    const track = tracks[index];
    if (!track || track.chunks.length === 0) return;

    if (currentTrack?.article.id === track.article.id && status !== 'idle') {
      togglePlayPause();
      return;
    }

    setActiveId(track.article.id);
    playChunks(track.chunks, 0);
  };

  const handleJumpArticle = (delta: number) => {
    if (tracks.length === 0) return;
    const nextIdx = (activeIndex + delta + tracks.length) % tracks.length;
    const nextTrack = tracks[nextIdx];
    if (!nextTrack) return;
    setActiveId(nextTrack.article.id);
    playChunks(nextTrack.chunks, 0);
  };

  if (tracks.length === 0) {
    return (
      <div className="py-16 px-6 text-center space-y-4">
        <Headphones className="w-10 h-10 text-[#B69A62] mx-auto" />
        <p className="font-serif text-3xl text-[#163B59]">No audio articles found.</p>
        <p className="text-sm text-[#45637A]">
          Try clearing your search or date filter to view all article recordings.
        </p>
        <button
          type="button"
          onClick={onResetFilters}
          className="cursor-pointer px-6 py-2.5 rounded-full bg-[#163B59] text-white text-xs font-semibold"
        >
          Show All Audio Articles
        </button>
      </div>
    );
  }

  if (!supported) {
    return (
      <div className="lk-folio-panel rounded-2xl p-8 text-center space-y-3">
        <Headphones className="w-9 h-9 text-[#7A6238] mx-auto" />
        <h2 className="font-serif text-2xl font-semibold text-[#163B59]">
          Audio Read-Aloud Not Supported Here
        </h2>
        <p className="text-sm text-[#45637A] max-w-xl mx-auto">
          This browser does not provide built-in read-aloud voices. Try opening LighthouseKeyes in
          Chrome, Safari, or Edge to listen to all articles.
        </p>
      </div>
    );
  }

  const activeWordCounts = currentTrack?.wordCounts ?? { counts: [], total: 0 };
  const wordsBeforeCurrent = activeWordCounts.counts
    .slice(0, chunkIndex)
    .reduce((sum, count) => sum + count, 0);
  const progressPercent =
    status === 'idle' && chunkIndex === 0
      ? 0
      : Math.min(
          100,
          Math.round(
            ((wordsBeforeCurrent + (activeWordCounts.counts[chunkIndex] || 0) * 0.5) /
              Math.max(1, activeWordCounts.total)) *
              100
          )
        );
  const remainingWords = Math.max(0, activeWordCounts.total - wordsBeforeCurrent);
  const remainingDuration = formatAudioDuration(estimateSpeechSeconds(remainingWords, rate));

  return (
    <div className="space-y-8">
      {/* Now Playing Editorial Audio Deck */}
      {currentTrack && (
        <section
          className="rounded-3xl bg-[#163B59] text-white border border-[#B69A62]/60 overflow-hidden shadow-[0_20px_50px_rgba(22,59,89,0.18)]"
          aria-label="Now playing article audio"
        >
          <div className="grid grid-cols-1 md:grid-cols-12 items-stretch">
            <div className="md:col-span-4 relative min-h-[190px] bg-[#0F2B42]">
              <img
                src={currentTrack.article.imageUrl}
                alt={currentTrack.article.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover opacity-90"
              />
              <div
                className="pointer-events-none absolute inset-3 rounded-2xl border border-[#D8C19B]/35"
                aria-hidden="true"
              />
            </div>

            <div className="md:col-span-8 p-6 sm:p-8 flex flex-col justify-between gap-5">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-engraved text-[10px] uppercase tracking-[0.22em] text-[#D8C19B] font-semibold inline-flex items-center gap-2">
                    {status === 'playing' ? (
                      <Volume2 className="w-3.5 h-3.5" />
                    ) : (
                      <Headphones className="w-3.5 h-3.5" />
                    )}
                    {status === 'playing'
                      ? 'Now Reading Aloud'
                      : status === 'paused'
                        ? 'Paused'
                        : 'Ready to Listen'}
                  </span>
                  <span className="text-[11px] text-[#DCE7F0]/90 tabular-nums">
                    {tracks.length} {tracks.length === 1 ? 'article' : 'articles'} ·{' '}
                    {formatAudioDuration(totalLibrarySeconds)} total
                  </span>
                </div>

                <h2 className="font-serif font-semibold text-2xl sm:text-3xl leading-tight text-white">
                  {currentTrack.article.title}
                </h2>
                <p className="text-xs text-[#DCE7F0]/85">
                  {currentTrack.article.category}
                  {currentTrack.article.author.trim() ? ` · ${currentTrack.article.author}` : ''} ·{' '}
                  {currentTrack.article.publishedDate} · {remainingDuration}{' '}
                  {status === 'idle' && chunkIndex === 0 ? 'audio' : 'left'}
                </p>
              </div>

              {/* Progress */}
              <div className="space-y-1.5">
                <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#D8C19B] transition-all duration-300"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#DCE7F0]/80 tabular-nums">
                  <span>
                    Section {chunkIndex + 1} of {Math.max(1, currentTrack.chunks.length)}
                  </span>
                  <span>
                    Track {activeIndex + 1} of {tracks.length}
                  </span>
                </div>
              </div>

              {/* Controls Row */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleJumpArticle(-1)}
                    aria-label="Previous article"
                    title="Previous article"
                    className="cursor-pointer w-9 h-9 rounded-full border border-white/25 bg-white/10 text-white flex items-center justify-center hover:bg-white/20 transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSelectTrack(activeIndex)}
                    aria-label={status === 'playing' ? 'Pause audio' : 'Play full article audio'}
                    className="cursor-pointer inline-flex items-center gap-2 px-5 h-10 rounded-full bg-[#D8C19B] text-[#163B59] text-xs font-bold hover:bg-[#E5D2B2] active:scale-[0.98] transition-all shadow-md"
                  >
                    {status === 'playing' ? (
                      <>
                        <Pause className="w-3.5 h-3.5 fill-current" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>{status === 'paused' ? 'Resume' : 'Play Full Article'}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleJumpArticle(1)}
                    aria-label="Next article"
                    title="Next article"
                    className="cursor-pointer w-9 h-9 rounded-full border border-white/25 bg-white/10 text-white flex items-center justify-center hover:bg-white/20 transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>

                  {status !== 'idle' && (
                    <>
                      <button
                        type="button"
                        onClick={() => skip(-1)}
                        disabled={chunkIndex === 0}
                        title="Previous section"
                        className="cursor-pointer px-2.5 h-9 rounded-full border border-white/20 bg-white/5 text-[11px] text-[#DCE7F0] hover:bg-white/15 disabled:opacity-40 transition-colors"
                      >
                        - Sec
                      </button>
                      <button
                        type="button"
                        onClick={() => skip(1)}
                        disabled={chunkIndex >= currentTrack.chunks.length - 1}
                        title="Next section"
                        className="cursor-pointer px-2.5 h-9 rounded-full border border-white/20 bg-white/5 text-[11px] text-[#DCE7F0] hover:bg-white/15 disabled:opacity-40 transition-colors"
                      >
                        + Sec
                      </button>
                      <button
                        type="button"
                        onClick={stop}
                        aria-label="Stop audio"
                        title="Stop audio"
                        className="cursor-pointer w-9 h-9 rounded-full border border-white/25 bg-white/10 text-white flex items-center justify-center hover:bg-[#8B3A2B] hover:border-[#8B3A2B] transition-colors"
                      >
                        <Square className="w-3 h-3 fill-current" />
                      </button>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={cycleRate}
                    title="Change reading speed"
                    className="cursor-pointer px-3 h-9 rounded-full border border-white/25 bg-white/10 text-xs font-semibold tabular-nums text-white hover:bg-white/20 transition-colors"
                  >
                    {rate}x
                  </button>

                  <button
                    type="button"
                    onClick={() => setAutoPlayNext((prev) => !prev)}
                    aria-pressed={autoPlayNext}
                    className={`cursor-pointer px-3 h-9 rounded-full border text-[11px] font-semibold transition-colors ${
                      autoPlayNext
                        ? 'bg-white/20 border-[#D8C19B]/70 text-[#F6E8CC]'
                        : 'bg-white/5 border-white/20 text-[#DCE7F0]/75 hover:bg-white/10'
                    }`}
                  >
                    Auto-next: {autoPlayNext ? 'On' : 'Off'}
                  </button>

                  {voices.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowSettings((prev) => !prev)}
                      aria-expanded={showSettings}
                      aria-label="Voice and speed settings"
                      className={`cursor-pointer w-9 h-9 rounded-full border flex items-center justify-center transition-colors ${
                        showSettings
                          ? 'bg-[#D8C19B] border-[#D8C19B] text-[#163B59]'
                          : 'border-white/25 bg-white/10 text-white hover:bg-white/20'
                      }`}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onOpenArticle(currentTrack.article.slug)}
                    className="cursor-pointer inline-flex items-center gap-1 px-3 h-9 rounded-full border border-white/25 bg-white/5 text-xs font-semibold text-[#D8C19B] hover:bg-white/15 transition-colors"
                  >
                    <span>Read</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {showSettings && (
                <div className="pt-4 border-t border-white/15 flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <label
                      htmlFor="library-audio-voice"
                      className="block text-[10px] font-engraved uppercase tracking-[0.18em] text-[#D8C19B] font-semibold mb-1"
                    >
                      Device Voice
                    </label>
                    <select
                      id="library-audio-voice"
                      value={selectedVoiceURI}
                      onChange={(e) => changeVoice(e.target.value)}
                      className="w-full h-9 rounded-lg border border-white/25 bg-[#0F2B42] px-3 text-xs text-white focus:outline-none focus:border-[#D8C19B]"
                    >
                      {voices.map((voice) => (
                        <option key={voice.voiceURI} value={voice.voiceURI}>
                          {voice.name} ({voice.lang})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="shrink-0">
                    <span className="block text-[10px] font-engraved uppercase tracking-[0.18em] text-[#D8C19B] font-semibold mb-1">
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
                              ? 'bg-[#D8C19B] border-[#D8C19B] text-[#163B59]'
                              : 'border-white/25 bg-[#0F2B42] text-white hover:border-[#D8C19B]'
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
          </div>
        </section>
      )}

      {/* Full Audio Tracklist */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <h3 className="font-serif font-semibold text-2xl text-[#163B59] inline-flex items-center gap-2.5">
            <ListMusic className="w-5 h-5 text-[#7A6238]" />
            <span>All Article Audio</span>
          </h3>
          <span className="text-xs text-[#5E778B] tabular-nums">
            Complete narration via your device voice
          </span>
        </div>

        <div className="space-y-3">
          {tracks.map((track, idx) => {
            const isActive = currentTrack?.article.id === track.article.id;
            const isPlaying = isActive && status === 'playing';
            const duration = formatAudioDuration(estimateSpeechSeconds(track.wordCounts.total, rate));

            return (
              <div
                key={track.article.id}
                className={`rounded-2xl border p-4 sm:p-5 transition-all flex flex-col sm:flex-row sm:items-center gap-4 ${
                  isActive
                    ? 'bg-[#E9E0CE]/80 border-[#163B59]/45 shadow-[0_10px_28px_rgba(22,59,89,0.09)]'
                    : 'lk-vintage-card hover:border-[#B69A62]'
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => handleSelectTrack(idx)}
                    aria-label={
                      isPlaying
                        ? `Pause ${track.article.title}`
                        : `Play ${track.article.title}`
                    }
                    className={`cursor-pointer shrink-0 w-11 h-11 rounded-full flex items-center justify-center transition-all ${
                      isActive
                        ? 'bg-[#163B59] text-white shadow-sm'
                        : 'bg-[#FBF9F4] border border-[#D8C19B] text-[#163B59] hover:bg-[#163B59] hover:text-white hover:border-[#163B59]'
                    }`}
                  >
                    {isPlaying ? (
                      <Pause className="w-4 h-4 fill-current" />
                    ) : (
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    )}
                  </button>

                  <div className="hidden sm:block shrink-0 w-20 h-14 rounded-xl overflow-hidden border border-[#D8C19B]/70 bg-[#E9E0CE]">
                    <img
                      src={track.article.imageUrl}
                      alt={track.article.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#7A6238] font-medium">
                      <span className="tabular-nums text-[#5E778B]">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span>·</span>
                      <span>{track.article.category}</span>
                      <span>·</span>
                      <span className="tabular-nums">{track.article.publishedDate}</span>
                      <span>·</span>
                      <span className="tabular-nums font-semibold text-[#163B59]">{duration}</span>
                    </div>
                    <h4 className="font-serif font-semibold text-xl text-[#163B59] leading-snug truncate">
                      {track.article.title}
                    </h4>
                    <p className="text-xs text-[#45637A] line-clamp-1">{track.article.excerpt}</p>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 shrink-0 pl-14 sm:pl-0">
                  <button
                    type="button"
                    onClick={() => handleSelectTrack(idx)}
                    className={`cursor-pointer px-4 py-2 rounded-full text-xs font-semibold transition-colors ${
                      isPlaying
                        ? 'bg-[#163B59] text-white'
                        : 'bg-[#FBF9F4] border border-[#D8C19B] text-[#163B59] hover:border-[#163B59]'
                    }`}
                  >
                    {isPlaying ? 'Pause' : isActive && status === 'paused' ? 'Resume' : 'Listen'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenArticle(track.article.slug)}
                    className="cursor-pointer px-3.5 py-2 rounded-full text-xs font-semibold text-[#163B59] hover:text-[#4B84A6] underline underline-offset-4 whitespace-nowrap"
                  >
                    Read Article
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
