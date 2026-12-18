export interface YouTubeMatch {
  id: string;
  start?: number;
}

function parseStartSeconds(raw: string | null): number | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (/^\d+$/.test(trimmed)) {
    const val = Number(trimmed);
    return val > 0 ? val : undefined;
  }
  const match = trimmed.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/i);
  if (!match) return undefined;
  const hours = Number(match[1] || 0);
  const mins = Number(match[2] || 0);
  const secs = Number(match[3] || 0);
  const total = hours * 3600 + mins * 60 + secs;
  return total > 0 ? total : undefined;
}

function safeParseUrl(rawUrl: string): URL | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    return new URL(trimmed);
  } catch {
    if (/^(www\.)?(youtube\.com|youtu\.be|m\.youtube\.com|vimeo\.com|player\.vimeo\.com)/i.test(trimmed)) {
      try {
        return new URL(`https://${trimmed}`);
      } catch {
        return null;
      }
    }
    return null;
  }
}

export function extractYouTubeInfo(rawUrl: string): YouTubeMatch | null {
  const parsed = safeParseUrl(rawUrl);
  if (!parsed) return null;

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const segments = parsed.pathname.split('/').filter(Boolean);
  let videoId: string | null = null;

  if (host === 'youtu.be') {
    videoId = segments[0] || null;
  } else if (
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtube-nocookie.com'
  ) {
    if (segments[0] === 'watch' || parsed.pathname === '/watch') {
      videoId = parsed.searchParams.get('v');
    } else if (
      segments[0] === 'embed' ||
      segments[0] === 'shorts' ||
      segments[0] === 'live' ||
      segments[0] === 'v'
    ) {
      videoId = segments[1] || null;
    } else if (parsed.searchParams.get('v')) {
      videoId = parsed.searchParams.get('v');
    }
  }

  if (!videoId || !/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
    return null;
  }

  const start =
    parseStartSeconds(parsed.searchParams.get('start')) ??
    parseStartSeconds(parsed.searchParams.get('t'));

  return { id: videoId, start };
}

export function extractVimeoId(rawUrl: string): string | null {
  const parsed = safeParseUrl(rawUrl);
  if (!parsed) return null;

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const segments = parsed.pathname.split('/').filter(Boolean);

  if (host === 'player.vimeo.com' && segments[0] === 'video' && /^\d+$/.test(segments[1] || '')) {
    return segments[1];
  }
  if (host === 'vimeo.com') {
    const numericSegment = [...segments].reverse().find((seg) => /^\d{5,15}$/.test(seg));
    return numericSegment || null;
  }

  return null;
}

export function getInstantThumbnailFromVideoUrl(rawUrl: string): string | null {
  const yt = extractYouTubeInfo(rawUrl);
  if (yt) {
    return `https://i.ytimg.com/vi/${yt.id}/hqdefault.jpg`;
  }
  return null;
}

export interface ResolvedVideoPlayback {
  type: 'youtube' | 'vimeo' | 'video';
  playUrl: string;
  embedPreviewUrl?: string;
  externalUrl?: string;
}

export function resolveVideoPlayback(rawUrl: string): ResolvedVideoPlayback {
  const trimmed = rawUrl.trim();
  const yt = extractYouTubeInfo(trimmed);
  if (yt) {
    const startParam = yt.start ? `&start=${yt.start}` : '';
    return {
      type: 'youtube',
      playUrl: `https://www.youtube.com/embed/${yt.id}?autoplay=1&rel=0&playsinline=1${startParam}`,
      embedPreviewUrl: `https://www.youtube.com/embed/${yt.id}?rel=0&playsinline=1${startParam}`,
      externalUrl: `https://www.youtube.com/watch?v=${yt.id}`,
    };
  }

  const vimeoId = extractVimeoId(trimmed);
  if (vimeoId) {
    return {
      type: 'vimeo',
      playUrl: `https://player.vimeo.com/video/${vimeoId}?autoplay=1`,
      embedPreviewUrl: `https://player.vimeo.com/video/${vimeoId}`,
      externalUrl: `https://vimeo.com/${vimeoId}`,
    };
  }

  return {
    type: 'video',
    playUrl: trimmed,
  };
}

export function isDirectVideoFileUrl(url: string): boolean {
  return /\.(mp4|webm|mov|ogv|m4v)(\?.*)?$/i.test(url) || url.startsWith('data:video/') || url.startsWith('blob:');
}
