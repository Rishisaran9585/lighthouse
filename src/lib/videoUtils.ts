export interface YouTubeMatch {
  id: string;
  start?: number;
}

export interface InstagramMatch {
  kind: 'reel' | 'p' | 'tv';
  code: string;
}

export interface VimeoMatch {
  id: string;
  hash?: string;
}

export type VideoProviderType =
  | 'youtube'
  | 'vimeo'
  | 'gdrive'
  | 'facebook'
  | 'instagram'
  | 'tiktok'
  | 'twitter'
  | 'loom'
  | 'wistia'
  | 'dailymotion'
  | 'streamable'
  | 'video'
  | 'unsupported';

export interface ResolvedVideoPlayback {
  type: VideoProviderType;
  playUrl: string;
  embedPreviewUrl?: string;
  externalUrl?: string;
  providerLabel?: string;
  isVertical?: boolean;
  needsResolve?: boolean;
}

export interface FetchedVideoMeta {
  provider?: string;
  videoId?: string;
  canonicalUrl?: string;
  embedUrl?: string;
  streamUrl?: string;
  title?: string;
  description?: string;
  thumbnailUrl?: string;
  isVertical?: boolean;
}

const KNOWN_BARE_HOST_RE =
  /^(www\.|m\.|web\.|vm\.|vt\.)?(youtube\.com|youtu\.be|youtube-nocookie\.com|music\.youtube\.com|vimeo\.com|player\.vimeo\.com|drive\.google\.com|instagram\.com|instagr\.am|facebook\.com|fb\.watch|tiktok\.com|twitter\.com|x\.com|loom\.com|wistia\.com|dailymotion\.com|dai\.ly|dropbox\.com|streamable\.com)/i;

export function isDefaultPlaceholderThumb(url: string | undefined | null): boolean {
  if (!url) return true;
  const trimmed = url.trim();
  if (!trimmed) return true;
  return trimmed.includes('lighthouse_desert_sea_1797574248389');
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

export function safeParseVideoUrl(rawUrl: string): URL | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('data:video/') || trimmed.startsWith('blob:')) {
    try {
      return new URL(trimmed);
    } catch {
      return null;
    }
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed;
  } catch {
    if (KNOWN_BARE_HOST_RE.test(trimmed)) {
      try {
        return new URL(`https://${trimmed}`);
      } catch {
        return null;
      }
    }
    return null;
  }
}

export function isValidHttpVideoUrl(rawUrl: string): boolean {
  const parsed = safeParseVideoUrl(rawUrl);
  if (!parsed) return false;
  return parsed.protocol === 'https:' || parsed.protocol === 'http:';
}

export function normalizeExternalVideoUrl(rawUrl: string): string | undefined {
  const parsed = safeParseVideoUrl(rawUrl);
  if (!parsed) return undefined;
  if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
    return parsed.toString();
  }
  return undefined;
}

export function extractYouTubeInfo(rawUrl: string): YouTubeMatch | null {
  const parsed = safeParseVideoUrl(rawUrl);
  if (!parsed || (parsed.protocol !== 'https:' && parsed.protocol !== 'http:')) return null;

  const host = parsed.hostname.toLowerCase().replace(/^(www|m)\./, '');
  const segments = parsed.pathname.split('/').filter(Boolean);
  let videoId: string | null = null;

  if (host === 'youtu.be') {
    videoId = segments[0] || null;
  } else if (
    host === 'youtube.com' ||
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

export function extractVimeoInfo(rawUrl: string): VimeoMatch | null {
  const parsed = safeParseVideoUrl(rawUrl);
  if (!parsed || (parsed.protocol !== 'https:' && parsed.protocol !== 'http:')) return null;

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const segments = parsed.pathname.split('/').filter(Boolean);

  if (host === 'player.vimeo.com' && segments[0] === 'video' && /^\d+$/.test(segments[1] || '')) {
    return { id: segments[1], hash: parsed.searchParams.get('h') || undefined };
  }
  if (host === 'vimeo.com') {
    const idIdx = segments.findIndex((seg) => /^\d{5,15}$/.test(seg));
    if (idIdx >= 0) {
      const hash =
        parsed.searchParams.get('h') ||
        (segments[idIdx + 1] && /^[a-f0-9]{6,20}$/i.test(segments[idIdx + 1])
          ? segments[idIdx + 1]
          : undefined);
      return { id: segments[idIdx], hash };
    }
  }

  return null;
}

export function extractVimeoId(rawUrl: string): string | null {
  return extractVimeoInfo(rawUrl)?.id || null;
}

export function extractGoogleDriveId(rawUrl: string): string | null {
  const parsed = safeParseVideoUrl(rawUrl);
  if (!parsed || (parsed.protocol !== 'https:' && parsed.protocol !== 'http:')) return null;

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (host !== 'drive.google.com' && host !== 'docs.google.com') return null;

  const fileMatch = parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]{10,})/);
  if (fileMatch) return fileMatch[1];

  const idParam = parsed.searchParams.get('id');
  if (idParam && /^[a-zA-Z0-9_-]{10,}$/.test(idParam)) return idParam;

  return null;
}

