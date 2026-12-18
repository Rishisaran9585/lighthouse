import React, { useEffect } from 'react';
import { ExternalLink, X } from 'lucide-react';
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

  useEffect(() => {
    void recordEngagementView('video', video.id);
  }, [video.id, recordEngagementView]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={video.title}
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
            <h3 className="font-serif text-xl sm:text-2xl font-medium truncate">{video.title}</h3>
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

        <div className="aspect-video bg-black flex items-center justify-center">
          {resolved.type === 'youtube' || resolved.type === 'vimeo' ? (
            <iframe
              key={resolved.playUrl}
              src={resolved.playUrl}
              title={video.title}
              className="w-full h-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
            />
          ) : (
            <video
              key={resolved.playUrl}
              controls
              autoPlay
              playsInline
              poster={video.thumbnailUrl || undefined}
              className="w-full h-full bg-black"
              src={resolved.playUrl}
            />
          )}
        </div>

        <div className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm text-[#DCE7F0] bg-[#12314A]">
          <p className="leading-relaxed">{video.description}</p>
          {resolved.externalUrl && (
            <a
              href={resolved.externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D8C19B] hover:text-white underline underline-offset-4 shrink-0"
            >
              <span>Watch on {resolved.type === 'youtube' ? 'YouTube' : 'Vimeo'}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>

        <div className="p-6 border-t border-white/15 bg-[#102B42]">
          <ItemCommentsSection
            targetType="video"
            itemId={video.id}
            itemTitle={video.title}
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
