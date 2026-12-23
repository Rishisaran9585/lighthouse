import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';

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

async function fetchPublicOpenGraphMeta(initialUrl: URL): Promise<{
  title: string;
  description: string;
  thumbnailUrl: string;
}> {
  let current = initialUrl;
  const maxRedirects = 3;

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    await assertPublicHttpsUrl(current);
    const response = await fetch(current.toString(), {
      method: 'GET',
      redirect: 'manual',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; LighthouseKeyesBot/1.0)',
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1',
      },
      signal: AbortSignal.timeout(4000),
    });

    if (response.status >= 300 && response.status < 400) {
      const loc = response.headers.get('location');
      if (!loc || hop === maxRedirects) {
        return { title: '', description: '', thumbnailUrl: '' };
      }
      current = new URL(loc, current);
      continue;
    }

    if (!response.ok) {
      return { title: '', description: '', thumbnailUrl: '' };
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('text/html') && !contentType.includes('application/xhtml+xml')) {
      return { title: '', description: '', thumbnailUrl: '' };
    }

    const reader = response.body?.getReader();
    if (!reader) {
      return { title: '', description: '', thumbnailUrl: '' };
    }

    const maxBytes = 256 * 1024;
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
    const thumbnailUrl = extractSafeThumbUrl(rawThumb, current);

    return { title, description, thumbnailUrl };
  }

  return { title: '', description: '', thumbnailUrl: '' };
}

// Public video metadata & thumbnail resolver (YouTube, Vimeo, Google Drive, Dailymotion, Streamable, and safe HTTPS OpenGraph fallback)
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

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const segments = parsed.pathname.split('/').filter(Boolean);

  // YouTube
  if (
    host === 'youtu.be' ||
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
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
      title,
      description: '',
      thumbnailUrl,
      embedUrl: `https://www.youtube.com/embed/${ytId}`,
    });
    return;
  }

  // Vimeo
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const vimeoId =
      host === 'player.vimeo.com' && segments[0] === 'video'
        ? segments[1]
        : [...segments].reverse().find((seg) => /^\d{5,15}$/.test(seg));

    if (!vimeoId || !/^\d{5,15}$/.test(vimeoId)) {
      res.status(400).json({ error: 'Could not find a valid Vimeo video ID in that link.' });
      return;
    }

    const canonicalVimeo = `https://vimeo.com/${vimeoId}`;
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

    res.json({
      provider: 'vimeo',
      videoId: vimeoId,
      title,
      description,
      thumbnailUrl,
      embedUrl: `https://player.vimeo.com/video/${vimeoId}`,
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
      title,
      description: '',
      thumbnailUrl,
      embedUrl: `https://www.dailymotion.com/embed/video/${dmId}`,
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
      title,
      description: '',
      thumbnailUrl,
      embedUrl: `https://streamable.com/e/${candidate}`,
    });
    return;
  }

  // Direct video files don't return HTML OpenGraph tags
  if (/\.(mp4|webm|mov|ogv|m4v)(\?.*)?$/i.test(parsed.pathname)) {
    res.json({
      provider: 'video',
      title: '',
      description: '',
      thumbnailUrl: '',
    });
    return;
  }

  // Generic SSRF-safe OpenGraph metadata lookup (Instagram, Facebook, TikTok, etc.)
  try {
    const meta = await fetchPublicOpenGraphMeta(parsed);
    res.json({
      provider: host,
      title: meta.title,
      description: meta.description,
      thumbnailUrl: meta.thumbnailUrl,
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
