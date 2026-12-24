import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
const defaultJsonParser = express.json({ limit: '2mb' });
app.use((req: Request, res: Response, next: NextFunction) => {
  if (req.path === '/api/admin/cms-state') {
    next();
    return;
  }
  defaultJsonParser(req, res, next);
});

const UPLOADS_DIR = process.env.UPLOADS_DIR?.trim()
  ? path.resolve(process.env.UPLOADS_DIR.trim())
  : path.resolve(__dirname, 'uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });
app.use('/uploads', express.static(UPLOADS_DIR));

function readFirebaseStorageTarget(): { projectId: string; databaseId: string } {
  const envProject = (process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || '').trim();
  const envDb = (
    process.env.FIREBASE_FIRESTORE_DATABASE_ID ||
    process.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID ||
    ''
  ).trim();
  if (envProject && envDb) {
    return { projectId: envProject, databaseId: envDb };
  }
  try {
    const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
        projectId?: string;
        firestoreDatabaseId?: string;
      };
      return {
        projectId: envProject || cfg.projectId || '',
        databaseId: envDb || cfg.firestoreDatabaseId || '(default)',
      };
    }
  } catch {
    // Ignore unreadable config file
  }
  return { projectId: envProject, databaseId: envDb || '(default)' };
}

// Runtime session signing secret (read from env or ephemeral random bytes)
const SESSION_SECRET = process.env.ADMIN_SESSION_SECRET || crypto.randomBytes(32).toString('hex');

// First-run admin credential store (in-memory scrypt hash when ADMIN_PASSCODE env is unset)
interface StoredCredential {
  salt: string;
  hash: string;
  mustChangePassword: boolean;
}

let claimedAdminCredential: StoredCredential | null = null;

function hashPassword(password: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function verifyScrypt(password: string, salt: string, expectedHex: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function verifyEnvPasscode(candidate: string, configured: string): boolean {
  const a = Buffer.from(candidate, 'utf8');
  const b = Buffer.from(configured, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// Per-IP login rate limiter
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + 15 * 60 * 1000 });
    return true;
  }
  if (entry.count >= 10) {
    return false;
  }
  entry.count += 1;
  return true;
}

function issueAdminToken(username: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: username,
      role: 'admin',
      exp: Date.now() + 8 * 60 * 60 * 1000,
    }),
    'utf8'
  ).toString('base64url');
  const signature = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

function verifyAdminToken(token: string): { sub: string; role: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sub?: string;
      role?: string;
      exp?: number;
    };
    if (!parsed.exp || Date.now() > parsed.exp || parsed.role !== 'admin') {
      return null;
    }
    return { sub: parsed.sub || 'admin', role: 'admin' };
  } catch {
    return null;
  }
}

function requireAdminAuth(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const verified = token ? verifyAdminToken(token) : null;
  if (!verified) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  next();
}

// Admin Authentication & Bootstrap Routes
app.get('/api/admin/verify', requireAdminAuth, (_req: Request, res: Response) => {
  res.json({ ok: true });
});

app.get('/api/admin/status', (_req: Request, res: Response) => {
  const hasEnvPasscode = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
  res.json({
    requiresSetup: !hasEnvPasscode && claimedAdminCredential === null,
    mustChangePassword: !hasEnvPasscode && Boolean(claimedAdminCredential?.mustChangePassword),
  });
});

app.post('/api/admin/bootstrap', (req: Request, res: Response) => {
  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  if (envPasscode) {
    res.status(403).json({ error: 'Admin passcode is already managed via environment configuration.' });
    return;
  }
  if (claimedAdminCredential !== null) {
    res.status(409).json({ error: 'Admin account has already been initialized.' });
    return;
  }
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (password.length < 8 || password.length > 128) {
    res.status(400).json({ error: 'Please choose an admin password of 8 to 128 characters.' });
    return;
  }
  const { salt, hash } = hashPassword(password);
  claimedAdminCredential = { salt, hash, mustChangePassword: false };
  const token = issueAdminToken('admin');
  res.status(201).json({ token, username: 'admin' });
});

app.post('/api/admin/login', (req: Request, res: Response) => {
  const clientIp = req.ip || 'unknown';
  if (!checkRateLimit(clientIp)) {
    res.status(429).json({ error: 'Too many sign-in attempts. Please wait 15 minutes and try again.' });
    return;
  }

  const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (username !== 'admin' || !password) {
    res.status(401).json({ error: 'Invalid admin credentials.' });
    return;
  }

  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  if (envPasscode) {
    if (!verifyEnvPasscode(password, envPasscode)) {
      res.status(401).json({ error: 'Invalid admin credentials.' });
      return;
    }
    const token = issueAdminToken('admin');
    res.json({ token, username: 'admin' });
    return;
  }

  if (!claimedAdminCredential) {
    res.status(409).json({ error: 'Admin password has not been initialized yet.' });
    return;
  }

  if (!verifyScrypt(password, claimedAdminCredential.salt, claimedAdminCredential.hash)) {
    res.status(401).json({ error: 'Invalid admin credentials.' });
    return;
  }

  const token = issueAdminToken('admin');
  res.json({ token, username: 'admin' });
});

app.post('/api/admin/change-password', requireAdminAuth, (req: Request, res: Response) => {
  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  if (envPasscode) {
    res.status(400).json({ error: 'Passcode is managed in Settings > Secrets (ADMIN_PASSCODE).' });
    return;
  }
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  if (newPassword.length < 8 || newPassword.length > 128) {
    res.status(400).json({ error: 'New password must be between 8 and 128 characters.' });
    return;
  }
  const { salt, hash } = hashPassword(newPassword);
  claimedAdminCredential = { salt, hash, mustChangePassword: false };
  res.json({ ok: true });
});

// Server-Side Image Upload (Images only — videos use external YouTube/Vimeo/video links)
const UPLOAD_MIME_TO_EXT: Record<string, { ext: string; kind: 'image' }> = {
  'image/jpeg': { ext: '.jpg', kind: 'image' },
  'image/jpg': { ext: '.jpg', kind: 'image' },
  'image/png': { ext: '.png', kind: 'image' },
  'image/webp': { ext: '.webp', kind: 'image' },
  'image/gif': { ext: '.gif', kind: 'image' },
};

const UPLOAD_EXT_TO_KIND: Record<string, 'image'> = {
  '.jpg': 'image',
  '.jpeg': 'image',
  '.png': 'image',
  '.webp': 'image',
  '.gif': 'image',
};

