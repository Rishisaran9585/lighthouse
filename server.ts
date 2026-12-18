import crypto from 'node:crypto';
import fs from 'node:fs';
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
app.use(express.json({ limit: '2mb' }));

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

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// Admin Authentication & Bootstrap Routes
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

// Server-Side Gemini API: Craft Photorealistic Image Prompt & Generate Photo
app.post('/api/admin/craft-image-prompt', requireAdminAuth, async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
    return;
  }

  const title = typeof req.body?.title === 'string' ? req.body.title.slice(0, 180) : '';
  const category = typeof req.body?.category === 'string' ? req.body.category.slice(0, 80) : 'Inspirational';
  const excerpt = typeof req.body?.excerpt === 'string' ? req.body.excerpt.slice(0, 600) : '';

  if (!title) {
    res.status(400).json({ error: 'Article title is required.' });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: `Write one rich, photorealistic editorial photography prompt for a Christian article titled "${title}" in category "${category}". Summary: "${excerpt}". Maintain visual harmony with Lighthouse Keyes: natural sunlit desert sand (#D8C19B), warm limestone (#E9E0CE), deep ocean blue (#163B59), and open sky blue (#78A9C5), incorporating authentic landscapes, open Bibles, coastal lighthouses, or subtle weathered stone columns where appropriate. Strictly forbid text, logos, cartoons, vector art, or illustrations. Output only the photography prompt sentence(s).`,
      store: false,
    });
    res.json({ prompt: interaction.output_text?.trim() || '' });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to craft image prompt.';
    res.status(502).json({ error: message });
  }
});

app.post('/api/admin/generate-image', requireAdminAuth, async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
    return;
  }

  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim().slice(0, 1000) : '';
  const aspectRatio = typeof req.body?.aspectRatio === 'string' ? req.body.aspectRatio : '4:3';
  const allowedRatios = new Set(['1:1', '3:4', '4:3', '16:9', '3:2']);
  const safeRatio = allowedRatios.has(aspectRatio) ? aspectRatio : '4:3';

  if (!prompt) {
    res.status(400).json({ error: 'Please provide an image prompt.' });
    return;
  }

  const photographicPrompt = `${prompt} Photorealistic editorial photograph in natural coastal-desert sunlight matching warm limestone, desert sand, deep ocean blue, and clear sky blue tones, Leica 35mm photography, realistic shadows and authentic textures. Strictly no text, no typography, no logos, no vector art, no cartoon style, no flat illustration.`;

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-3.1-flash-lite-image',
      input: photographicPrompt,
      response_format: {
        type: 'image',
        aspect_ratio: safeRatio as '1:1' | '3:4' | '4:3' | '16:9' | '3:2',
      },
      store: false,
    });

    const img = interaction.output_image;
    if (!img?.data) {
      res.status(502).json({ error: 'No image data returned by Gemini.' });
      return;
    }

    const mimeType = img.mime_type || 'image/jpeg';
    res.json({
      dataUrl: `data:${mimeType};base64,${img.data}`,
      mimeType,
      promptUsed: photographicPrompt,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Image generation request failed.';
    res.status(502).json({ error: message });
  }
});

app.post('/api/admin/seo-assist', requireAdminAuth, async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
    return;
  }
  const title = typeof req.body?.title === 'string' ? req.body.title.slice(0, 180) : '';
  const excerpt = typeof req.body?.excerpt === 'string' ? req.body.excerpt.slice(0, 600) : '';
  if (!title) {
    res.status(400).json({ error: 'Article title is required.' });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: `Given the Christian editorial article titled "${title}" (${excerpt}), suggest a concise SEO title (max 60 chars) and meta description (max 155 chars).`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            seoTitle: { type: 'string' },
            seoDescription: { type: 'string' },
          },
          required: ['seoTitle', 'seoDescription'],
        },
      },
    });
    const parsed = JSON.parse(interaction.output_text || '{}');
    res.json(parsed);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'SEO assistant failed.';
    res.status(502).json({ error: message });
  }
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