export function extractInstagramInfo(rawUrl: string): InstagramMatch | null {
  const parsed = safeParseVideoUrl(rawUrl);
  if (!parsed || (parsed.protocol !== 'https:' && parsed.protocol !== 'http:')) return null;

  const host = parsed.hostname.toLowerCase().replace(/^(www|m)\./, '');
  if (host !== 'instagram.com' && host !== 'instagr.am') return null;

  const match = parsed.pathname.match(/^\/(?:[^/]+\/)?(reel|reels|p|tv)\/([a-zA-Z0-9_-]+)/i);
  if (!match) return null;

  const rawKind = match[1].toLowerCase();
  const kind: InstagramMatch['kind'] = rawKind === 'reels' ? 'reel' : (rawKind as InstagramMatch['kind']);
  return { kind, code: match[2] };
}

export function isInstagramShareUrl(rawUrl: string): boolean {
  const parsed = safeParseVideoUrl(rawUrl);
  if (!parsed) return false;
  const host = parsed.hostname.toLowerCase().replace(/^(www|m)\./, '');
  return (host === 'instagram.com' || host === 'instagr.am') && /^\/share\//i.test(parsed.pathname);
}

export function extractFacebookVideoUrl(rawUrl: string): {
  url: string;
  isVertical: boolean;
  needsResolve: boolean;
} | null {
  const parsed = safeParseVideoUrl(rawUrl);
  if (!parsed || (parsed.protocol !== 'https:' && parsed.protocol !== 'http:')) return null;

  const host = parsed.hostname.toLowerCase().replace(/^(www|m|web)\./, '');
  if (host === 'fb.watch') {
    return { url: parsed.toString(), isVertical: false, needsResolve: true };
  }
  if (host !== 'facebook.com') return null;

  const p = parsed.pathname.toLowerCase();
  if (p.includes('/share/r/')) {
    return { url: parsed.toString(), isVertical: true, needsResolve: true };
  }
  if (p.includes('/share/v/')) {
    return { url: parsed.toString(), isVertical: false, needsResolve: true };
  }
  if (p.includes('/reel/')) {
    return { url: parsed.toString(), isVertical: true, needsResolve: false };
  }
  if (
    p.includes('/videos/') ||
    p.includes('/watch') ||
    p.includes('video.php') ||
    parsed.searchParams.has('v')
  ) {
    return { url: parsed.toString(), isVertical: false, needsResolve: false };
  }
  return null;
}

export function extractTikTokId(rawUrl: string): string | null {
  const parsed = safeParseVideoUrl(rawUrl);
  if (!parsed || (parsed.protocol !== 'https:' && parsed.protocol !== 'http:')) return null;

  const host = parsed.hostname.toLowerCase().replace(/^(www|m)\./, '');
  if (host !== 'tiktok.com') return null;

  const match = parsed.pathname.match(/\/video\/(\d{8,25})/);
  return match ? match[1] : null;
}