app.post(
  '/api/admin/upload-media',
  requireAdminAuth,
  express.raw({ type: ['image/*', 'application/octet-stream'], limit: '15mb' }),
  async (req: Request, res: Response) => {
    const body = req.body;
    if (!Buffer.isBuffer(body) || body.length === 0) {
      res.status(400).json({ error: 'No image data received.' });
      return;
    }

    const contentType = (req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    const rawHeaderName = typeof req.headers['x-file-name'] === 'string' ? req.headers['x-file-name'] : 'media';
    let decodedName = 'media';
    try {
      decodedName = decodeURIComponent(rawHeaderName);
    } catch {
      decodedName = rawHeaderName;
    }

    const rawExt = path.extname(decodedName).toLowerCase();
    const byMime = UPLOAD_MIME_TO_EXT[contentType];
    const ext = byMime?.ext || (UPLOAD_EXT_TO_KIND[rawExt] ? rawExt : '');
    const kind = byMime?.kind || UPLOAD_EXT_TO_KIND[rawExt];

    if (!ext || !kind) {
      res.status(400).json({
        error: 'Unsupported format. Please upload JPG, PNG, WebP, or GIF images.',
      });
      return;
    }

    const baseName = path
      .basename(decodedName, path.extname(decodedName))
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'media';

    const filename = `${baseName}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}${ext}`;
    const targetPath = path.join(UPLOADS_DIR, filename);

    try {
      await fs.promises.writeFile(targetPath, body);
      res.status(201).json({
        url: `/uploads/${filename}`,
        kind,
        mimeType: contentType || 'image/jpeg',
        size: body.length,
      });
    } catch {
      res.status(500).json({ error: 'Unable to save uploaded image.' });
    }
  }
);

// Helper functions for SSRF-safe public HTTPS metadata fetching
function isPrivateOrReservedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a === 169 && b === 254) return true; // Link-local / metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // Private
    if (a === 192 && (b === 0 || b === 168)) return true; // Private / IETF
    if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking
    if (a >= 224) return true; // Multicast / reserved
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::' || lower === '::1') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // ULA
    if (lower.startsWith('fe80') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) return true; // Link-local
    if (lower.startsWith('ff')) return true; // Multicast
    if (lower.startsWith('::ffff:')) {
      const mappedV4 = lower.slice('::ffff:'.length);
      if (net.isIPv4(mappedV4)) return isPrivateOrReservedIp(mappedV4);
      return true;
    }
    return false;
  }
  return true;
}

async function assertPublicHttpsUrl(target: URL): Promise<void> {
  if (target.protocol !== 'https:') {
    throw new Error('Only HTTPS links are supported for automatic metadata fetch.');
  }
  const host = target.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new Error('Private or local addresses are not allowed.');
  }
  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error('Private or reserved IP addresses are not allowed.');
    }
    return;
  }
  const records = await dns.lookup(host, { all: true, verbatim: true });
  if (!records.length) {
    throw new Error('Could not resolve host for video URL.');
  }
  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new Error('Video URL resolves to a restricted network address.');
    }
  }
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_m, code) => {
      const n = Number(code);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const n = parseInt(hex, 16);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
    })
    .trim();
}

function extractMetaContent(html: string, keys: string[]): string {
  const metaTagRegex = /<meta\s+[^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = metaTagRegex.exec(html)) !== null) {
    const tag = match[0];
    const propMatch = tag.match(/\b(?:property|name)\s*=\s*["']([^"']+)["']/i);
    if (!propMatch) continue;
    const key = propMatch[1].toLowerCase().trim();
    if (!keys.includes(key)) continue;
    const contentMatch = tag.match(/\bcontent\s*=\s*["']([^"']*)["']/i);
    if (contentMatch && contentMatch[1].trim()) {
      return decodeHtmlEntities(contentMatch[1]);
    }
  }
  return '';
}

function extractSafeThumbUrl(raw: string, baseUrl: URL): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed, baseUrl);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Ignore invalid thumbnail URL
  }
  return '';
}

interface VideoMetaPayload {
  provider: string;
  videoId?: string;
  canonicalUrl?: string;
  embedUrl?: string;
  streamUrl?: string;
  title: string;
  description: string;
  thumbnailUrl: string;
  isVertical?: boolean;
}

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

async function resolveSafeRedirects(initialUrl: URL, maxRedirects = 5): Promise<URL> {
  let current = initialUrl;
  for (let hop = 0; hop < maxRedirects; hop += 1) {
    await assertPublicHttpsUrl(current);
    let response: globalThis.Response;
    try {
      response = await fetch(current.toString(), {
        method: 'HEAD',
        redirect: 'manual',
        headers: { 'User-Agent': BROWSER_UA },
        signal: AbortSignal.timeout(3500),
      });
    } catch {
      return current;
    }

    if (response.status >= 300 && response.status < 400) {
      const loc = response.headers.get('location');
      if (!loc) return current;
      const next = new URL(loc, current);
      if (next.protocol === 'http:') next.protocol = 'https:';
      current = next;
      continue;
    }

    // Some hosts reject HEAD with 403/405; try one GET without reading body
    if (response.status === 405 || response.status === 403) {
      try {
        const getRes = await fetch(current.toString(), {
          method: 'GET',
          redirect: 'manual',
          headers: { 'User-Agent': BROWSER_UA, Accept: 'text/html' },
          signal: AbortSignal.timeout(3500),
        });
        void getRes.body?.cancel();
        if (getRes.status >= 300 && getRes.status < 400) {
          const loc = getRes.headers.get('location');
          if (!loc) return current;
          const next = new URL(loc, current);
          if (next.protocol === 'http:') next.protocol = 'https:';
          current = next;
          continue;
        }
      } catch {
        return current;
      }
    }

    return current;
  }
  return current;
}

function extractLinkCanonical(html: string, baseUrl: URL): string {
  const linkRegex = /<link\s+[^>]*rel=["']canonical["'][^>]*>/i;
  const tag = html.match(linkRegex)?.[0];
  if (!tag) return '';
  const hrefMatch = tag.match(/\bhref=["']([^"']+)["']/i);
  if (!hrefMatch?.[1]) return '';
  return extractSafeThumbUrl(decodeHtmlEntities(hrefMatch[1]), baseUrl);
}

function extractSafeHttpsMediaUrl(raw: string, baseUrl: URL): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed, baseUrl);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // Ignore invalid URL
  }
  return '';
}

