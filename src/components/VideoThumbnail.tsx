import React, { useEffect, useState } from 'react';
import { Video as VideoIcon } from 'lucide-react';
import {
  FetchedVideoMeta,
  fetchResolvedVideoMeta,
  getInstantThumbnailFromVideoUrl,
  isDefaultPlaceholderThumb,
  isValidHttpVideoUrl,
  resolveVideoPlayback,
} from '../lib/videoUtils';

interface VideoThumbnailProps {
  videoUrl: string;
  thumbnailUrl?: string;
  title?: string;
  className?: string;
  /** When true on public cards, falls back to a cropped video-only embed preview when an image thumbnail is blocked (e.g. Instagram). */
  showLivePreview?: boolean;
  /** Compact mode for small admin list thumbnails. */
  compact?: boolean;
}

export function VideoThumbnail({
  videoUrl,
  thumbnailUrl,
  title = 'Video',
  className = 'w-full h-full object-cover',
  showLivePreview = false,
  compact = false,
}: VideoThumbnailProps) {
  const initialThumb = (() => {
    if (thumbnailUrl && !isDefaultPlaceholderThumb(thumbnailUrl)) return thumbnailUrl.trim();
    return getInstantThumbnailFromVideoUrl(videoUrl) || '';
  })();

  const [resolvedMeta, setResolvedMeta] = useState<FetchedVideoMeta | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);

  const effectiveThumb =
    (!imgFailed && initialThumb) ||
    (!imgFailed && resolvedMeta?.thumbnailUrl && !isDefaultPlaceholderThumb(resolvedMeta.thumbnailUrl)
      ? resolvedMeta.thumbnailUrl
      : '');

  useEffect(() => {
    setImgFailed(false);
    setVideoFailed(false);
    setResolvedMeta(null);
  }, [videoUrl, thumbnailUrl]);

  useEffect(() => {
    if (!videoUrl || !isValidHttpVideoUrl(videoUrl)) return;
    if (effectiveThumb) return;

    let cancelled = false;
    void fetchResolvedVideoMeta(videoUrl).then((meta) => {
      if (!cancelled && meta) {
        setResolvedMeta(meta);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [videoUrl, effectiveThumb]);

  if (effectiveThumb) {
    return (
      <img
        src={effectiveThumb}
        alt={title.trim() || 'Video'}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={className}
      />
    );
  }

  const resolved = resolveVideoPlayback(videoUrl);
  const directStreamUrl =
    resolvedMeta?.streamUrl || (resolved.type === 'video' ? resolved.playUrl : '');

  if (directStreamUrl && !videoFailed) {
    return (
      <video
        src={directStreamUrl}
        preload="metadata"
        muted
        playsInline
        onError={() => setVideoFailed(true)}
        className={`${className} pointer-events-none bg-black`}
      />
    );
  }

  const embedUrl = resolvedMeta?.embedUrl || (resolved.type !== 'video' && resolved.type !== 'unsupported' ? resolved.embedPreviewUrl || resolved.playUrl : '');
  const isInstagramEmbed =
    resolved.type === 'instagram' ||
    resolvedMeta?.provider === 'instagram' ||
    (embedUrl && embedUrl.includes('instagram.com/'));

  if (showLivePreview && isInstagramEmbed && embedUrl) {
    return (
      <div className="relative w-full h-full overflow-hidden bg-black pointer-events-none">
        <iframe
          src={embedUrl}
          title={title.trim() || 'Video preview'}
          tabIndex={-1}
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
          className="absolute left-1/2 -translate-x-1/2 -top-[58px] w-[108%] min-w-[320px] h-[calc(100%+210px)] border-0 bg-black pointer-events-none"
        />
      </div>
    );
  }

  return (
    <div className="w-full h-full bg-gradient-to-br from-[#0B1E2E] via-[#10293E] to-[#163B59] flex flex-col items-center justify-center gap-1.5 text-[#D8C19B]/85">
      <VideoIcon className={compact ? 'w-4 h-4' : 'w-8 h-8 opacity-75'} />
      {!compact && resolved.providerLabel && (
        <span className="text-[10px] uppercase tracking-[0.18em] text-[#D8C19B]/65">
          {resolved.providerLabel}
        </span>
      )}
    </div>
  );
}
