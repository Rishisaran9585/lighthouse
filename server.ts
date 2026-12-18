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