function unescapeJsonUrl(raw: string): string {
  return raw
    .replace(/\\u0026/gi, '&')
    .replace(/\\u0025/gi, '%')
    .replace(/\\u003d/gi, '=')
    .replace(/\\u003f/gi, '?')
    .replace(/\\\//g, '/')
    .replace(/&amp;/gi, '&')
    .trim();
}

async function fetchPublicOpenGraphMeta(initialUrl: URL): Promise<{
  finalUrl: URL;
  canonicalUrl: string;
  title: string;
  description: string;
  thumbnailUrl: string;
  streamUrl: string;
  embedUrl: string;
}> {
  let current = initialUrl;
  const maxRedirects = 5;

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    await assertPublicHttpsUrl(current);
    const response = await fetch(current.toString(), {
      method: 'GET',
      redirect: 'manual',
      headers: {
        'User-Agent': BROWSER_UA,
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      signal: AbortSignal.timeout(4500),
    });

    if (response.status >= 300 && response.status < 400) {
      const loc = response.headers.get('location');
      if (!loc || hop === maxRedirects) {
        return {
          finalUrl: current,
          canonicalUrl: '',
          title: '',
          description: '',
          thumbnailUrl: '',
          streamUrl: '',
          embedUrl: '',
        };
      }
      const next = new URL(loc, current);
      if (next.protocol === 'http:') next.protocol = 'https:';
      current = next;
      continue;
    }

    if (!response.ok) {
      return {
        finalUrl: current,
        canonicalUrl: '',
        title: '',
        description: '',
        thumbnailUrl: '',
        streamUrl: '',
        embedUrl: '',
      };
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('text/html') && !contentType.includes('application/xhtml+xml')) {
      void response.body?.cancel();
      return {
        finalUrl: current,
        canonicalUrl: '',
        title: '',
        description: '',
        thumbnailUrl: '',
        streamUrl: '',
        embedUrl: '',
      };
    }

    const reader = response.body?.getReader();
    if (!reader) {
      return {
        finalUrl: current,
        canonicalUrl: '',
        title: '',
        description: '',
        thumbnailUrl: '',
        streamUrl: '',
        embedUrl: '',
      };
    }

    const maxBytes = 600 * 1024;
    const chunks: Uint8Array[] = [];
    let received = 0;
    while (received < maxBytes) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      chunks.push(value);
      received += value.byteLength;
      if (received >= maxBytes) {
        void reader.cancel();
        break;
      }
    }

    const html = Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
    const title = extractMetaContent(html, ['og:title', 'twitter:title']).slice(0, 160);
    const description = extractMetaContent(html, [
      'og:description',
      'twitter:description',
      'description',
    ]).slice(0, 1500);
    const rawThumb = extractMetaContent(html, [
      'og:image:secure_url',
      'og:image',
      'twitter:image:src',
      'twitter:image',
    ]);
    let thumbnailUrl = extractSafeThumbUrl(rawThumb, current);
    if (!thumbnailUrl) {
      const embeddedImg = html.match(/EmbeddedMediaImage[^>]*src=["']([^"']+)["']/i)?.[1];
      if (embeddedImg) {
        thumbnailUrl = extractSafeThumbUrl(decodeHtmlEntities(embeddedImg), current);
      }
    }

    const rawVideo = extractMetaContent(html, [
      'og:video:secure_url',
      'og:video:url',
      'og:video',
    ]);
    let streamUrl = '';
    if (rawVideo && /\.(mp4|webm|m4v|mov)(\?|$)/i.test(rawVideo)) {
      streamUrl = extractSafeHttpsMediaUrl(rawVideo, current);
    }
    if (!streamUrl) {
      const jsonVideo = html.match(/"video_url"\s*:\s*"(https?:\\?\/\\?\/[^"]+)"/i)?.[1];
      if (jsonVideo) {
        const candidate = unescapeJsonUrl(jsonVideo);
        if (/\.(mp4|webm|m4v|mov)(\?|$)/i.test(candidate)) {
          streamUrl = extractSafeHttpsMediaUrl(candidate, current);
        }
      }
    }

    const rawPlayer = extractMetaContent(html, ['twitter:player']);
    const embedUrl = rawPlayer ? extractSafeHttpsMediaUrl(rawPlayer, current) : '';
    const canonicalUrl =
      extractLinkCanonical(html, current) ||
      extractSafeHttpsMediaUrl(extractMetaContent(html, ['og:url']), current) ||
      current.toString();

    return {
      finalUrl: current,
      canonicalUrl,
      title,
      description,
      thumbnailUrl,
      streamUrl,
      embedUrl,
    };
  }

  return {
    finalUrl: current,
    canonicalUrl: '',
    title: '',
    description: '',
    thumbnailUrl: '',
    streamUrl: '',
    embedUrl: '',
  };
}

function buildPayloadForKnownProvider(target: URL): Partial<VideoMetaPayload> | null {
  const host = target.hostname.toLowerCase().replace(/^(www|m|web)\./, '');
  const segments = target.pathname.split('/').filter(Boolean);

  // YouTube
  if (
    host === 'youtu.be' ||
    host === 'youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtube-nocookie.com'
  ) {
    let ytId: string | null = null;
    if (host === 'youtu.be') {
      ytId = segments[0] || null;
    } else if (segments[0] === 'watch' || target.pathname === '/watch') {
      ytId = target.searchParams.get('v');
    } else if (['embed', 'shorts', 'live', 'v'].includes(segments[0] || '')) {
      ytId = segments[1] || null;
    } else {
      ytId = target.searchParams.get('v');
    }
    if (ytId && /^[a-zA-Z0-9_-]{6,20}$/.test(ytId)) {
      return {
        provider: 'youtube',
        videoId: ytId,
        canonicalUrl: `https://www.youtube.com/watch?v=${ytId}`,
        embedUrl: `https://www.youtube-nocookie.com/embed/${ytId}?rel=0&playsinline=1&modestbranding=1`,
        thumbnailUrl: `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
        isVertical: segments[0] === 'shorts',
      };
    }
  }

  // Instagram
  if (host === 'instagram.com' || host === 'instagr.am') {
    const match = target.pathname.match(/^\/(?:[^/]+\/)?(reel|reels|p|tv)\/([a-zA-Z0-9_-]+)/i);
    if (match) {
      const kind = match[1].toLowerCase() === 'reels' ? 'reel' : match[1].toLowerCase();
      const code = match[2];
      return {
        provider: 'instagram',
        videoId: code,
        canonicalUrl: `https://www.instagram.com/${kind}/${code}/`,
        embedUrl: `https://www.instagram.com/${kind}/${code}/embed/`,
        isVertical: kind === 'reel',
      };
    }
  }

  // Facebook
  if (host === 'facebook.com' || host === 'fb.watch') {
    const p = target.pathname.toLowerCase();
    const isReel = p.includes('/reel/') || p.includes('/share/r/');
    if (
      host === 'fb.watch' ||
      isReel ||
      p.includes('/videos/') ||
      p.includes('/watch') ||
      p.includes('/share/v/') ||
      p.includes('video.php') ||
      target.searchParams.has('v')
    ) {
      return {
        provider: 'facebook',
        canonicalUrl: target.toString(),
        embedUrl: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(
          target.toString()
        )}&show_text=false&t=0`,
        isVertical: isReel,
      };
    }
  }

  // TikTok
  if (host === 'tiktok.com') {
    const match = target.pathname.match(/\/video\/(\d{8,25})/);
    if (match) {
      const id = match[1];
      return {
        provider: 'tiktok',
        videoId: id,
        canonicalUrl: target.toString(),
        embedUrl: `https://www.tiktok.com/player/v1/${id}?description=0&music_info=0&rel=0`,
        isVertical: true,
      };
    }
  }

  // X / Twitter
  if (host === 'twitter.com' || host === 'x.com') {
    const match = target.pathname.match(/\/status\/(\d{8,25})/);
    if (match) {
      const id = match[1];
      return {
        provider: 'twitter',
        videoId: id,
        canonicalUrl: `https://x.com/i/status/${id}`,
        embedUrl: `https://platform.twitter.com/embed/Tweet.html?id=${id}&dnt=true&hideThread=true`,
      };
    }
  }

  // Loom
  if (host === 'loom.com') {
    const match = target.pathname.match(/^\/(?:share|embed)\/([a-zA-Z0-9]+)/);
    if (match) {
      const id = match[1];
      return {
        provider: 'loom',
        videoId: id,
        canonicalUrl: `https://www.loom.com/share/${id}`,
        embedUrl: `https://www.loom.com/embed/${id}?hide_owner=true&hide_share=true&hide_title=true&hideEmbedTopBar=true`,
      };
    }
  }

  // Wistia
  if (host.endsWith('wistia.com') || host.endsWith('wistia.net')) {
    const match = target.pathname.match(/\/(?:medias|embed\/iframe)\/([a-zA-Z0-9]+)/);
    if (match) {
      const id = match[1];
      return {
        provider: 'wistia',
        videoId: id,
        canonicalUrl: target.toString(),
        embedUrl: `https://fast.wistia.net/embed/iframe/${id}?seo=false&videoFoam=true`,
      };
    }
  }

  return null;
}

