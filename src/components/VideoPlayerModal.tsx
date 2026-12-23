import React, { useEffect, useState } from 'react';
import { ExternalLink, Loader2, PlayCircle, X } from 'lucide-react';
import { VideoRecord } from '../data/lighthouseData';
import { usePlatform } from '../context/PlatformContext';
import {
  FetchedVideoMeta,
  fetchResolvedVideoMeta,
  isDefaultPlaceholderThumb,
  resolveVideoPlayback,
} from '../lib/videoUtils';
import { ItemCommentsSection } from './EngagementBar';

interface VideoPlayerModalProps {
  video: VideoRecord;
  onClose: () => void;
}

export function VideoPlayerModal({ video, onClose }: VideoPlayerModalProps) {
  const { recordEngagementView } = usePlatform();
  const baseResolved = resolveVideoPlayback(video.videoUrl);
  const [serverMeta, setServerMeta] = useState<FetchedVideoMeta | null>(null);
  const [resolving, setResolving] = useState(false);
  const [videoLoadError, setVideoLoadError] = useState(false);

  const displayTitle = video.title.trim() || serverMeta?.title?.trim() || 'Video';
  const displayDescription = video.description.trim();
  const safePoster =
    !isDefaultPlaceholderThumb(video.thumbnailUrl)
      ? video.thumbnailUrl
      : serverMeta?.thumbnailUrl && !isDefaultPlaceholderThumb(serverMeta.thumbnailUrl)
        ? serverMeta.thumbnailUrl
        : undefined;

  useEffect(() => {
    setVideoLoadError(false);
    setServerMeta(null);

    const shouldFetch =
      baseResolved.needsResolve ||
      baseResolved.type === 'unsupported' ||
      baseResolved.type === 'facebook' ||
      baseResolved.type === 'instagram';

    if (!shouldFetch) {
      setResolving(false);
      return;
    }

    let cancelled = false;
    setResolving(true);
    void fetchResolvedVideoMeta(video.videoUrl)
      .then((meta) => {
        if (!cancelled && meta) {
          setServerMeta(meta);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setResolving(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [video.id, video.videoUrl, baseResolved.needsResolve, baseResolved.type]);

  useEffect(() => {
    void recordEngagementView('video', video.id);
  }, [video.id, recordEngagementView]);

  // Combine immediate client resolution with server-resolved canonical URL / direct stream
  const effectiveStreamUrl =
    serverMeta?.streamUrl || (baseResolved.type === 'video' ? baseResolved.playUrl : '');

  const effectiveEmbedUrl =
    serverMeta?.embedUrl ||
    (baseResolved.type !== 'video' && baseResolved.type !== 'unsupported'
      ? baseResolved.playUrl
      : '');

  const effectiveExternalUrl = serverMeta?.canonicalUrl || baseResolved.externalUrl;
  const effectiveProvider = (serverMeta?.provider || baseResolved.type || '').toLowerCase();
  const effectiveProviderLabel = baseResolved.providerLabel || serverMeta?.provider || 'source';
  const effectiveIsVertical = Boolean(serverMeta?.isVertical ?? baseResolved.isVertical);

  const isInstagram =
    effectiveProvider === 'instagram' ||
    (effectiveEmbedUrl && effectiveEmbedUrl.includes('instagram.com/'));

  const isTikTok =
    effectiveProvider === 'tiktok' ||
    (effectiveEmbedUrl && effectiveEmbedUrl.includes('tiktok.com/'));

  const isTwitter =
    effectiveProvider === 'twitter' ||
    (effectiveEmbedUrl && effectiveEmbedUrl.includes('platform.twitter.com'));

  const showDirectVideo = Boolean(effectiveStreamUrl) && !videoLoadError;
  const showIframe = !showDirectVideo && Boolean(effectiveEmbedUrl);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={displayTitle}
      onClick={onClose}
    >
      <div
        className="bg-[#163B59] text-white rounded-2xl max-w-4xl w-full max-h-[94vh] overflow-y-auto border border-[#B69A62]/65 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 bg-[#163B59] px-5 sm:px-6 py-3.5 flex items-center justify-between gap-4 border-b border-white/15">
          <div className="min-w-0">
            <p className="font-engraved text-[11px] uppercase tracking-[0.16em] text-[#D8C19B]">
              {video.category} {video.duration ? `· ${video.duration}` : ''}
            </p>
            <h3 className="font-serif text-xl sm:text-2xl font-medium truncate">{displayTitle}</h3>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {effectiveExternalUrl && (
              <a
                href={effectiveExternalUrl}
                target="_blank"
                rel="noopener noreferrer"
                title={`Open on ${effectiveProviderLabel}`}
                aria-label={`Open on ${effectiveProviderLabel}`}
                className="p-2 rounded-full text-[#DCE7F0]/80 hover:text-white hover:bg-white/10 transition-colors"
              >
                <ExternalLink className="w-4 h-4" />
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-full text-[#DCE7F0] hover:text-white hover:bg-white/10 transition-colors"
              aria-label="Close video"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="bg-black flex items-center justify-center overflow-hidden">
          {showDirectVideo ? (
            <div
              className={
                effectiveIsVertical
                  ? 'w-full max-w-[400px] aspect-[9/16] max-h-[72vh] mx-auto bg-black flex items-center justify-center'
                  : 'w-full aspect-video bg-black flex items-center justify-center'
              }
            >
              <video
                key={effectiveStreamUrl}
                controls
                autoPlay
                playsInline
                poster={safePoster}
                onError={() => setVideoLoadError(true)}
                className="w-full h-full bg-black object-contain"
                src={effectiveStreamUrl}
              />
            </div>
          ) : resolving && !showIframe ? (
            <div className="w-full aspect-video bg-[#0B1E2E] flex flex-col items-center justify-center gap-3 text-[#D8C19B]">
              <Loader2 className="w-8 h-8 animate-spin" />
              <p className="text-xs uppercase tracking-[0.16em] text-[#DCE7F0]/80">
                Loading video...
              </p>
            </div>
          ) : showIframe && isInstagram ? (
            /* Crop Instagram's top profile header (~58px) and bottom "View more / like / share" bar (~128px) so only the video displays */
            <div className="w-full flex items-center justify-center bg-black py-1">
              <div className="relative w-full max-w-[340px] h-[500px] sm:h-[540px] overflow-hidden bg-black rounded-lg">
                <iframe
                  key={effectiveEmbedUrl}
                  src={effectiveEmbedUrl}
                  title={displayTitle}
                  scrolling="no"
                  allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share; fullscreen"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                  className="absolute left-0 -top-[58px] w-full h-[calc(100%+200px)] border-0 bg-black"
                />
              </div>
            </div>
          ) : showIframe && isTikTok ? (
            <div className="w-full flex items-center justify-center bg-black">
              <div className="w-full max-w-[360px] aspect-[9/16] max-h-[72vh] bg-black overflow-hidden">
                <iframe
                  key={effectiveEmbedUrl}
                  src={
                    effectiveEmbedUrl.includes('autoplay=')
                      ? effectiveEmbedUrl
                      : `${effectiveEmbedUrl}${effectiveEmbedUrl.includes('?') ? '&' : '?'}autoplay=1`
                  }
                  title={displayTitle}
                  className="w-full h-full border-0 bg-black"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                />
              </div>
            </div>
          ) : showIframe && isTwitter ? (
            <div className="w-full max-w-[550px] min-h-[420px] max-h-[72vh] mx-auto bg-black overflow-y-auto">
              <iframe
                key={effectiveEmbedUrl}
                src={effectiveEmbedUrl}
                title={displayTitle}
                className="w-full h-[540px] border-0 bg-black"
                allow="autoplay; fullscreen; picture-in-picture"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
              />
            </div>
          ) : showIframe ? (
            <div
              className={
                effectiveIsVertical
                  ? 'w-full max-w-[400px] aspect-[9/16] max-h-[72vh] mx-auto bg-black overflow-hidden'
                  : 'w-full aspect-video bg-black overflow-hidden'
              }
            >
              <iframe
                key={effectiveEmbedUrl}
                src={effectiveEmbedUrl}
                title={displayTitle}
                className="w-full h-full border-0 bg-black"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
              />
            </div>
          ) : (
            <div className="w-full aspect-video bg-[#0B1E2E] flex flex-col items-center justify-center text-center px-6 py-10 space-y-4">
              {safePoster ? (
                <img
                  src={safePoster}
                  alt={displayTitle}
                  referrerPolicy="no-referrer"
                  className="w-40 max-h-24 object-cover rounded-lg border border-white/15 opacity-85"
                />
              ) : (
                <PlayCircle className="w-12 h-12 text-[#D8C19B]" />
              )}
              <div className="space-y-1 max-w-md">
                <p className="font-serif text-lg text-white">
                  {videoLoadError
                    ? 'This video stream could not be played directly in the browser.'
                    : 'This link cannot be embedded directly inside the player.'}
                </p>
                <p className="text-xs text-[#DCE7F0]/80">
                  {effectiveExternalUrl
                    ? `Open it directly on ${effectiveProviderLabel} to watch.`
                    : 'Please check that the video link is a valid public URL.'}
                </p>
              </div>
              {effectiveExternalUrl && (
                <a
                  href={effectiveExternalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#D8C19B] text-[#163B59] text-xs font-semibold uppercase tracking-[0.14em] hover:bg-white transition-colors"
                >
                  <span>Open Video Link</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          )}
        </div>

        {displayDescription && (
          <div className="px-6 py-4 text-xs sm:text-sm text-[#DCE7F0] bg-[#12314A] leading-relaxed">
            {displayDescription}
          </div>
        )}

        <div className="p-6 border-t border-white/15 bg-[#102B42]">
          <ItemCommentsSection
            targetType="video"
            itemId={video.id}
            itemTitle={displayTitle}
            tone="dark"
            compact
            heading="Video Comments"
            placeholder="Share your thoughts on this video..."
          />
        </div>
      </div>
    </div>
  );
}