export function isTikTokShortUrl(rawUrl: string): boolean {
  const parsed = safeParseVideoUrl(rawUrl);
  if (!parsed) return false;
  const host = parsed.hostname.toLowerCase().replace(/^(www|m)\./, '');
  return (
    host === 'vm.tiktok.com' ||
    host === 'vt.tiktok.com' ||
    (host === 'tiktok.com' && /^\/t\//i.test(parsed.pathname))
  );
}

export function extractTwitterStatusId(rawUrl: string): string | null {
  const parsed = safeParseVideoUrl(rawUrl);
  if (!parsed || (parsed.protocol !== 'https:' && parsed.protocol !== 'http:')) return null;

  const host = parsed.hostname.toLowerCase().replace(/^(www|m)\./, '');
  if (host !== 'twitter.com' && host !== 'x.com') return null;

  const match = parsed.pathname.match(/\/status\/(\d{8,25})/);
  return match ? match[1] : null;
}

export function extractLoomId(rawUrl: string): string | null {
  const parsed = safeParseVideoUrl(rawUrl);
  if (!parsed || (parsed.protocol !== 'https:' && parsed.protocol !== 'http:')) return null;

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (host !== 'loom.com') return null;

  const match = parsed.pathname.match(/^\/(?:share|embed)\/([a-zA-Z0-9]+)/);
  return match ? match[1] : null;
}

export function extractWistiaId(rawUrl: string): string | null {
  const parsed = safeParseVideoUrl(rawUrl);
  if (!parsed || (parsed.protocol !== 'https:' && parsed.protocol !== 'http:')) return null;

  const host = parsed.hostname.toLowerCase();
  if (!host.endsWith('wistia.com') && !host.endsWith('wistia.net')) return null;

  const match = parsed.pathname.match(/\/(?:medias|embed\/iframe)\/([a-zA-Z0-9]+)/);
  return match ? match[1] : null;
}

export function extractDailymotionId(rawUrl: string): string | null {
  const parsed = safeParseVideoUrl(rawUrl);
  if (!parsed || (parsed.protocol !== 'https:' && parsed.protocol !== 'http:')) return null;

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const segments = parsed.pathname.split('/').filter(Boolean);

  if (host === 'dai.ly' && segments[0] && /^[a-zA-Z0-9]+$/.test(segments[0])) {
    return segments[0];
  }
  if (host === 'dailymotion.com') {
    const idx = segments.findIndex((s) => s === 'video');
    if (idx >= 0 && segments[idx + 1]) {
      const id = segments[idx + 1].split('_')[0];
      if (/^[a-zA-Z0-9]+$/.test(id)) return id;
    }
  }
  return null;
}

export function extractStreamableId(rawUrl: string): string | null {
  const parsed = safeParseVideoUrl(rawUrl);
  if (!parsed || (parsed.protocol !== 'https:' && parsed.protocol !== 'http:')) return null;

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (host !== 'streamable.com') return null;

  const segments = parsed.pathname.split('/').filter(Boolean);
  const candidate = segments[0] === 'e' ? segments[1] : segments[0];
  if (candidate && /^[a-zA-Z0-9]{4,16}$/.test(candidate)) {
    return candidate;
  }
  return null;
}

export function normalizeDropboxDirectUrl(rawUrl: string): string | null {
  const parsed = safeParseVideoUrl(rawUrl);
  if (!parsed || (parsed.protocol !== 'https:' && parsed.protocol !== 'http:')) return null;

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (host !== 'dropbox.com' && host !== 'dl.dropboxusercontent.com') return null;

  if (host === 'dl.dropboxusercontent.com') {
    return parsed.toString();
  }

  parsed.searchParams.delete('dl');
  parsed.searchParams.set('raw', '1');
  return parsed.toString();
}

export function getInstantThumbnailFromVideoUrl(rawUrl: string): string | null {
  const yt = extractYouTubeInfo(rawUrl);
  if (yt) {
    return `https://i.ytimg.com/vi/${yt.id}/hqdefault.jpg`;
  }
  const gdriveId = extractGoogleDriveId(rawUrl);
  if (gdriveId) {
    return `https://drive.google.com/thumbnail?id=${gdriveId}&sz=w1280`;
  }
  const dmId = extractDailymotionId(rawUrl);
  if (dmId) {
    return `https://www.dailymotion.com/thumbnail/video/${dmId}`;
  }
  const streamableId = extractStreamableId(rawUrl);
  if (streamableId) {
    return `https://cdn-cf-east.streamable.com/image/${streamableId}.jpg`;
  }
  return null;
}

export function isDirectVideoFileUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('data:video/') || trimmed.startsWith('blob:')) return true;
  if (/\.(mp4|webm|mov|ogv|m4v)(\?.*)?$/i.test(trimmed)) return true;
  const parsed = safeParseVideoUrl(trimmed);
  if (!parsed) return false;
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'dl.dropboxusercontent.com') return true;
  if (host === 'dropbox.com' && parsed.searchParams.get('raw') === '1') return true;
  return false;
}