// Public video metadata & thumbnail resolver (supports YouTube, Vimeo, Instagram, Facebook, TikTok, X, Loom, Wistia, Google Drive, Dailymotion, Streamable, Dropbox, and safe HTTPS OpenGraph fallback)
app.get('/api/video-metadata', async (req: Request, res: Response) => {
  const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  if (!rawUrl) {
    res.status(400).json({ error: 'Missing video url parameter.' });
    return;
  }

  let parsed: URL;
  try {
    parsed = new URL(/^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`);
    if (parsed.protocol === 'http:') {
      parsed.protocol = 'https:';
    }
  } catch {
    res.status(400).json({ error: 'Invalid video URL.' });
    return;
  }

  try {
    await assertPublicHttpsUrl(parsed);
  } catch (err: unknown) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Restricted or invalid video URL.',
    });
    return;
  }

  const host = parsed.hostname.toLowerCase().replace(/^(www|m|web)\./, '');
  const segments = parsed.pathname.split('/').filter(Boolean);

  // YouTube (including attribution_link)
  if (
    host === 'youtu.be' ||
    host === 'youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtube-nocookie.com'
  ) {
    let ytId: string | null = null;
    if (host === 'youtu.be') {
      ytId = segments[0] || null;
    } else if (segments[0] === 'watch' || parsed.pathname === '/watch') {
      ytId = parsed.searchParams.get('v');
    } else if (['embed', 'shorts', 'live', 'v'].includes(segments[0] || '')) {
      ytId = segments[1] || null;
    } else {
      ytId = parsed.searchParams.get('v');
    }

    if (!ytId || !/^[a-zA-Z0-9_-]{6,20}$/.test(ytId)) {
      res.status(400).json({ error: 'Could not find a valid YouTube video ID in that link.' });
      return;
    }

    const watchUrl = `https://www.youtube.com/watch?v=${ytId}`;
    let title = '';
    let thumbnailUrl = `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;

    try {
      const oembedRes = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`,
        { signal: AbortSignal.timeout(3500) }
      );
      if (oembedRes.ok) {
        const meta = (await oembedRes.json()) as { title?: string; thumbnail_url?: string };
        if (meta.title) title = meta.title;
        if (meta.thumbnail_url) thumbnailUrl = meta.thumbnail_url;
      }
    } catch {
      // Keep fallback thumbnailUrl
    }

    for (const variant of ['maxresdefault.jpg', 'sddefault.jpg']) {
      try {
        const head = await fetch(`https://i.ytimg.com/vi/${ytId}/${variant}`, {
          method: 'HEAD',
          signal: AbortSignal.timeout(1800),
        });
        if (head.ok) {
          thumbnailUrl = `https://i.ytimg.com/vi/${ytId}/${variant}`;
          break;
        }
      } catch {
        // Try next resolution
      }
    }

    res.json({
      provider: 'youtube',
      videoId: ytId,
      canonicalUrl: watchUrl,
      title,
      description: '',
      thumbnailUrl,
      embedUrl: `https://www.youtube-nocookie.com/embed/${ytId}?rel=0&playsinline=1&modestbranding=1`,
      isVertical: segments[0] === 'shorts',
    });
    return;
  }

  // Vimeo (including unlisted hash: vimeo.com/ID/HASH)
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const idIdx =
      host === 'player.vimeo.com' && segments[0] === 'video'
        ? 1
        : segments.findIndex((seg) => /^\d{5,15}$/.test(seg));
    const vimeoId = idIdx >= 0 ? segments[idIdx] : null;
    const hashParam =
      parsed.searchParams.get('h') ||
      (idIdx >= 0 && segments[idIdx + 1] && /^[a-f0-9]{6,20}$/i.test(segments[idIdx + 1])
        ? segments[idIdx + 1]
        : null);

    if (!vimeoId || !/^\d{5,15}$/.test(vimeoId)) {
      res.status(400).json({ error: 'Could not find a valid Vimeo video ID in that link.' });
      return;
    }

    const canonicalVimeo = hashParam
      ? `https://vimeo.com/${vimeoId}/${hashParam}`
      : `https://vimeo.com/${vimeoId}`;
    let title = '';
    let description = '';
    let thumbnailUrl = '';

    try {
      const oembedRes = await fetch(
        `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(canonicalVimeo)}`,
        { signal: AbortSignal.timeout(3500) }
      );
      if (oembedRes.ok) {
        const meta = (await oembedRes.json()) as {
          title?: string;
          description?: string;
          thumbnail_url?: string;
        };
        if (meta.title) title = meta.title;
        if (meta.description) description = meta.description.slice(0, 1500);
        if (meta.thumbnail_url) thumbnailUrl = meta.thumbnail_url;
      }
    } catch {
      // Ignore oEmbed failure
    }

    const hashQuery = hashParam ? `h=${encodeURIComponent(hashParam)}&` : '';
    res.json({
      provider: 'vimeo',
      videoId: vimeoId,
      canonicalUrl: canonicalVimeo,
      title,
      description,
      thumbnailUrl,
      embedUrl: `https://player.vimeo.com/video/${vimeoId}?${hashQuery}title=0&byline=0&portrait=0&dnt=1`,
    });
    return;
  }

  // Google Drive
  if (host === 'drive.google.com' || host === 'docs.google.com') {
    const fileMatch = parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]{10,})/);
    const gdriveId = fileMatch ? fileMatch[1] : parsed.searchParams.get('id');
    if (!gdriveId || !/^[a-zA-Z0-9_-]{10,}$/.test(gdriveId)) {
      res.status(400).json({ error: 'Could not find a valid Google Drive file ID in that link.' });
      return;
    }

    res.json({
      provider: 'gdrive',
      videoId: gdriveId,
      canonicalUrl: `https://drive.google.com/file/d/${gdriveId}/view`,
      title: '',
      description: '',
      thumbnailUrl: `https://drive.google.com/thumbnail?id=${gdriveId}&sz=w1280`,
      embedUrl: `https://drive.google.com/file/d/${gdriveId}/preview`,
    });
    return;
  }

  // Dailymotion
  if (host === 'dailymotion.com' || host === 'dai.ly') {
    const dmId =
      host === 'dai.ly'
        ? segments[0] || null
        : (() => {
            const idx = segments.findIndex((s) => s === 'video');
            return idx >= 0 && segments[idx + 1] ? segments[idx + 1].split('_')[0] : null;
          })();
    if (!dmId || !/^[a-zA-Z0-9]+$/.test(dmId)) {
      res.status(400).json({ error: 'Could not find a valid Dailymotion video ID.' });
      return;
    }

    let title = '';
    let thumbnailUrl = `https://www.dailymotion.com/thumbnail/video/${dmId}`;
    try {
      const oembedRes = await fetch(
        `https://www.dailymotion.com/services/oembed?url=${encodeURIComponent(
          `https://www.dailymotion.com/video/${dmId}`
        )}&format=json`,
        { signal: AbortSignal.timeout(3500) }
      );
      if (oembedRes.ok) {
        const meta = (await oembedRes.json()) as { title?: string; thumbnail_url?: string };
        if (meta.title) title = meta.title;
        if (meta.thumbnail_url) thumbnailUrl = meta.thumbnail_url;
      }
    } catch {
      // Keep fallback thumbnail
    }

    res.json({
      provider: 'dailymotion',
      videoId: dmId,
      canonicalUrl: `https://www.dailymotion.com/video/${dmId}`,
      title,
      description: '',
      thumbnailUrl,
      embedUrl: `https://www.dailymotion.com/embed/video/${dmId}?ui-start-screen-info=false&sharing-enable=false`,
    });
    return;
  }

  // Streamable
  if (host === 'streamable.com') {
    const candidate = segments[0] === 'e' ? segments[1] : segments[0];
    if (!candidate || !/^[a-zA-Z0-9]{4,16}$/.test(candidate)) {
      res.status(400).json({ error: 'Could not find a valid Streamable video ID.' });
      return;
    }

    let title = '';
    let thumbnailUrl = `https://cdn-cf-east.streamable.com/image/${candidate}.jpg`;
    try {
      const oembedRes = await fetch(
        `https://api.streamable.com/oembed.json?url=${encodeURIComponent(
          `https://streamable.com/${candidate}`
        )}`,
        { signal: AbortSignal.timeout(3500) }
      );
      if (oembedRes.ok) {
        const meta = (await oembedRes.json()) as { title?: string; thumbnail_url?: string };
        if (meta.title) title = meta.title;
        if (meta.thumbnail_url) thumbnailUrl = meta.thumbnail_url;
      }
    } catch {
      // Keep fallback thumbnail
    }

    res.json({
      provider: 'streamable',
      videoId: candidate,
      canonicalUrl: `https://streamable.com/${candidate}`,
      title,
      description: '',
      thumbnailUrl,
      embedUrl: `https://streamable.com/e/${candidate}`,
    });
    return;
  }

  // Loom & Wistia quick paths
  if (host === 'loom.com' || host.endsWith('wistia.com') || host.endsWith('wistia.net')) {
    const direct = buildPayloadForKnownProvider(parsed);
    if (direct) {
      let title = '';
      let description = '';
      let thumbnailUrl = '';
      try {
        const og = await fetchPublicOpenGraphMeta(parsed);
        title = og.title;
        description = og.description;
        thumbnailUrl = og.thumbnailUrl;
      } catch {
        // Ignore
      }
      res.json({
        provider: direct.provider || host,
        videoId: direct.videoId,
        canonicalUrl: direct.canonicalUrl,
        embedUrl: direct.embedUrl,
        title,
        description,
        thumbnailUrl,
      });
      return;
    }
  }

  // Dropbox
  if (host === 'dropbox.com' || host === 'dl.dropboxusercontent.com') {
    if (host === 'dropbox.com') {
      parsed.searchParams.delete('dl');
      parsed.searchParams.set('raw', '1');
    }
    res.json({
      provider: 'dropbox',
      canonicalUrl: parsed.toString(),
      streamUrl: parsed.toString(),
      title: '',
      description: '',
      thumbnailUrl: '',
    });
    return;
  }

  // Direct video files don't return HTML OpenGraph tags
  if (/\.(mp4|webm|mov|ogv|m4v)(\?.*)?$/i.test(parsed.pathname)) {
    res.json({
      provider: 'video',
      canonicalUrl: parsed.toString(),
      streamUrl: parsed.toString(),
      title: '',
      description: '',
      thumbnailUrl: '',
    });
    return;
  }

  // Instagram (including /share/... short links)
  if (host === 'instagram.com' || host === 'instagr.am') {
    try {
      let target = parsed;
      if (/^\/share\//i.test(parsed.pathname)) {
        target = await resolveSafeRedirects(parsed, 5);
      }
      const ig = buildPayloadForKnownProvider(target);
      let title = '';
      let description = '';
      let thumbnailUrl = '';
      let streamUrl = '';

      if (ig?.embedUrl) {
        try {
          const embedMeta = await fetchPublicOpenGraphMeta(new URL(ig.embedUrl));
          thumbnailUrl = embedMeta.thumbnailUrl;
          streamUrl = embedMeta.streamUrl;
          title = embedMeta.title;
          description = embedMeta.description;
        } catch {
          // Fallback silently
        }
      }
      if (!thumbnailUrl && !streamUrl) {
        try {
          const og = await fetchPublicOpenGraphMeta(target);
          thumbnailUrl = og.thumbnailUrl || thumbnailUrl;
          streamUrl = og.streamUrl || streamUrl;
          title = title || og.title;
          description = description || og.description;
        } catch {
          // Fallback silently
        }
      }

      res.json({
        provider: 'instagram',
        videoId: ig?.videoId,
        canonicalUrl: ig?.canonicalUrl || target.toString(),
        embedUrl: ig?.embedUrl,
        streamUrl: streamUrl || undefined,
        title,
        description,
        thumbnailUrl,
        isVertical: ig?.isVertical ?? true,
      });
      return;
    } catch (err: unknown) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Could not resolve Instagram video link.',
      });
      return;
    }
  }

  // Facebook (resolve fb.watch, /share/r/, /share/v/ redirects to canonical URL)
  if (host === 'facebook.com' || host === 'fb.watch') {
    try {
      const target =
        host === 'fb.watch' || /\/share\//i.test(parsed.pathname)
          ? await resolveSafeRedirects(parsed, 5)
          : parsed;
      const fb = buildPayloadForKnownProvider(target);
      let title = '';
      let description = '';
      let thumbnailUrl = '';
      let streamUrl = '';
      try {
        const og = await fetchPublicOpenGraphMeta(target);
        title = og.title;
        description = og.description;
        thumbnailUrl = og.thumbnailUrl;
        streamUrl = og.streamUrl;
      } catch {
        // Keep embed URL
      }

      res.json({
        provider: 'facebook',
        canonicalUrl: fb?.canonicalUrl || target.toString(),
        embedUrl: fb?.embedUrl || `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(target.toString())}&show_text=false&t=0`,
        streamUrl: streamUrl || undefined,
        title,
        description,
        thumbnailUrl,
        isVertical: fb?.isVertical ?? false,
      });
      return;
    } catch (err: unknown) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Could not resolve Facebook video link.',
      });
      return;
    }
  }

  // TikTok (resolve vm.tiktok.com, vt.tiktok.com, /t/... short links + oEmbed thumbnail)
  if (host === 'tiktok.com' || host === 'vm.tiktok.com' || host === 'vt.tiktok.com') {
    try {
      const target =
        host === 'vm.tiktok.com' || host === 'vt.tiktok.com' || /^\/t\//i.test(parsed.pathname)
          ? await resolveSafeRedirects(parsed, 5)
          : parsed;
      const tk = buildPayloadForKnownProvider(target);
      let title = '';
      let thumbnailUrl = '';
      try {
        const oembedRes = await fetch(
          `https://www.tiktok.com/oembed?url=${encodeURIComponent(target.toString())}`,
          { signal: AbortSignal.timeout(3500) }
        );
        if (oembedRes.ok) {
          const meta = (await oembedRes.json()) as {
            title?: string;
            thumbnail_url?: string;
            embed_product_id?: string;
          };
          if (meta.title) title = meta.title.slice(0, 160);
          if (meta.thumbnail_url) thumbnailUrl = meta.thumbnail_url;
        }
      } catch {
        // Ignore oEmbed failure
      }

      res.json({
        provider: 'tiktok',
        videoId: tk?.videoId,
        canonicalUrl: tk?.canonicalUrl || target.toString(),
        embedUrl: tk?.embedUrl,
        title,
        description: '',
        thumbnailUrl,
        isVertical: true,
      });
      return;
    } catch (err: unknown) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Could not resolve TikTok video link.',
      });
      return;
    }
  }

  // Generic SSRF-safe redirect + OpenGraph + og:video / twitter:player lookup
  try {
    const meta = await fetchPublicOpenGraphMeta(parsed);
    const knownAfterRedirect = buildPayloadForKnownProvider(meta.finalUrl);
    res.json({
      provider: knownAfterRedirect?.provider || host,
      videoId: knownAfterRedirect?.videoId,
      canonicalUrl: knownAfterRedirect?.canonicalUrl || meta.canonicalUrl || meta.finalUrl.toString(),
      embedUrl: knownAfterRedirect?.embedUrl || meta.embedUrl || undefined,
      streamUrl: meta.streamUrl || undefined,
      title: meta.title,
      description: meta.description,
      thumbnailUrl: meta.thumbnailUrl || knownAfterRedirect?.thumbnailUrl || '',
      isVertical: knownAfterRedirect?.isVertical,
    });
  } catch (err: unknown) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Could not fetch metadata from that video URL.',
    });
  }
});