// Public allowlisted video metadata & thumbnail resolver (YouTube & Vimeo oEmbed only)
app.get('/api/video-metadata', async (req: Request, res: Response) => {
  const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  if (!rawUrl) {
    res.status(400).json({ error: 'Missing video url parameter.' });
    return;
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.startsWith('http') ? rawUrl : `https://${rawUrl}`);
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

    // Prefer crisp HD thumbnail if available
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
    let thumbnailUrl = '';

    try {
      const oembedRes = await fetch(
        `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(canonicalVimeo)}`,
        { signal: AbortSignal.timeout(3500) }
      );
      if (oembedRes.ok) {
        const meta = (await oembedRes.json()) as { title?: string; thumbnail_url?: string };
        if (meta.title) title = meta.title;
        if (meta.thumbnail_url) thumbnailUrl = meta.thumbnail_url;
      }
    } catch {
      // Ignore oEmbed failure
    }

    res.json({
      provider: 'vimeo',
      videoId: vimeoId,
      title,
      thumbnailUrl,
      embedUrl: `https://player.vimeo.com/video/${vimeoId}`,
    });
    return;
  }

  res.status(400).json({ error: 'Automatic thumbnail fetch supports YouTube and Vimeo links.' });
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

// Serve Firestore-stored media images via short /api/media-image/:id URLs
app.get('/api/media-image/:id', async (req: Request, res: Response) => {
  const rawId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(rawId)) {
    res.status(400).json({ error: 'Invalid media ID.' });
    return;
  }

  const { projectId, databaseId } = readFirebaseStorageTarget();
  if (!projectId) {
    res.status(404).json({ error: 'Firebase storage is not configured.' });
    return;
  }

  const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId || '(default)')}/documents/media/${encodeURIComponent(rawId)}`;

  try {
    const fsRes = await fetch(docUrl, { signal: AbortSignal.timeout(5000) });
    if (!fsRes.ok) {
      res.status(404).json({ error: 'Media item not found.' });
      return;
    }
    const docJson = (await fsRes.json()) as {
      fields?: { url?: { stringValue?: string } };
    };
    const storedUrl = docJson.fields?.url?.stringValue?.trim() || '';
    if (!storedUrl) {
      res.status(404).json({ error: 'Media URL is empty.' });
      return;
    }

    const dataMatch = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/i.exec(storedUrl);
    if (dataMatch) {
      const mimeType = dataMatch[1].toLowerCase();
      const buffer = Buffer.from(dataMatch[2], 'base64');
      res
        .status(200)
        .type(mimeType)
        .set('Cache-Control', 'public, max-age=31536000, immutable')
        .send(buffer);
      return;
    }

    if (storedUrl.startsWith('/') || storedUrl.startsWith('https://') || storedUrl.startsWith('http://')) {
      res.redirect(302, storedUrl);
      return;
    }

    res.status(404).json({ error: 'Unsupported media URL format.' });
  } catch {
    res.status(502).json({ error: 'Unable to fetch media from Firestore.' });
  }
});

const CMS_STATE_PATH = process.env.UPLOADS_DIR?.trim()
  ? path.resolve(process.env.UPLOADS_DIR.trim(), '.lighthouse-cms.json')
  : path.resolve(__dirname, '.lighthouse-cms.json');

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
  express.json({ limit: '10mb' }),
  (req: Request, res: Response) => {
    const state = req.body?.state;
    if (!state || typeof state !== 'object' || Array.isArray(state)) {
      res.status(400).json({ error: 'Invalid CMS state payload.' });
      return;
    }
    try {
      fs.mkdirSync(path.dirname(CMS_STATE_PATH), { recursive: true });
      fs.writeFileSync(CMS_STATE_PATH, JSON.stringify(state), 'utf8');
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