export function resolveVideoPlayback(rawUrl: string): ResolvedVideoPlayback {
  const trimmed = rawUrl.trim();
  const safeExternal = normalizeExternalVideoUrl(trimmed);

  const yt = extractYouTubeInfo(trimmed);
  if (yt) {
    const startParam = yt.start ? `&start=${yt.start}` : '';
    const parsed = safeParseVideoUrl(trimmed);
    const isShort = Boolean(parsed && /^\/shorts\//i.test(parsed.pathname));
    return {
      type: 'youtube',
      playUrl: `https://www.youtube-nocookie.com/embed/${yt.id}?autoplay=1&rel=0&playsinline=1&modestbranding=1${startParam}`,
      embedPreviewUrl: `https://www.youtube-nocookie.com/embed/${yt.id}?rel=0&playsinline=1&modestbranding=1${startParam}`,
      externalUrl: `https://www.youtube.com/watch?v=${yt.id}`,
      providerLabel: 'YouTube',
      isVertical: isShort,
    };
  }

  const vimeo = extractVimeoInfo(trimmed);
  if (vimeo) {
    const hashQuery = vimeo.hash ? `h=${encodeURIComponent(vimeo.hash)}&` : '';
    return {
      type: 'vimeo',
      playUrl: `https://player.vimeo.com/video/${vimeo.id}?${hashQuery}autoplay=1&title=0&byline=0&portrait=0&dnt=1`,
      embedPreviewUrl: `https://player.vimeo.com/video/${vimeo.id}?${hashQuery}title=0&byline=0&portrait=0&dnt=1`,
      externalUrl: vimeo.hash
        ? `https://vimeo.com/${vimeo.id}/${vimeo.hash}`
        : `https://vimeo.com/${vimeo.id}`,
      providerLabel: 'Vimeo',
    };
  }

  const gdriveId = extractGoogleDriveId(trimmed);
  if (gdriveId) {
    return {
      type: 'gdrive',
      playUrl: `https://drive.google.com/file/d/${gdriveId}/preview`,
      embedPreviewUrl: `https://drive.google.com/file/d/${gdriveId}/preview`,
      externalUrl: `https://drive.google.com/file/d/${gdriveId}/view`,
      providerLabel: 'Google Drive',
    };
  }

  const instagram = extractInstagramInfo(trimmed);
  if (instagram) {
    const embedUrl = `https://www.instagram.com/${instagram.kind}/${instagram.code}/embed/`;
    return {
      type: 'instagram',
      playUrl: embedUrl,
      embedPreviewUrl: embedUrl,
      externalUrl: `https://www.instagram.com/${instagram.kind}/${instagram.code}/`,
      providerLabel: 'Instagram',
      isVertical: instagram.kind === 'reel',
    };
  }

  if (isInstagramShareUrl(trimmed)) {
    return {
      type: 'unsupported',
      playUrl: safeExternal || '',
      externalUrl: safeExternal,
      providerLabel: 'Instagram',
      isVertical: true,
      needsResolve: true,
    };
  }

  const facebook = extractFacebookVideoUrl(trimmed);
  if (facebook) {
    const embedUrl = `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(
      facebook.url
    )}&show_text=false&t=0`;
    return {
      type: 'facebook',
      playUrl: embedUrl,
      embedPreviewUrl: embedUrl,
      externalUrl: facebook.url,
      providerLabel: 'Facebook',
      isVertical: facebook.isVertical,
      needsResolve: facebook.needsResolve,
    };
  }

  const tiktokId = extractTikTokId(trimmed);
  if (tiktokId) {
    const embedUrl = `https://www.tiktok.com/player/v1/${tiktokId}?description=0&music_info=0&rel=0&autoplay=1`;
    const previewUrl = `https://www.tiktok.com/player/v1/${tiktokId}?description=0&music_info=0&rel=0`;
    return {
      type: 'tiktok',
      playUrl: embedUrl,
      embedPreviewUrl: previewUrl,
      externalUrl: safeExternal,
      providerLabel: 'TikTok',
      isVertical: true,
    };
  }

  if (isTikTokShortUrl(trimmed)) {
    return {
      type: 'unsupported',
      playUrl: safeExternal || '',
      externalUrl: safeExternal,
      providerLabel: 'TikTok',
      isVertical: true,
      needsResolve: true,
    };
  }

  const twitterId = extractTwitterStatusId(trimmed);
  if (twitterId) {
    const embedUrl = `https://platform.twitter.com/embed/Tweet.html?id=${twitterId}&dnt=true&hideThread=true`;
    return {
      type: 'twitter',
      playUrl: embedUrl,
      embedPreviewUrl: embedUrl,
      externalUrl: safeExternal,
      providerLabel: 'X',
    };
  }

  const loomId = extractLoomId(trimmed);
  if (loomId) {
    const embedUrl = `https://www.loom.com/embed/${loomId}?hide_owner=true&hide_share=true&hide_title=true&hideEmbedTopBar=true`;
    return {
      type: 'loom',
      playUrl: embedUrl,
      embedPreviewUrl: embedUrl,
      externalUrl: `https://www.loom.com/share/${loomId}`,
      providerLabel: 'Loom',
    };
  }

  const wistiaId = extractWistiaId(trimmed);
  if (wistiaId) {
    const embedUrl = `https://fast.wistia.net/embed/iframe/${wistiaId}?seo=false&videoFoam=true`;
    return {
      type: 'wistia',
      playUrl: embedUrl,
      embedPreviewUrl: embedUrl,
      externalUrl: safeExternal,
      providerLabel: 'Wistia',
    };
  }

  const dmId = extractDailymotionId(trimmed);
  if (dmId) {
    return {
      type: 'dailymotion',
      playUrl: `https://www.dailymotion.com/embed/video/${dmId}?autoplay=1&ui-start-screen-info=false&sharing-enable=false`,
      embedPreviewUrl: `https://www.dailymotion.com/embed/video/${dmId}?ui-start-screen-info=false&sharing-enable=false`,
      externalUrl: `https://www.dailymotion.com/video/${dmId}`,
      providerLabel: 'Dailymotion',
    };
  }

  const streamableId = extractStreamableId(trimmed);
  if (streamableId) {
    return {
      type: 'streamable',
      playUrl: `https://streamable.com/e/${streamableId}?autoplay=1`,
      embedPreviewUrl: `https://streamable.com/e/${streamableId}`,
      externalUrl: `https://streamable.com/${streamableId}`,
      providerLabel: 'Streamable',
    };
  }

  const dropboxDirect = normalizeDropboxDirectUrl(trimmed);
  if (dropboxDirect) {
    return {
      type: 'video',
      playUrl: dropboxDirect,
      externalUrl: safeExternal,
      providerLabel: 'Dropbox',
    };
  }

  if (isDirectVideoFileUrl(trimmed)) {
    return {
      type: 'video',
      playUrl: trimmed,
      externalUrl: safeExternal,
    };
  }

  return {
    type: 'unsupported',
    playUrl: safeExternal || '',
    externalUrl: safeExternal,
    providerLabel: (() => {
      const parsed = safeParseVideoUrl(trimmed);
      return parsed ? parsed.hostname.replace(/^www\./i, '') : 'External Link';
    })(),
    needsResolve: Boolean(safeExternal),
  };
}

// Deduped client-side cache for /api/video-metadata responses
const metaRequestCache = new Map<string, Promise<FetchedVideoMeta | null>>();

export function fetchResolvedVideoMeta(rawUrl: string): Promise<FetchedVideoMeta | null> {
  const key = rawUrl.trim();
  if (!key || !isValidHttpVideoUrl(key)) return Promise.resolve(null);

  const existing = metaRequestCache.get(key);
  if (existing) return existing;

  const promise = fetch(`/api/video-metadata?url=${encodeURIComponent(key)}`)
    .then(async (res) => {
      if (!res.ok) return null;
      return (await res.json()) as FetchedVideoMeta;
    })
    .catch(() => null);

  metaRequestCache.set(key, promise);
  return promise;
}