// Runtime SEO & Google Analytics Config
const ANALYTICS_CONFIG_PATH = path.resolve(__dirname, '.lighthouse-analytics.json');

function readGaMeasurementId(): string {
  const fromEnv = (process.env.GA_MEASUREMENT_ID || process.env.VITE_GA_MEASUREMENT_ID || '').trim();
  if (fromEnv) return fromEnv;
  try {
    if (fs.existsSync(ANALYTICS_CONFIG_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(ANALYTICS_CONFIG_PATH, 'utf8')) as { gaMeasurementId?: string };
      return (parsed.gaMeasurementId || '').trim();
    }
  } catch {
    // Ignore file read issues
  }
  return '';
}

app.get('/api/health', (_req: Request, res: Response) => {
  const fb = readFirebaseStorageTarget();
  res.json({
    ok: true,
    status: 'ready',
    storage: fb.projectId ? 'firestore' : 'local',
  });
});

app.get('/api/public-config', (_req: Request, res: Response) => {
  res.json({
    gaMeasurementId: readGaMeasurementId(),
    persistentUploads: Boolean(process.env.UPLOADS_DIR?.trim()),
  });
});

// Server-side daily Scripture generator using Gemini (cached once per calendar date)
interface CachedDailyVerse {
  id: string;
  reference: string;
  text: string;
  reflection: string;
  chapterSummary: string;
  scheduledDate: string;
  isToday: boolean;
}

