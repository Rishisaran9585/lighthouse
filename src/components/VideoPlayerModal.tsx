import React, { useEffect, useState } from 'react';
import { ExternalLink, PlayCircle, X } from 'lucide-react';
import { VideoRecord } from '../data/lighthouseData';
import { usePlatform } from '../context/PlatformContext';
import { resolveVideoPlayback } from '../lib/videoUtils';
import { ItemCommentsSection } from './EngagementBar';

interface VideoPlayerModalProps {
  video: VideoRecord;
  onClose: () => void;
}

export function VideoPlayerModal({ video, onClose }: VideoPlayerModalProps) {
  const { recordEngagementView } = usePlatform();
  const resolved = resolveVideoPlayback(video.videoUrl);
  const [videoLoadError, setVideoLoadError] = useState(false);

  const displayTitle = video.title.trim() || 'Video';
  const displayDescription = video.description.trim();
  const isIframeEmbed = resolved.type !== 'video' && resolved.type !== 'unsupported';

  useEffect(() => {
    setVideoLoadError(false);
  }, [video.id, video.videoUrl]);

  useEffect(() => {
    void recordEngagementView('video', video.id);
  }, [video.id, recordEngagementView]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={displayTitle}
      onClick={onClose}
    >
      <div
        className="bg-[#163B59] text-white rounded-2xl max-w-4xl w-full max-h-[92vh] overflow-y-auto border border-[#B69A62]/65 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 bg-[#163B59] px-6 py-4 flex items-center justify-between gap-4 border-b border-white/15">
          <div className="min-w-0">
            <p className="font-engraved text-[11px] uppercase tracking-[0.16em] text-[#D8C19B]">
              {video.category} {video.duration ? `· ${video.duration}` : ''}
            </p>
            <h3 className="font-serif text-xl sm:text-2xl font-medium truncate">{displayTitle}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-[#DCE7F0] hover:text-white hover:bg-white/10 transition-colors shrink-0"
            aria-label="Close video"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="bg-black flex items-center justify-center">
          {isIframeEmbed ? (
            <div
              className={
                resolved.isVertical
                  ? 'w-full max-w-[420px] aspect-[9/16] max-h-[68vh] mx-auto bg-black'
                  : 'w-full aspect-video bg-black'
              }
            >
              <iframe
                key={resolved.playUrl}
                src={resolved.playUrl}
                title={displayTitle}
                className="w-full h-full border-0 bg-black"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
              />
            </div>
          ) : resolved.type === 'video' && !videoLoadError ? (
            <div className="w-full aspect-video bg-black flex items-center justify-center">
              <video
                key={resolved.playUrl}
                controls
                autoPlay
                playsInline
                poster={video.thumbnailUrl || undefined}
                onError={() => setVideoLoadError(true)}
                className="w-full h-full bg-black"
                src={resolved.playUrl}
              />
            </div>
          ) : (
            <div className="w-full aspect-video bg-[#0E2436] flex flex-col items-center justify-center text-center px-6 py-10 space-y-4">
              {video.thumbnailUrl ? (
                <img
                  src={video.thumbnailUrl}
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
                    : 'This video link cannot be embedded directly.'}
                </p>
                <p className="text-xs text-[#DCE7F0]/80">
                  {resolved.externalUrl
                    ? `Open it directly on ${resolved.providerLabel || 'the source site'} to watch.`
                    : 'Please check that the video link is a valid public URL.'}
                </p>
              </div>
              {resolved.externalUrl && (
                <a
                  href={resolved.externalUrl}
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

        {(displayDescription || resolved.externalUrl) && (
          <div className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm text-[#DCE7F0] bg-[#12314A]">
            {displayDescription ? (
              <p className="leading-relaxed">{displayDescription}</p>
            ) : (
              <span className="text-xs text-[#DCE7F0]/70">Watch the shared video above.</span>
            )}
            {resolved.externalUrl && (
              <a
                href={resolved.externalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D8C19B] hover:text-white underline underline-offset-4 shrink-0"
              >
                <span>Open on {resolved.providerLabel || 'source'}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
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