const DAILY_VERSE_CACHE_PATH = process.env.UPLOADS_DIR?.trim()
  ? path.resolve(process.env.UPLOADS_DIR.trim(), '.lighthouse-daily-verses.json')
  : path.resolve(__dirname, '.lighthouse-daily-verses.json');

let geminiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    const err = new Error('GEMINI_API_KEY is not configured on the server.');
    (err as Error & { statusCode?: number }).statusCode = 503;
    throw err;
  }
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return geminiClient;
}

function readDailyVerseCache(): Record<string, CachedDailyVerse> {
  try {
    if (!fs.existsSync(DAILY_VERSE_CACHE_PATH)) return {};
    const parsed = JSON.parse(fs.readFileSync(DAILY_VERSE_CACHE_PATH, 'utf8')) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, CachedDailyVerse>;
  } catch {
    return {};
  }
}

function writeDailyVerseCache(cache: Record<string, CachedDailyVerse>): void {
  try {
    const keys = Object.keys(cache).sort().slice(-120);
    const trimmed: Record<string, CachedDailyVerse> = {};
    for (const k of keys) {
      trimmed[k] = cache[k];
    }
    fs.mkdirSync(path.dirname(DAILY_VERSE_CACHE_PATH), { recursive: true });
    fs.writeFileSync(DAILY_VERSE_CACHE_PATH, JSON.stringify(trimmed, null, 2), 'utf8');
  } catch {
    // Non-fatal cache write error
  }
}

async function generateDailyVerseWithGemini(
  dateKey: string,
  avoidRefs: string[]
): Promise<CachedDailyVerse> {
  const ai = getGeminiClient();
  const avoidClause = avoidRefs.length
    ? ` Do not repeat any of these recently used passages: ${avoidRefs.slice(-30).join(', ')}.`
    : '';

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: `Choose one encouraging, authentic Bible verse for the date ${dateKey} using accurate public-domain World English Bible (WEB) or King James Version (KJV) wording.${avoidClause} Return only valid JSON with reference, text, reflection, and chapterSummary.`,
    system_instruction:
      'You are a careful Christian devotional editor. Always quote Scripture faithfully without adding commentary inside the verse text. Write warm, clear, concise reflections (2 sentences) and brief historical or biblical chapter context summaries (1 to 2 sentences).',
    generation_config: { thinking_level: 'low' },
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          reference: {
            type: 'string',
            description: 'Bible book, chapter, and verse(s), e.g. Psalm 27:1',
          },
          text: {
            type: 'string',
            description: 'Accurate public-domain Bible verse text (WEB or KJV) with no quotation marks.',
          },
          reflection: {
            type: 'string',
            description: 'Warm, encouraging 2-sentence devotional reflection.',
          },
          chapterSummary: {
            type: 'string',
            description: 'Concise 1-2 sentence summary of the surrounding Bible chapter.',
          },
        },
        required: ['reference', 'text', 'reflection', 'chapterSummary'],
      },
    },
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('Daily verse generator returned an empty response.');
  }

  const parsed = JSON.parse(rawText) as Partial<CachedDailyVerse>;
  const reference = typeof parsed.reference === 'string' ? parsed.reference.trim().slice(0, 100) : '';
  const text = typeof parsed.text === 'string' ? parsed.text.trim().replace(/^["“]|["”]$/g, '').slice(0, 1000) : '';
  const reflection = typeof parsed.reflection === 'string' ? parsed.reflection.trim().slice(0, 2000) : '';
  const chapterSummary = typeof parsed.chapterSummary === 'string' ? parsed.chapterSummary.trim().slice(0, 1000) : '';

  if (reference.length < 2 || text.length < 5 || reflection.length < 5) {
    throw new Error('Generated verse did not match expected format.');
  }

  return {
    id: `daily-ai-${dateKey}`,
    reference,
    text,
    reflection,
    chapterSummary,
    scheduledDate: dateKey,
    isToday: true,
  };
}

const inFlightDailyVerses = new Map<string, Promise<CachedDailyVerse>>();
let lastManualGenerateAt = 0;

function normalizeDateKey(raw: unknown): string {
  if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
    return raw.trim();
  }
  return new Date().toISOString().slice(0, 10);
}

app.get('/api/daily-verse', async (req: Request, res: Response) => {
  const dateKey = normalizeDateKey(req.query.date);
  const cache = readDailyVerseCache();
  if (cache[dateKey]) {
    res.json({ verse: cache[dateKey], source: 'cache' });
    return;
  }

  if (!(process.env.GEMINI_API_KEY || '').trim()) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured on the server.',
    });
    return;
  }

  try {
    let pending = inFlightDailyVerses.get(dateKey);
    if (!pending) {
      const avoidRefs = Object.values(cache)
        .map((v) => v.reference)
        .filter(Boolean);
      pending = generateDailyVerseWithGemini(dateKey, avoidRefs)
        .then((verse) => {
          const latest = readDailyVerseCache();
          latest[dateKey] = verse;
          writeDailyVerseCache(latest);
          return verse;
        })
        .finally(() => {
          inFlightDailyVerses.delete(dateKey);
        });
      inFlightDailyVerses.set(dateKey, pending);
    }

    const verse = await pending;
    res.json({ verse, source: 'gemini' });
  } catch (err: unknown) {
    const status = (err as { statusCode?: number }).statusCode || 502;
    res.status(status).json({
      error: err instanceof Error ? err.message : 'Unable to generate today’s Scripture right now.',
    });
  }
});

app.post('/api/daily-verse/generate', async (req: Request, res: Response) => {
  const now = Date.now();
  if (now - lastManualGenerateAt < 4000) {
    res.status(429).json({ error: 'Please wait a few seconds before generating another verse.' });
    return;
  }
  lastManualGenerateAt = now;

  const dateKey = normalizeDateKey(req.body?.date);
  const cache = readDailyVerseCache();
  const avoidRefs = [
    ...Object.values(cache).map((v) => v.reference),
    ...(typeof req.body?.excludeReference === 'string' && req.body.excludeReference.trim()
      ? [req.body.excludeReference.trim()]
      : []),
  ].filter(Boolean);

  try {
    const verse = await generateDailyVerseWithGemini(dateKey, avoidRefs);
    if (req.body?.saveForDate) {
      cache[dateKey] = verse;
      writeDailyVerseCache(cache);
    }
    res.json({ verse, source: 'gemini' });
  } catch (err: unknown) {
    const status = (err as { statusCode?: number }).statusCode || 502;
    res.status(status).json({
      error: err instanceof Error ? err.message : 'Unable to generate a verse right now.',
    });
  }
});

const CMS_STATE_PATH = process.env.UPLOADS_DIR?.trim()
  ? path.resolve(process.env.UPLOADS_DIR.trim(), '.lighthouse-cms.json')
  : path.resolve(__dirname, '.lighthouse-cms.json');

function sendMediaUrlResponse(res: Response, storedUrl: string, cacheControl: string): boolean {
  const dataMatch = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/i.exec(storedUrl);
  if (dataMatch) {
    const mimeType = dataMatch[1].toLowerCase();
    const buffer = Buffer.from(dataMatch[2], 'base64');
    res.status(200).type(mimeType).set('Cache-Control', cacheControl).send(buffer);
    return true;
  }
  if (storedUrl.startsWith('/') || storedUrl.startsWith('https://') || storedUrl.startsWith('http://')) {
    res.set('Cache-Control', cacheControl);
    res.redirect(302, storedUrl);
    return true;
  }
  return false;
}

type FirestoreRestValue = {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  nullValue?: null;
  timestampValue?: string;
  arrayValue?: { values?: FirestoreRestValue[] };
  mapValue?: { fields?: Record<string, FirestoreRestValue> };
};

function decodeFirestoreValue(value: FirestoreRestValue | undefined): unknown {
  if (!value) return undefined;
  if ('stringValue' in value) return value.stringValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return value.doubleValue;
  if ('booleanValue' in value) return value.booleanValue;
  if ('timestampValue' in value) return value.timestampValue;
  if ('nullValue' in value) return null;
  if ('arrayValue' in value) {
    return (value.arrayValue?.values ?? []).map((v) => decodeFirestoreValue(v));
  }
  if ('mapValue' in value) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value.mapValue?.fields ?? {})) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

function decodeFirestoreDoc(doc: { name?: string; fields?: Record<string, FirestoreRestValue> }): Record<string, unknown> {
  const id = (doc.name || '').split('/').pop() || '';
  const data: Record<string, unknown> = { id };
  for (const [k, v] of Object.entries(doc.fields ?? {})) {
    data[k] = decodeFirestoreValue(v);
  }
  return data;
}

type PublicArchivePayload = {
  articles: Record<string, unknown>[];
  categories: Record<string, unknown>[];
  bibleStudies: Record<string, unknown>[];
  dailyVerses: Record<string, unknown>[];
  prayers: Record<string, unknown>[];
  videos: Record<string, unknown>[];
  communities: Record<string, unknown>[];
  questions: Record<string, unknown>[];
  comments: Record<string, unknown>[];
  settings: Record<string, unknown>[];
  engagement: Record<string, unknown>[];
};

let cachedPublicArchive: { fetchedAt: number; payload: PublicArchivePayload } | null = null;
let inFlightPublicArchive: Promise<PublicArchivePayload> | null = null;
const PUBLIC_ARCHIVE_TTL_MS = 15_000;

async function fetchPublicFirestoreCollection(
  runQueryUrl: string,
  structuredQuery: Record<string, unknown>
): Promise<Record<string, unknown>[]> {
  const res = await fetch(runQueryUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ structuredQuery }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    throw new Error(`Firestore REST HTTP ${res.status}`);
  }
  const rows = (await res.json()) as Array<{
    document?: { name?: string; fields?: Record<string, FirestoreRestValue> };
  }>;
  if (!Array.isArray(rows)) return [];
  return rows.filter((r) => Boolean(r?.document)).map((r) => decodeFirestoreDoc(r.document!));
}

// Public read-only archive endpoint backed directly by Firestore REST (enforces Firestore security rules; zero Admin SDK)
app.get('/api/public-archive', async (req: Request, res: Response) => {
  const forceFresh = req.query.fresh === '1';
  const { projectId, databaseId } = readFirebaseStorageTarget();
  if (!projectId) {
    res.status(503).json({ error: 'Firestore project is not configured.' });
    return;
  }

  if (!forceFresh && cachedPublicArchive && Date.now() - cachedPublicArchive.fetchedAt < PUBLIC_ARCHIVE_TTL_MS) {
    res.set('Cache-Control', 'public, max-age=15');
    res.json({ ok: true, data: cachedPublicArchive.payload, cached: true });
    return;
  }

  try {
    if (!inFlightPublicArchive || forceFresh) {
      const runQueryUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId || '(default)')}/documents:runQuery`;

      inFlightPublicArchive = Promise.all([
        fetchPublicFirestoreCollection(runQueryUrl, {
          from: [{ collectionId: 'articles' }],
          where: { fieldFilter: { field: { fieldPath: 'status' }, op: 'EQUAL', value: { stringValue: 'published' } } },
          limit: 100,
        }),
        fetchPublicFirestoreCollection(runQueryUrl, { from: [{ collectionId: 'categories' }], limit: 25 }),
        fetchPublicFirestoreCollection(runQueryUrl, { from: [{ collectionId: 'bibleStudies' }], limit: 60 }),
        fetchPublicFirestoreCollection(runQueryUrl, { from: [{ collectionId: 'dailyVerses' }], limit: 30 }),
        fetchPublicFirestoreCollection(runQueryUrl, { from: [{ collectionId: 'prayers' }], limit: 50 }),
        fetchPublicFirestoreCollection(runQueryUrl, {
          from: [{ collectionId: 'videos' }],
          where: { fieldFilter: { field: { fieldPath: 'published' }, op: 'EQUAL', value: { booleanValue: true } } },
          limit: 50,
        }),
        fetchPublicFirestoreCollection(runQueryUrl, { from: [{ collectionId: 'communities' }], limit: 20 }),
        fetchPublicFirestoreCollection(runQueryUrl, {
          from: [{ collectionId: 'questions' }],
          where: { fieldFilter: { field: { fieldPath: 'status' }, op: 'EQUAL', value: { stringValue: 'answered' } } },
          limit: 60,
        }),
        fetchPublicFirestoreCollection(runQueryUrl, {
          from: [{ collectionId: 'comments' }],
          where: { fieldFilter: { field: { fieldPath: 'status' }, op: 'EQUAL', value: { stringValue: 'approved' } } },
          limit: 250,
        }),
        fetchPublicFirestoreCollection(runQueryUrl, { from: [{ collectionId: 'settings' }], limit: 5 }),
        fetchPublicFirestoreCollection(runQueryUrl, { from: [{ collectionId: 'engagement' }], limit: 300 }).catch(() => []),
      ])
        .then(
          ([
            articles,
            categories,
            bibleStudies,
            dailyVerses,
            prayers,
            videos,
            communities,
            questions,
            comments,
            settings,
            engagement,
          ]) => {
            const payload: PublicArchivePayload = {
              articles,
              categories,
              bibleStudies,
              dailyVerses,
              prayers,
              videos,
              communities,
              questions,
              comments,
              settings,
              engagement,
            };
            cachedPublicArchive = { fetchedAt: Date.now(), payload };
            return payload;
          }
        )
        .finally(() => {
          inFlightPublicArchive = null;
        });
    }

    const payload = await inFlightPublicArchive;
    res.set('Cache-Control', 'public, max-age=15');
    res.json({ ok: true, data: payload, cached: false });
  } catch (error) {
    res.status(503).json({
      error: error instanceof Error ? error.message : 'Unable to reach Firestore archive right now.',
    });
  }
});

// Serve Firestore-stored (or server-CMS-cached) media images via /api/media-image/:id
app.get('/api/media-image/:id', async (req: Request, res: Response) => {
  const rawId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(rawId)) {
    res.status(400).json({ error: 'Invalid media ID.' });
    return;
  }

  const { projectId, databaseId } = readFirebaseStorageTarget();
  if (projectId) {
    const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId || '(default)')}/documents/media/${encodeURIComponent(rawId)}`;
    try {
      const fsRes = await fetch(docUrl, { signal: AbortSignal.timeout(5000) });
      if (fsRes.ok) {
        const docJson = (await fsRes.json()) as {
          fields?: { url?: { stringValue?: string } };
        };
        const storedUrl = docJson.fields?.url?.stringValue?.trim() || '';
        if (storedUrl && sendMediaUrlResponse(res, storedUrl, 'public, max-age=31536000, immutable')) {
          return;
        }
      }
    } catch {
      // Fall through to local CMS cache lookup
    }
  }

  try {
    if (fs.existsSync(CMS_STATE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(CMS_STATE_PATH, 'utf8')) as {
        media?: Array<{ id?: string; url?: string }>;
      };
      const localMatch = Array.isArray(parsed.media)
        ? parsed.media.find((item) => item?.id === rawId && typeof item.url === 'string' && item.url.trim())
        : undefined;
      if (localMatch?.url && sendMediaUrlResponse(res, localMatch.url.trim(), 'public, max-age=86400')) {
        return;
      }
    }
  } catch {
    // Ignore local CMS file read errors
  }

  // Graceful editorial fallback for orphaned legacy media references so UI never shows 404 images
  res.set('Cache-Control', 'no-store');
  res.redirect(302, '/src/assets/images/desert_dawn_coast_1797574248182.jpg');
});

app.get('/api/cms-state', (_req: Request, res: Response) => {
  try {
    if (!fs.existsSync(CMS_STATE_PATH)) {
      res.json({ ok: true, state: null });
      return;
    }
    const raw = fs.readFileSync(CMS_STATE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    res.json({ ok: true, state: parsed });
  } catch {
    res.json({ ok: true, state: null });
  }
});

app.post(
  '/api/admin/cms-state',
  requireAdminAuth,
  express.json({ limit: '25mb' }),
  (req: Request, res: Response) => {
    const incomingState = req.body?.state;
    const mediaUpsert = req.body?.mediaUpsert;
    const mediaDeleteId = typeof req.body?.mediaDeleteId === 'string' ? req.body.mediaDeleteId : '';
    if (!incomingState || typeof incomingState !== 'object' || Array.isArray(incomingState)) {
      res.status(400).json({ error: 'Invalid CMS state payload.' });
      return;
    }
    try {
      let existingState: Record<string, unknown> = {};
      if (fs.existsSync(CMS_STATE_PATH)) {
        try {
          const parsed = JSON.parse(fs.readFileSync(CMS_STATE_PATH, 'utf8'));
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            existingState = parsed as Record<string, unknown>;
          }
        } catch {
          existingState = {};
        }
      }

      const nextState: Record<string, unknown> = {
        ...existingState,
        ...(incomingState as Record<string, unknown>),
        initialized: true,
        updatedAt:
          typeof (incomingState as { updatedAt?: unknown }).updatedAt === 'string'
            ? (incomingState as { updatedAt: string }).updatedAt
            : new Date().toISOString(),
      };

      if (mediaUpsert && typeof mediaUpsert === 'object' && !Array.isArray(mediaUpsert)) {
        const asset = mediaUpsert as { id?: unknown };
        if (typeof asset.id === 'string' && asset.id) {
          const currentMedia = Array.isArray(nextState.media) ? (nextState.media as Array<{ id?: string }>) : [];
          nextState.media = [asset, ...currentMedia.filter((m) => m?.id !== asset.id)];
        }
      }

      if (mediaDeleteId) {
        const currentMedia = Array.isArray(nextState.media) ? (nextState.media as Array<{ id?: string }>) : [];
        nextState.media = currentMedia.filter((m) => m?.id !== mediaDeleteId);
      }

      fs.mkdirSync(path.dirname(CMS_STATE_PATH), { recursive: true });
      const tmpPath = `${CMS_STATE_PATH}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(nextState), 'utf8');
      fs.renameSync(tmpPath, CMS_STATE_PATH);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Unable to save CMS state.' });
    }
  }
);

app.post('/api/admin/analytics-config', requireAdminAuth, (req: Request, res: Response) => {
  const raw = typeof req.body?.gaMeasurementId === 'string' ? req.body.gaMeasurementId.trim() : '';
  if (raw && !/^(G|GT)-[A-Z0-9]{4,20}$/i.test(raw) && !/^UA-\d{4,10}-\d{1,4}$/i.test(raw)) {
    res.status(400).json({ error: 'Enter a valid Google Analytics ID (e.g. G-XXXXXXXXXX).' });
    return;
  }
  try {
    fs.writeFileSync(ANALYTICS_CONFIG_PATH, JSON.stringify({ gaMeasurementId: raw }, null, 2), 'utf8');
    res.json({ ok: true, gaMeasurementId: raw });
  } catch {
    res.status(500).json({ error: 'Unable to save analytics setting.' });
  }
});

// Search Engine Robots & Dynamic Sitemap
app.get('/robots.txt', (req: Request, res: Response) => {
  const siteBase =
    (process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL' ? process.env.APP_URL : '') ||
    `${req.protocol}://${req.get('host') || 'www.lighthousekeyes.com'}`;
  const normalizedBase = siteBase.replace(/\/+$/, '');
  res.type('text/plain').send(
    [
      'User-agent: *',
      'Allow: /',
      'Disallow: /admin',
      'Disallow: /api/',
      '',
      `Sitemap: ${normalizedBase}/sitemap.xml`,
    ].join('\n')
  );
});

app.get('/sitemap.xml', (req: Request, res: Response) => {
  const siteBase =
    (process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL' ? process.env.APP_URL : '') ||
    `${req.protocol}://${req.get('host') || 'www.lighthousekeyes.com'}`;
  const base = siteBase.replace(/\/+$/, '');
  const today = new Date().toISOString().slice(0, 10);

  const staticPaths = [
    '',
    '/#/about',
    '/#/articles',
    '/#/bible-study',
    '/#/daily-verse',
    '/#/prayers',
    '/#/videos',
    '/#/communities',
    '/#/contact',
    '/#/category/inspirational',
    '/#/category/wisdom',
    '/#/category/healing',
    '/#/category/society',
    '/#/category/faith',
    '/#/category/poetic-psalms',
    '/#/category/questions',
  ];

  const urls = staticPaths
    .map(
      (p) =>
        `  <url>\n    <loc>${base}${p || '/'}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>${p === '' ? '1.0' : '0.8'}</priority>\n  </url>`
    )
    .join('\n');

  res
    .type('application/xml')
    .send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`);
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use('/api', (_req, res) => {
      res.status(404).json({ error: 'API endpoint not found.' });
    });
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Lighthouse Keyes server listening on port ${port}`);
  });
}

startServer();
