import React, { useEffect, useMemo, useState } from 'react';
import {
  BookMarked,
  BookOpen,
  Camera,
  Check,
  CheckCircle2,
  Database,
  ExternalLink,
  Eye,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  Loader2,
  Lock,
  LogOut,
  MessageSquare,
  Play,
  Plus,
  RefreshCw,
  Settings as SettingsIcon,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Video as VideoIcon,
  X,
} from 'lucide-react';
import {
  AppRoute,
  ArticleRecord,
  BibleBookStudy,
  CategoryName,
  CategoryRecord,
  DailyVerseRecord,
  MediaRecord,
  PHOTOS,
  PrayerRecord,
  SiteSettingsRecord,
  VideoRecord,
} from '../data/lighthouseData';
import { usePlatform } from '../context/PlatformContext';
import { BrandWordmark } from '../components/BrandWordmark';
import { RichArticleContent, RichArticleEditor } from '../components/RichArticleEditor';
import { VideoPlayerModal } from '../components/VideoPlayerModal';
import { VideoThumbnail } from '../components/VideoThumbnail';
import {
  extractPlainTextFromContent,
  extractSubheadingsFromContent,
  normalizeArticleHtml,
} from '../lib/articleContent';
import {
  getInstantThumbnailFromVideoUrl,
  isDirectVideoFileUrl,
  isValidHttpVideoUrl,
  resolveVideoPlayback,
} from '../lib/videoUtils';
import { readCompressedImageDataUrl as readCompressedGalleryImageDataUrl } from '../lib/imageUtils';
import { ADMIN_OWNER_EMAIL, auth } from '../lib/firebase';

interface AdminPortalProps {
  onNavigate: (route: AppRoute, param?: string) => void;
}

type AdminTab =
  | 'dashboard'
  | 'articles'
  | 'bible-study'
  | 'daily-word'
  | 'videos'
  | 'prayers-cats'
  | 'gallery'
  | 'media'
  | 'moderation'
  | 'settings';

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

async function compressDataUrlForFirestore(dataUrl: string, maxChars = 280000): Promise<string> {
  if (dataUrl.length <= maxChars && dataUrl.startsWith('data:image/jpeg')) {
    return dataUrl;
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      let width = img.naturalWidth || 1200;
      let height = img.naturalHeight || 900;
      const maxDim = 1280;
      if (width > maxDim || height > maxDim) {
        const scale = maxDim / Math.max(width, height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context unavailable'));
        return;
      }

      let output = '';
      for (let pass = 0; pass < 4; pass++) {
        canvas.width = Math.max(120, width);
        canvas.height = Math.max(120, height);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        let quality = 0.84;
        output = canvas.toDataURL('image/jpeg', quality);
        while (output.length > maxChars && quality > 0.35) {
          quality -= 0.1;
          output = canvas.toDataURL('image/jpeg', quality);
        }
        if (output.length <= maxChars) {
          break;
        }
        width = Math.round(width * 0.72);
        height = Math.round(height * 0.72);
      }
      resolve(output);
    };
    img.onerror = () => reject(new Error('Unable to load image for compression'));
    img.src = dataUrl;
  });
}

function isVideoMediaUrl(url: string): boolean {
  return isDirectVideoFileUrl(url);
}

export function AdminPortalPage({ onNavigate }: AdminPortalProps) {
  const {
    isFirebaseAdmin,
    adminToken,
    isAdminSession,
    setAdminToken,
    signInAdminWithGoogle,
    signOutAll,
    articles,
    categories,
    bibleStudies,
    dailyVerses,
    todayVerse,
    todayVerseSource,
    setAutoDailyVerse,
    prayers,
    videos,
    questions,
    comments,
    media,
    settings,
    contactMessages,
    firestoreSeeded,
    ensureMediaLoaded,
    seedArchiveToFirestore,
    saveArticle,
    deleteArticle,
    saveCategory,
    saveBibleStudy,
    deleteBibleStudy,
    saveDailyVerse,
    deleteDailyVerse,
    savePrayer,
    deletePrayer,
    saveVideo,
    deleteVideo,
    moderateComment,
    answerQuestion,
    addMediaAsset,
    deleteMediaAsset,
    saveSettings,
  } = usePlatform();

  // Auth status state
  const [requiresSetup, setRequiresSetup] = useState<boolean | null>(null);
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);

  // CMS Navigation & Feedback
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [toast, setToast] = useState<string>('');
  const [seeding, setSeeding] = useState(false);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Article / Blog Editor State
  const [editingArticle, setEditingArticle] = useState<ArticleRecord | null>(null);
  const [previewArticleMode, setPreviewArticleMode] = useState(false);

  // Bible Study Editor State
  const [editingStudy, setEditingStudy] = useState<BibleBookStudy | null>(null);

  // Media Library & Upload State
  const [mediaLinkUrl, setMediaLinkUrl] = useState('');
  const [mediaLinkTitle, setMediaLinkTitle] = useState('');
  const [mediaLinkAlt, setMediaLinkAlt] = useState('');
  const [mediaSearch, setMediaSearch] = useState('');
  const [uploadingTarget, setUploadingTarget] = useState<
    null | 'article-img' | 'category-img' | 'media-img' | 'gallery-img'
  >(null);

  // Gallery Manager State
  const [galleryTitle, setGalleryTitle] = useState('');
  const [galleryUrl, setGalleryUrl] = useState('');
  const [galleryFile, setGalleryFile] = useState<File | null>(null);
  const [galleryPreviewUrl, setGalleryPreviewUrl] = useState('');
  const [gallerySearch, setGallerySearch] = useState('');

  // Categories, Daily Word & Prayers State
  const [editingCategory, setEditingCategory] = useState<CategoryRecord | null>(null);
  const [generatingVerse, setGeneratingVerse] = useState(false);
  const [newVerse, setNewVerse] = useState<DailyVerseRecord>({
    id: `verse-${Date.now()}`,
    reference: '',
    text: '',
    reflection: '',
    chapterSummary: '',
    scheduledDate: new Date().toISOString().slice(0, 10),
    isToday: true,
  });
  const [newPrayer, setNewPrayer] = useState<PrayerRecord>({
    id: `prayer-${Date.now()}`,
    title: '',
    category: 'Morning Prayers',
    scriptureRef: '',
    body: '',
    featured: false,
  });

  // Video Editor State
  const [editingVideo, setEditingVideo] = useState<VideoRecord | null>(null);
  const [fetchingVideoMeta, setFetchingVideoMeta] = useState(false);
  const [previewVideoModal, setPreviewVideoModal] = useState<VideoRecord | null>(null);
  const lastFetchedVideoUrlRef = React.useRef<string>('');

  // Question Answering State
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});

  // Settings, Google Analytics & Password State
  const [settingsForm, setSettingsForm] = useState<SiteSettingsRecord>(settings);
  const [newAdminPass, setNewAdminPass] = useState('');
  const [passNotice, setPassNotice] = useState('');
  const [gaMeasurementId, setGaMeasurementId] = useState<string>(() => {
    try {
      return localStorage.getItem('lh_ga_measurement_id') || '';
    } catch {
      return '';
    }
  });
  const [gaNotice, setGaNotice] = useState('');

  useEffect(() => {
    setSettingsForm(settings);
  }, [settings]);

  useEffect(() => {
    void ensureMediaLoaded();
  }, [ensureMediaLoaded]);

  useEffect(() => {
    let active = true;
    fetch('/api/public-config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { gaMeasurementId?: string } | null) => {
        if (active && data?.gaMeasurementId) {
          setGaMeasurementId(data.gaMeasurementId);
        }
      })
      .catch(() => {
        // Keep stored value
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/admin/status')
      .then((res) => res.json())
      .then((data: { requiresSetup?: boolean }) => {
        if (active) setRequiresSetup(Boolean(data.requiresSetup));
      })
      .catch(() => {
        if (active) setRequiresSetup(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!adminToken) return;
    let active = true;
    fetch('/api/admin/verify', {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
      .then((res) => {
        if (active && res.status === 401) {
          setAdminToken(null);
          setAuthError('Your admin passcode session expired after a server restart. Please sign in again.');
        }
      })
      .catch(() => {
        // Ignore transient offline error
      });
    return () => {
      active = false;
    };
  }, [adminToken, setAdminToken]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  };

  const parseJsonSafe = async <T,>(res: Response): Promise<T | null> => {
    const text = await res.text();
    if (!text) return null;
    try {
      return JSON.parse(text) as T;
    } catch {
      return null;
    }
  };

  const handleBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (password.length < 8) {
      setAuthError('Please choose a password of at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setAuthError('Passwords do not match.');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await fetch('/api/admin/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      if (res.status === 502 || res.status === 503 || res.status === 504) {
        setAuthError('The server is waking up or restarting. Please wait a few seconds and try again.');
        return;
      }
      const data = await parseJsonSafe<{ token?: string; error?: string }>(res);
      if (!res.ok || !data?.token) {
        setAuthError(data?.error || 'Could not initialize admin passcode.');
        return;
      }
      setAdminToken(data.token);
      setRequiresSetup(false);
      setPassword('');
      setConfirmPassword('');
    } catch {
      setAuthError('Network error initializing admin account. Please check your connection and try again.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleAdminPasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    try {
      let res: Response | null = null;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        res = await fetch('/api/admin/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password }),
        });
        if (res.status !== 502 && res.status !== 503 && res.status !== 504) {
          break;
        }
        if (attempt === 0) {
          await new Promise((resolve) => setTimeout(resolve, 1500));
        }
      }
      if (!res || res.status === 502 || res.status === 503 || res.status === 504) {
        setAuthError('The server is waking up or restarting. Please wait a few seconds and try signing in again.');
        return;
      }
      const data = await parseJsonSafe<{ token?: string; error?: string }>(res);
      if (!res.ok || !data?.token) {
        setAuthError(data?.error || 'Invalid admin credentials.');
        return;
      }
      setAdminToken(data.token);
      setPassword('');
    } catch {
      setAuthError('Unable to reach authentication server. Please wait a moment and try again.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogleOwnerLogin = async () => {
    setAuthError('');
    setGoogleBusy(true);
    try {
      await signInAdminWithGoogle();
      const signedEmail = auth.currentUser?.email?.toLowerCase() || '';
      if (signedEmail && signedEmail !== ADMIN_OWNER_EMAIL.toLowerCase()) {
        const msg = `Signed in as ${signedEmail}, which is not the owner account (${ADMIN_OWNER_EMAIL}). Please choose the owner Google account.`;
        setAuthError(msg);
        showToast(msg);
      } else {
        showToast('Signed in with Google Owner — changes now save to Firestore for all visitors.');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      if (msg.includes('popup-closed-by-user')) {
        return;
      }
      if (msg.includes('unauthorized-domain')) {
        const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
        const guidance = `Add "${host}" to Firebase Console -> Authentication -> Settings -> Authorized domains to enable Owner Firestore sync here.`;
        setAuthError(guidance);
        showToast(guidance);
        return;
      }
      setAuthError(msg);
      showToast(msg);
    } finally {
      setGoogleBusy(false);
    }
  };

  const filteredMedia = useMemo(() => {
    const q = mediaSearch.trim().toLowerCase();
    if (!q) return media;
    return media.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        m.folder.toLowerCase().includes(q) ||
        m.altText.toLowerCase().includes(q)
    );
  }, [media, mediaSearch]);

  const galleryMedia = useMemo(() => {
    return media
      .filter((m) => m.folder === 'Gallery' && !isVideoMediaUrl(m.url))
      .slice()
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }, [media]);

  const filteredGalleryMedia = useMemo(() => {
    const q = gallerySearch.trim().toLowerCase();
    if (!q) return galleryMedia;
    return galleryMedia.filter(
      (m) => m.title.toLowerCase().includes(q) || m.altText.toLowerCase().includes(q)
    );
  }, [galleryMedia, gallerySearch]);

  useEffect(() => {
    return () => {
      if (galleryPreviewUrl) {
        URL.revokeObjectURL(galleryPreviewUrl);
      }
    };
  }, [galleryPreviewUrl]);

  const resetGalleryForm = () => {
    setGalleryTitle('');
    setGalleryUrl('');
    setGalleryFile(null);
    if (galleryPreviewUrl) {
      URL.revokeObjectURL(galleryPreviewUrl);
      setGalleryPreviewUrl('');
    }
  };

  const handleGalleryFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please select a valid image file.');
      return;
    }
    if (galleryPreviewUrl) {
      URL.revokeObjectURL(galleryPreviewUrl);
    }
    setGalleryFile(file);
    setGalleryPreviewUrl(URL.createObjectURL(file));
    setGalleryUrl('');
    if (!galleryTitle.trim()) {
      const cleaned = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
      setGalleryTitle(cleaned);
    }
  };

  const handlePublishGalleryImage = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = galleryTitle.trim();
    const cleanLink = galleryUrl.trim();
    if (!cleanTitle) {
      showToast('Please enter a title for the gallery image.');
      return;
    }
    if (!galleryFile && !cleanLink) {
      showToast('Please upload an image file or paste an image link.');
      return;
    }
    setUploadingTarget('gallery-img');
    try {
      const mediaId = `media-gallery-${Date.now()}`;
      const finalUrl = galleryFile
        ? await readCompressedGalleryImageDataUrl(galleryFile)
        : cleanLink;
      await addMediaAsset({
        id: mediaId,
        title: cleanTitle.slice(0, 140),
        altText: cleanTitle.slice(0, 300),
        folder: 'Gallery',
        url: finalUrl,
        source: galleryFile ? 'uploaded' : 'editorial',
        createdAt: new Date().toISOString(),
      });
      resetGalleryForm();
      showToast('Image published to the Gallery page.');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to upload gallery image.');
    } finally {
      setUploadingTarget(null);
    }
  };

  const isAutoReplaceableThumb = (thumbUrl: string) =>
    !thumbUrl ||
    thumbUrl === PHOTOS.heroLighthouse ||
    thumbUrl.includes('ytimg.com/vi/') ||
    thumbUrl.includes('vimeocdn.com/') ||
    thumbUrl.includes('drive.google.com/thumbnail') ||
    thumbUrl.includes('dailymotion.com/thumbnail') ||
    thumbUrl.includes('streamable.com/image/');

  const fetchVideoMetadataFromUrl = async (
    rawUrl: string,
    options?: { silent?: boolean; forceThumb?: boolean }
  ): Promise<{ title?: string; description?: string; thumbnailUrl?: string }> => {
    const trimmed = rawUrl.trim();
    if (!trimmed) return {};

    const instantThumb = getInstantThumbnailFromVideoUrl(trimmed);
    if (instantThumb) {
      setEditingVideo((prev) => {
        if (!prev || prev.videoUrl.trim() !== trimmed) return prev;
        const shouldSetThumb = options?.forceThumb || isAutoReplaceableThumb(prev.thumbnailUrl);
        return shouldSetThumb ? { ...prev, thumbnailUrl: instantThumb } : prev;
      });
    }

    if (!isValidHttpVideoUrl(trimmed)) {
      if (!options?.silent) {
        showToast('Enter a valid video URL starting with https:// to fetch its thumbnail.');
      }
      return instantThumb ? { thumbnailUrl: instantThumb } : {};
    }

    lastFetchedVideoUrlRef.current = trimmed;
    setFetchingVideoMeta(true);
    try {
      const res = await fetch(`/api/video-metadata?url=${encodeURIComponent(trimmed)}`);
      const data = (await res.json()) as {
        title?: string;
        description?: string;
        thumbnailUrl?: string;
        error?: string;
      };
      if (!res.ok) {
        if (!options?.silent) {
          showToast(data.error || 'Could not fetch thumbnail from URL.');
        }
        return instantThumb ? { thumbnailUrl: instantThumb } : {};
      }
      const nextThumb = data.thumbnailUrl || instantThumb || '';
      setEditingVideo((prev) => {
        if (!prev || prev.videoUrl.trim() !== trimmed) return prev;
        const shouldUpdateThumb =
          Boolean(nextThumb) &&
          (options?.forceThumb || isAutoReplaceableThumb(prev.thumbnailUrl));
        const shouldUpdateTitle = Boolean(data.title) && !prev.title.trim();
        const shouldUpdateDesc = Boolean(data.description) && !prev.description.trim();
        return {
          ...prev,
          thumbnailUrl: shouldUpdateThumb ? nextThumb : prev.thumbnailUrl,
          title: shouldUpdateTitle && data.title ? data.title : prev.title,
          description: shouldUpdateDesc && data.description ? data.description : prev.description,
        };
      });
      if (!options?.silent) {
        showToast(
          nextThumb
            ? 'Video thumbnail fetched automatically from URL.'
            : 'No preview image was exposed by that link, so a default cover will be used.'
        );
      }
      return {
        title: data.title,
        description: data.description,
        thumbnailUrl: nextThumb,
      };
    } catch {
      if (!options?.silent) {
        showToast('Could not fetch remote video details.');
      }
      return instantThumb ? { thumbnailUrl: instantThumb } : {};
    } finally {
      setFetchingVideoMeta(false);
    }
  };

  useEffect(() => {
    const rawUrl = editingVideo?.videoUrl.trim() || '';
    if (!rawUrl || rawUrl === lastFetchedVideoUrlRef.current) return;
    if (!isValidHttpVideoUrl(rawUrl)) return;

    const timer = window.setTimeout(() => {
      void fetchVideoMetadataFromUrl(rawUrl, { silent: true, forceThumb: true });
    }, 450);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingVideo?.videoUrl]);

  // --- ADMIN LOGIN PAGE AT /admin ---
  if (!isAdminSession) {
    return (
      <div className="relative bg-[#163B59] text-white min-h-screen flex items-center justify-center px-6 py-16 overflow-hidden">
        <img
          src={PHOTOS.heroLighthouse}
          alt="Lighthouse in desert earth overlooking open sea"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-20"
        />
        <div
          className="pointer-events-none absolute inset-4 sm:inset-8 border border-[#D8C19B]/20 rounded-2xl"
          aria-hidden="true"
        />
        <div className="relative z-10 max-w-md w-full bg-[#12314A]/95 border border-[#B69A62]/65 ring-1 ring-inset ring-[#D8C19B]/25 rounded-2xl p-8 sm:p-10 space-y-6 shadow-[0_26px_70px_rgba(8,22,35,0.55)] backdrop-blur-md">
          <div className="space-y-2.5 text-center">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[#D8C19B]/15 text-[#D8C19B] mx-auto border border-[#B69A62]/50">
              <Lock className="w-5 h-5" />
            </div>
            <p className="text-sm text-[#D8C19B] flex items-center justify-center gap-2">
              <BrandWordmark className="text-2xl text-white" />
              <span className="text-[#B69A62]">·</span>
              <span className="font-engraved text-[11px] uppercase tracking-[0.18em]">Admin Portal</span>
            </p>
            <h1 className="font-serif font-semibold text-3xl text-white">
              Owner Sign In
            </h1>
            <p className="text-xs text-[#DCE7F0] leading-relaxed">
              Sign in with your verified Google owner account ({ADMIN_OWNER_EMAIL}) so every article and update saves permanently to Firestore for all visitors on every browser.
            </p>
          </div>

          <div className="space-y-3">
            <button
              type="button"
              disabled={googleBusy}
              onClick={() => void handleGoogleOwnerLogin()}
              className="cursor-pointer w-full py-3.5 px-4 rounded-full bg-[#D8C19B] text-[#163B59] text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#E9E0CE] transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2.5 shadow-sm"
            >
              {googleBusy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#163B59"
                    d="M21.35 11.1h-9.18v2.73h5.51c-.24 1.29-.97 2.38-2.06 3.11v2.58h3.33c1.95-1.8 3.07-4.45 3.07-7.61 0-.55-.05-1.08-.14-1.59z"
                  />
                  <path
                    fill="#163B59"
                    fillOpacity="0.82"
                    d="M12.17 21c2.78 0 5.12-.92 6.82-2.49l-3.33-2.58c-.92.62-2.1.99-3.49.99-2.68 0-4.96-1.81-5.77-4.25H2.96v2.67A10.28 10.28 0 0 0 12.17 21z"
                  />
                  <path
                    fill="#163B59"
                    fillOpacity="0.65"
                    d="M6.4 12.67a6.17 6.17 0 0 1 0-3.94V6.06H2.96a10.28 10.28 0 0 0 0 9.28l3.44-2.67z"
                  />
                  <path
                    fill="#163B59"
                    fillOpacity="0.9"
                    d="M12.17 5.68c1.51 0 2.87.52 3.94 1.54l2.95-2.95C17.28 2.61 14.95 1.6 12.17 1.6A10.28 10.28 0 0 0 2.96 6.06l3.44 2.67c.81-2.44 3.09-3.05 5.77-3.05z"
                  />
                </svg>
              )}
              <span>{googleBusy ? 'Signing In...' : 'Sign In with Google (Owner)'}</span>
            </button>
          </div>

          {authError && (
            <p className="text-xs text-red-200 text-center bg-red-950/70 border border-red-400/30 rounded-xl px-3 py-2" role="alert">
              {authError}
            </p>
          )}

          <details className="pt-3 border-t border-white/15 group">
            <summary className="cursor-pointer text-[11px] text-[#A8C6DA] hover:text-white text-center select-none list-none">
              Legacy local passcode access (temporary only)
            </summary>
            <div className="pt-4 space-y-3">
              <p className="text-[11px] text-[#DCE7F0]/80 text-center leading-relaxed">
                Passcode login only saves to temporary storage and will not sync new articles to other browsers. Use Google Sign-In above for permanent publishing.
              </p>
              {requiresSetup ? (
                <form onSubmit={handleBootstrap} className="space-y-3">
                  <div>
                    <label className="block font-engraved text-[10px] uppercase tracking-[0.16em] text-[#E9E0CE] mb-1.5">
                      New Admin Passcode (min 8 chars)
                    </label>
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl bg-[#0F273B] border border-[#B69A62]/45 text-sm text-white focus:outline-none focus:border-[#D8C19B]"
                      placeholder="Enter strong passcode"
                    />
                  </div>
                  <div>
                    <label className="block font-engraved text-[10px] uppercase tracking-[0.16em] text-[#E9E0CE] mb-1.5">
                      Confirm Passcode
                    </label>
                    <input
                      type="password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl bg-[#0F273B] border border-[#B69A62]/45 text-sm text-white focus:outline-none focus:border-[#D8C19B]"
                      placeholder="Re-enter passcode"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={authBusy}
                    className="w-full py-2.5 rounded-full border border-[#B69A62]/60 text-[#E9E0CE] text-xs font-medium uppercase tracking-[0.14em] hover:bg-white/10 transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2"
                  >
                    {authBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{authBusy ? 'Initializing...' : 'Initialize Passcode'}</span>
                  </button>
                </form>
              ) : (
                <form onSubmit={handleAdminPasswordLogin} className="space-y-3">
                  <div>
                    <label className="block font-engraved text-[10px] uppercase tracking-[0.16em] text-[#E9E0CE] mb-1.5">
                      Username
                    </label>
                    <input
                      type="text"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl bg-[#0F273B] border border-[#B69A62]/45 text-sm text-white focus:outline-none focus:border-[#D8C19B]"
                    />
                  </div>
                  <div>
                    <label className="block font-engraved text-[10px] uppercase tracking-[0.16em] text-[#E9E0CE] mb-1.5">
                      Passcode
                    </label>
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl bg-[#0F273B] border border-[#B69A62]/45 text-sm text-white focus:outline-none focus:border-[#D8C19B]"
                      placeholder="Enter admin passcode"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={authBusy}
                    className="w-full py-2.5 rounded-full border border-[#B69A62]/60 text-[#E9E0CE] text-xs font-medium uppercase tracking-[0.14em] hover:bg-white/10 transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2"
                  >
                    {authBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{authBusy ? 'Signing In...' : 'Sign In with Passcode'}</span>
                  </button>
                </form>
              )}
            </div>
          </details>

          <div className="pt-2 text-center">
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="text-xs text-[#A8C6DA] hover:text-white underline underline-offset-4"
            >
              Return to Website
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- AUTHENTICATED ADMIN PANEL ---
  const pendingComments = comments.filter((c) => c.status === 'pending');
  const pendingQuestions = questions.filter((q) => q.status === 'pending');

  const startNewArticle = () => {
    setPreviewArticleMode(false);
    setEditingArticle({
      id: `art-${Date.now()}`,
      title: '',
      slug: '',
      excerpt: '',
      content: '<h2>Opening Reflection</h2><p>Begin writing your article or paste formatted text here...</p>',
      category: 'Inspirational',
      author: '',
      publishedDate: new Date().toISOString().slice(0, 10),
      readTime: '3 min read',
      imageUrl: PHOTOS.inspirational,
      scriptureRefs: [],
      subheadings: [],
      isOriginal: false,
      featured: false,
      status: 'published',
      views: 0,
      updatedAt: new Date().toISOString(),
    });
    setActiveTab('articles');
  };

  const handleSaveArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingArticle) return;
    setSaveError(null);

    const cleanTitle = editingArticle.title.trim();
    if (cleanTitle.length < 2) {
      const msg = 'Please enter an article title (at least 2 characters).';
      setSaveError(msg);
      showToast(msg);
      return;
    }

    const plainBody = extractPlainTextFromContent(editingArticle.content);
    if (plainBody.length < 5 || editingArticle.content.trim().length < 10) {
      const msg = 'Please enter article content (at least 10 characters).';
      setSaveError(msg);
      showToast(msg);
      return;
    }

    const rawSlug = slugify(editingArticle.slug.trim() || cleanTitle);
    const cleanSlug = (rawSlug.length >= 2 ? rawSlug : `article-${Date.now().toString().slice(-6)}`).slice(0, 180);

    const rawExcerpt = editingArticle.excerpt.trim();
    const derivedExcerpt =
      rawExcerpt.length >= 5
        ? rawExcerpt
        : plainBody.length >= 5
          ? plainBody.slice(0, 220)
          : 'Editorial reflection from Lighthouse Keyes.';
    const cleanExcerpt = derivedExcerpt.slice(0, 600);

    const cleanAuthor = editingArticle.author.trim().slice(0, 100);

    const rawReadTime = editingArticle.readTime.trim();
    const cleanReadTime = (rawReadTime.length >= 2 ? rawReadTime : '3 min read').slice(0, 40);

    const cleanDate =
      editingArticle.publishedDate.trim().length >= 4
        ? editingArticle.publishedDate.trim().slice(0, 40)
        : new Date().toISOString().slice(0, 10);

    let cleanImageUrl = editingArticle.imageUrl.trim();
    if (cleanImageUrl.startsWith('data:') || cleanImageUrl.length > 1500) {
      const matchedMedia = media.find((m) => m.url === cleanImageUrl);
      if (matchedMedia) {
        cleanImageUrl = `/api/media-image/${matchedMedia.id}`;
      } else {
        cleanImageUrl = PHOTOS.inspirational;
      }
    }

    const normalizedContent = normalizeArticleHtml(editingArticle.content).slice(0, 200000);
    const extractedSubheadings = extractSubheadingsFromContent(normalizedContent);

    setSavingKey('article');
    try {
      await saveArticle({
        ...editingArticle,
        title: cleanTitle.slice(0, 180),
        slug: cleanSlug,
        excerpt: cleanExcerpt,
        content: normalizedContent,
        author: cleanAuthor,
        readTime: cleanReadTime,
        publishedDate: cleanDate,
        imageUrl: cleanImageUrl,
        scriptureRefs: editingArticle.scriptureRefs.slice(0, 20),
        subheadings: extractedSubheadings,
      });
      setSaveError(null);
      setEditingArticle(null);
      showToast('Article published and saved.');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to save article. Check permissions.';
      setSaveError(msg);
      showToast(msg);
    } finally {
      setSavingKey(null);
    }
  };

  const handleSaveStudy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudy || !editingStudy.title.trim()) return;
    setSaveError(null);
    setSavingKey('study');
    try {
      await saveBibleStudy(editingStudy);
      setEditingStudy(null);
      showToast('Bible Study guide saved.');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to save Bible study.';
      setSaveError(msg);
      showToast(msg);
    } finally {
      setSavingKey(null);
    }
  };

  const readCompressedImageDataUrl = (file: File): Promise<string> =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = async () => {
        if (typeof reader.result !== 'string') {
          reject(new Error('Invalid image file.'));
          return;
        }
        try {
          const compressed = await compressDataUrlForFirestore(reader.result, 280000);
          resolve(compressed);
        } catch (err) {
          reject(err);
        }
      };
      reader.onerror = () => reject(new Error('Could not read image file.'));
      reader.readAsDataURL(file);
    });

  const uploadAndPersistImage = async (
    file: File,
    meta: { title: string; altText: string }
  ): Promise<string> => {
    const mediaId = `media-up-${Date.now()}`;
    const rawTitle = meta.title.trim();
    const rawAlt = meta.altText.trim();
    const safeTitle = (rawTitle.length >= 2 ? rawTitle : 'Editorial Photo').slice(0, 140);
    const safeAlt = (rawAlt.length >= 2 ? rawAlt : safeTitle).slice(0, 300);

    const compressedDataUrl = await readCompressedImageDataUrl(file);
    await addMediaAsset({
      id: mediaId,
      title: safeTitle,
      altText: safeAlt,
      folder: isFirebaseAdmin ? 'Firestore Uploads' : 'Uploads',
      url: compressedDataUrl,
      source: 'uploaded',
      createdAt: new Date().toISOString(),
    });
    return `/api/media-image/${mediaId}`;
  };

  const handleSaveImageLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUrl = mediaLinkUrl.trim();
    if (!cleanUrl) return;
    const rawTitle = mediaLinkTitle.trim();
    const rawAlt = mediaLinkAlt.trim();
    const safeTitle = (rawTitle.length >= 2 ? rawTitle : 'Editorial Image').slice(0, 140);
    const safeAlt = (rawAlt.length >= 2 ? rawAlt : safeTitle).slice(0, 300);

    setSavingKey('image-link');
    try {
      await addMediaAsset({
        id: `media-link-${Date.now()}`,
        title: safeTitle,
        altText: safeAlt,
        folder: 'External Links',
        url: cleanUrl,
        source: 'editorial',
        createdAt: new Date().toISOString(),
      });
      setMediaLinkUrl('');
      setMediaLinkTitle('');
      setMediaLinkAlt('');
      showToast('Image link added to Media Library.');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not save image link.');
    } finally {
      setSavingKey(null);
    }
  };

  const handleArticleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !editingArticle) return;
    setUploadingTarget('article-img');
    try {
      const resolvedUrl = await uploadAndPersistImage(file, {
        title: file.name.replace(/\.[^/.]+$/, '') || 'Article Cover',
        altText: editingArticle.title || file.name.replace(/\.[^/.]+$/, ''),
      });
      setEditingArticle({ ...editingArticle, imageUrl: resolvedUrl });
      showToast(isFirebaseAdmin ? 'Article photo saved to Firestore.' : 'Article photo uploaded.');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not upload photo.');
    } finally {
      setUploadingTarget(null);
    }
  };

  const startNewVideo = (prefill?: Partial<VideoRecord>) => {
    lastFetchedVideoUrlRef.current = '';
    setActiveTab('videos');
    setEditingVideo({
      id: `vid-${Date.now()}`,
      title: '',
      description: '',
      category: 'Christian Reflections',
      videoUrl: '',
      thumbnailUrl: '',
      duration: '',
      publishedDate: new Date().toISOString().slice(0, 10),
      featured: false,
      published: true,
      ...prefill,
    });
  };

  const handleCategoryImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !editingCategory) return;
    setUploadingTarget('category-img');
    try {
      const resolvedUrl = await uploadAndPersistImage(file, {
        title: file.name.replace(/\.[^/.]+$/, '') || editingCategory.name,
        altText: editingCategory.name,
      });
      setEditingCategory({ ...editingCategory, imageUrl: resolvedUrl });
      showToast(isFirebaseAdmin ? 'Category image saved to Firestore.' : 'Category image uploaded.');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not upload category image.');
    } finally {
      setUploadingTarget(null);
    }
  };

  const handleUploadImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingTarget('media-img');
    try {
      await uploadAndPersistImage(file, {
        title: file.name.replace(/\.[^/.]+$/, '') || 'Uploaded Photo',
        altText: file.name.replace(/\.[^/.]+$/, '') || 'Uploaded Photo',
      });
      showToast(isFirebaseAdmin ? 'Photo saved to Firestore Media Library.' : 'Photo uploaded to Media Library.');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not process uploaded image.');
    } finally {
      setUploadingTarget(null);
    }
  };

  const handleSyncSeed = async () => {
    setSeeding(true);
    try {
      await seedArchiveToFirestore();
      showToast('Archive synced to Firestore.');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Sign in with Google Owner to sync Firestore.');
    } finally {
      setSeeding(false);
    }
  };

  const handleSaveVerse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newVerse.reference.trim() || !newVerse.text.trim()) return;
    setSavingKey('verse');
    try {
      await saveDailyVerse({ ...newVerse, id: `verse-${Date.now()}` });
      setNewVerse({
        id: `verse-${Date.now()}`,
        reference: '',
        text: '',
        reflection: '',
        chapterSummary: '',
        scheduledDate: new Date().toISOString().slice(0, 10),
        isToday: true,
      });
      showToast('Daily Word published.');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to save daily word.');
    } finally {
      setSavingKey(null);
    }
  };

  const handleSavePrayer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPrayer.title.trim() || !newPrayer.body.trim()) return;
    setSavingKey('prayer');
    try {
      await savePrayer({ ...newPrayer, id: `prayer-${Date.now()}` });
      setNewPrayer({
        id: `prayer-${Date.now()}`,
        title: '',
        category: 'Morning Prayers',
        scriptureRef: '',
        body: '',
        featured: false,
      });
      showToast('Prayer published.');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to save prayer.');
    } finally {
      setSavingKey(null);
    }
  };

  const handleSaveVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingVideo) return;
    const cleanUrl = editingVideo.videoUrl.trim();
    if (!cleanUrl || !isValidHttpVideoUrl(cleanUrl)) {
      showToast('Please enter a valid video URL (starting with https://).');
      return;
    }
    setSavingKey('video');
    try {
      let thumb = editingVideo.thumbnailUrl.trim();
      let title = editingVideo.title.trim();
      let description = editingVideo.description.trim();

      if (!thumb || thumb === PHOTOS.heroLighthouse) {
        const instantThumb = getInstantThumbnailFromVideoUrl(cleanUrl);
        if (instantThumb) {
          thumb = instantThumb;
        }
        const fetched = await fetchVideoMetadataFromUrl(cleanUrl, { silent: true, forceThumb: true });
        if (fetched.thumbnailUrl) thumb = fetched.thumbnailUrl;
        if (!title && fetched.title) title = fetched.title.trim();
        if (!description && fetched.description) description = fetched.description.trim();
      }

      await saveVideo({
        ...editingVideo,
        videoUrl: cleanUrl,
        title: title.slice(0, 160),
        description: description.slice(0, 1500),
        thumbnailUrl: thumb,
        duration: editingVideo.duration.trim().slice(0, 30),
      });
      setEditingVideo(null);
      showToast('Video saved.');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to save video.');
    } finally {
      setSavingKey(null);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingKey('settings');
    try {
      await saveSettings(settingsForm);
      showToast('Website settings updated.');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSavingKey(null);
    }
  };

  const handleChangeAdminPass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setPassNotice('');
    setSavingKey('passcode');
    try {
      const res = await fetch('/api/admin/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ newPassword: newAdminPass }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setPassNotice(data.error || 'Could not update passcode.');
        return;
      }
      setNewAdminPass('');
      setPassNotice('Admin passcode updated.');
    } catch {
      setPassNotice('Could not update passcode.');
    } finally {
      setSavingKey(null);
    }
  };

  const handleSaveAnalyticsId = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = gaMeasurementId.trim();
    if (cleaned && !/^(G|GT)-[A-Z0-9]{4,20}$/i.test(cleaned) && !/^UA-\d{4,10}-\d{1,4}$/i.test(cleaned)) {
      setGaNotice('Enter a valid Measurement ID (e.g. G-XXXXXXXXXX).');
      return;
    }
    setGaNotice('');
    setSavingKey('analytics');
    try {
      try {
        localStorage.setItem('lh_ga_measurement_id', cleaned);
      } catch {
        // Ignore storage limits
      }
      window.dispatchEvent(new CustomEvent('lk-ga-updated', { detail: cleaned }));

      if (adminToken) {
        const res = await fetch('/api/admin/analytics-config', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({ gaMeasurementId: cleaned }),
        });
        const data = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok) {
          setGaNotice(data.error || 'Saved locally, but server sync failed.');
          return;
        }
      }
      setGaNotice(cleaned ? `Google Analytics (${cleaned}) is active.` : 'Google Analytics disabled.');
      showToast('Google Analytics setting saved.');
    } finally {
      setSavingKey(null);
    }
  };

  const tabs: { id: AdminTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'dashboard', label: 'Overview', icon: <Layers className="w-4 h-4" /> },
    { id: 'articles', label: 'Articles & Blogs', icon: <FileText className="w-4 h-4" />, badge: articles.length },
    { id: 'bible-study', label: 'Bible Study', icon: <BookMarked className="w-4 h-4" />, badge: bibleStudies.length },
    { id: 'daily-word', label: 'Daily Word', icon: <Sun className="w-4 h-4" />, badge: dailyVerses.length },
    { id: 'videos', label: 'Videos', icon: <VideoIcon className="w-4 h-4" />, badge: videos.length },
    { id: 'prayers-cats', label: 'Prayers & Categories', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'gallery', label: 'Gallery', icon: <Camera className="w-4 h-4" />, badge: galleryMedia.length },
    { id: 'media', label: 'Media Library', icon: <ImageIcon className="w-4 h-4" />, badge: media.length },
    {
      id: 'moderation',
      label: 'Moderation & Inbox',
      icon: <MessageSquare className="w-4 h-4" />,
      badge: pendingComments.length + pendingQuestions.length,
    },
    { id: 'settings', label: 'Settings & Security', icon: <SettingsIcon className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen w-full bg-[#FBF9F4] lk-aura-surface text-[#163B59]">
      {/* Top CMS Studio Header */}
      <header className="sticky top-0 z-40 w-full bg-[#163B59] text-white border-b border-[#B69A62]/55 shadow-[0_6px_24px_rgba(12,35,54,0.16)]">
        <div className="h-[2px] w-full lk-brass-hairline" aria-hidden="true" />
        <div className="w-full px-4 sm:px-6 lg:px-14 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <span className="flex items-baseline gap-2 whitespace-nowrap">
              <BrandWordmark className="text-xl sm:text-[26px] leading-none text-white" />
              <span className="font-serif italic text-base sm:text-lg text-[#D8C19B]">Studio</span>
            </span>
            <span className="hidden md:inline font-engraved text-[10px] uppercase tracking-[0.16em] text-[#A8C6DA] whitespace-nowrap">
              {isFirebaseAdmin ? 'Firestore Connected' : 'Admin Studio'}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 rounded-full border border-white/25 text-[10px] uppercase tracking-[0.14em] font-medium hover:bg-white/10 whitespace-nowrap"
            >
              <Eye className="w-3.5 h-3.5" />
              <span className="hidden xs:inline sm:inline">View Site</span>
            </button>
            <button
              type="button"
              onClick={() => {
                void signOutAll();
                onNavigate('home');
              }}
              className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 rounded-full bg-[#D8C19B] text-[#163B59] text-[10px] uppercase tracking-[0.14em] font-semibold hover:bg-white whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {toast && (
        <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50 bg-[#163B59] text-white border border-[#B69A62]/60 px-5 py-3 rounded-full shadow-xl text-xs font-medium flex items-center gap-2 max-w-[calc(100vw-2rem)]">
          <CheckCircle2 className="w-4 h-4 text-[#D8C19B] shrink-0" />
          <span className="truncate">{toast}</span>
        </div>
      )}

      <div className="w-full px-4 sm:px-6 lg:px-14 py-6 lg:py-8 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
        {/* Sidebar Navigation (Horizontal scrollable tab bar on mobile/tablet, sidebar on desktop) */}
        <aside className="lg:col-span-3 space-y-3">
          <div className="lk-folio-panel rounded-2xl p-2 lg:p-2.5 flex lg:flex-col gap-1 overflow-x-auto">
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`shrink-0 lg:w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
                    active ? 'bg-[#163B59] text-white shadow-xs' : 'text-[#2E4D66] hover:bg-[#FBF9F4]'
                  }`}
                >
                  <span className="flex items-center gap-2 lg:gap-2.5">
                    {tab.icon}
                    <span>{tab.label}</span>
                  </span>
                  {typeof tab.badge === 'number' && tab.badge > 0 && (
                    <span
                      className={`text-[11px] px-2 py-0.5 rounded-full tabular-nums ${
                        active ? 'bg-white/20 text-white' : 'bg-[#E9E0CE] text-[#163B59]'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </aside>

        {/* Main CMS Content */}
        <main className="lg:col-span-9 space-y-6">
          {!isFirebaseAdmin && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-900">
                  Local-Only Session — Not Syncing to All Visitors
                </p>
                <p className="text-xs text-amber-800 leading-relaxed">
                  Connect your verified Google owner account ({ADMIN_OWNER_EMAIL}) so every new article saves permanently to Firestore and appears on every browser.
                </p>
              </div>
              <button
                type="button"
                disabled={googleBusy}
                onClick={() => void handleGoogleOwnerLogin()}
                className="cursor-pointer shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-[#163B59] text-white text-[11px] font-semibold uppercase tracking-[0.14em] hover:bg-[#1E4D73] disabled:opacity-60"
              >
                {googleBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{googleBusy ? 'Connecting...' : 'Connect Google Owner'}</span>
              </button>
            </div>
          )}

          {/* OVERVIEW */}
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              <div className="lk-folio-panel rounded-2xl p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="font-engraved text-[10px] uppercase tracking-[0.2em] text-[#7A6238] font-semibold">Admin Panel</p>
                  <h1 className="font-serif font-semibold text-2xl sm:text-3xl mt-1">Content Publishing Studio</h1>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={startNewArticle}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#163B59] text-white text-[10px] uppercase tracking-[0.16em] font-semibold hover:bg-[#1E4D73]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Upload Article / Blog</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => startNewVideo()}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#B69A62] text-white text-[10px] uppercase tracking-[0.16em] font-semibold hover:bg-[#9E834E]"
                  >
                    <VideoIcon className="w-3.5 h-3.5" />
                    <span>Add Video Link</span>
                  </button>
                  {isFirebaseAdmin && (
                    <button
                      type="button"
                      disabled={seeding}
                      onClick={handleSyncSeed}
                      className="cursor-pointer inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full border border-[#D8C19B] bg-white text-xs font-medium disabled:opacity-45"
                    >
                      {seeding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Database className="w-3.5 h-3.5" />}
                      <span>{seeding ? 'Syncing...' : firestoreSeeded ? 'Re-sync Archive' : 'Seed Archive to Firestore'}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-5">
                {[
                  { label: 'Articles & Blogs', val: articles.length, tab: 'articles' as AdminTab },
                  { label: 'Bible Study Guides', val: bibleStudies.length, tab: 'bible-study' as AdminTab },
                  { label: 'Daily Word Entries', val: dailyVerses.length, tab: 'daily-word' as AdminTab },
                  { label: 'Published Videos', val: videos.length, tab: 'videos' as AdminTab },
                ].map((stat) => (
                  <button
                    key={stat.label}
                    type="button"
                    onClick={() => setActiveTab(stat.tab)}
                    className="lk-vintage-card rounded-2xl p-6 text-left"
                  >
                    <p className="font-serif text-4xl font-semibold text-[#163B59] tabular-nums">{stat.val}</p>
                    <p className="font-engraved text-[10px] uppercase tracking-[0.14em] text-[#7A6238] mt-1.5">{stat.label}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* ARTICLES & BLOGS CRUD */}
          {activeTab === 'articles' && (
            <div className="space-y-6">
              {editingArticle ? (
                <form
                  onSubmit={handleSaveArticle}
                  noValidate
                  className="bg-white border border-[#DFD2BA] rounded-xl p-6 sm:p-8 space-y-6"
                >
                  <div className="flex items-center justify-between pb-4 border-b border-[#DFD2BA]">
                    <h2 className="font-serif font-normal text-2xl">
                      {articles.some((a) => a.id === editingArticle.id) ? 'Edit Article / Blog' : 'Upload New Article / Blog'}
                    </h2>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewArticleMode((p) => !p)}
                        className="px-4 py-1.5 rounded-full border border-[#D8C19B] text-xs font-medium"
                      >
                        {previewArticleMode ? 'Edit' : 'Preview'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingArticle(null)}
                        className="p-1.5 rounded-md text-stone-500 hover:bg-stone-100"
                        aria-label="Cancel editing"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {previewArticleMode ? (
                    <div className="bg-[#FBF9F4] rounded-xl p-6 sm:p-8 space-y-4">
                      <p className="text-[11px] uppercase tracking-[0.16em] text-[#7A6238]">
                        {editingArticle.category}
                        {editingArticle.author.trim() ? ` · ${editingArticle.author.trim()}` : ''} · {editingArticle.readTime}
                      </p>
                      <h1 className="font-article font-medium text-[clamp(2.1rem,4.2vw,3.25rem)] leading-[1.1] text-[#163B59]">{editingArticle.title || 'Untitled'}</h1>
                      <p className="lk-article-summary max-w-3xl mt-3">{editingArticle.excerpt}</p>
                      {editingArticle.imageUrl && (
                        <img
                          src={editingArticle.imageUrl}
                          alt={editingArticle.title}
                          className="w-full h-64 object-cover rounded-xl"
                        />
                      )}
                      <RichArticleContent content={editingArticle.content} />
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[11px] uppercase tracking-wider text-[#45637A] mb-1">Title</label>
                          <input
                            type="text"
                            required
                            value={editingArticle.title}
                            onChange={(e) => {
                              const nextTitle = e.target.value;
                              setEditingArticle({
                                ...editingArticle,
                                title: nextTitle,
                                slug: editingArticle.isOriginal ? editingArticle.slug : slugify(nextTitle),
                              });
                            }}
                            className="w-full px-3.5 py-2 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] uppercase tracking-wider text-[#45637A] mb-1">URL Slug</label>
                          <input
                            type="text"
                            value={editingArticle.slug}
                            onChange={(e) => setEditingArticle({ ...editingArticle, slug: e.target.value })}
                            className="w-full px-3.5 py-2 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] uppercase tracking-wider text-[#45637A] mb-1">Category</label>
                          <select
                            value={editingArticle.category}
                            onChange={(e) =>
                              setEditingArticle({ ...editingArticle, category: e.target.value as CategoryName })
                            }
                            className="w-full px-3.5 py-2 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md"
                          >
                            {categories.map((c) => (
                              <option key={c.id} value={c.name}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] uppercase tracking-wider text-[#45637A] mb-1">Status</label>
                          <select
                            value={editingArticle.status}
                            onChange={(e) =>
                              setEditingArticle({
                                ...editingArticle,
                                status: e.target.value as 'published' | 'draft' | 'scheduled',
                              })
                            }
                            className="w-full px-3.5 py-2 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md"
                          >
                            <option value="published">Published</option>
                            <option value="draft">Draft</option>
                            <option value="scheduled">Scheduled</option>
                          </select>
                        </div>
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="block text-[11px] uppercase tracking-wider text-[#45637A]">
                              Author (optional)
                            </label>
                            {editingArticle.author && (
                              <button
                                type="button"
                                onClick={() => setEditingArticle({ ...editingArticle, author: '' })}
                                className="cursor-pointer text-[11px] font-medium text-[#7A6238] hover:text-[#163B59] underline underline-offset-2"
                              >
                                Clear author
                              </button>
                            )}
                          </div>
                          <input
                            type="text"
                            placeholder="Leave blank to hide author"
                            value={editingArticle.author}
                            onChange={(e) => setEditingArticle({ ...editingArticle, author: e.target.value })}
                            className="w-full px-3.5 py-2 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] uppercase tracking-wider text-[#45637A] mb-1">Date</label>
                            <input
                              type="date"
                              value={editingArticle.publishedDate}
                              onChange={(e) => setEditingArticle({ ...editingArticle, publishedDate: e.target.value })}
                              className="w-full px-3.5 py-2 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] uppercase tracking-wider text-[#45637A] mb-1">Read Time</label>
                            <input
                              type="text"
                              value={editingArticle.readTime}
                              onChange={(e) => setEditingArticle({ ...editingArticle, readTime: e.target.value })}
                              className="w-full px-3.5 py-2 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md"
                            />
                          </div>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] uppercase tracking-wider text-[#45637A] mb-1">Summary Excerpt</label>
                        <textarea
                          rows={2}
                          value={editingArticle.excerpt}
                          onChange={(e) => setEditingArticle({ ...editingArticle, excerpt: e.target.value })}
                          className="w-full px-3.5 py-2 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] uppercase tracking-wider text-[#45637A] mb-1">
                          Scripture References (comma separated)
                        </label>
                        <input
                          type="text"
                          value={editingArticle.scriptureRefs.join(', ')}
                          onChange={(e) =>
                            setEditingArticle({
                              ...editingArticle,
                              scriptureRefs: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                            })
                          }
                          className="w-full px-3.5 py-2 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md"
                        />
                      </div>

                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="text-[11px] uppercase tracking-wider text-[#45637A]">
                            Featured Photo (Upload File or Paste Link)
                          </label>
                          <label className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#B69A62] bg-[#E9E0CE]/70 text-xs font-semibold text-[#163B59] cursor-pointer hover:bg-[#E9E0CE] transition-colors">
                            <Upload className="w-3.5 h-3.5" />
                            <span>{uploadingTarget === 'article-img' ? 'Uploading...' : 'Upload Image'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              disabled={uploadingTarget !== null}
                              onChange={handleArticleImageUpload}
                              className="hidden"
                            />
                          </label>
                        </div>
                        <div className="flex items-center gap-3">
                          {editingArticle.imageUrl && (
                            <img
                              src={editingArticle.imageUrl}
                              alt="Selected preview"
                              className="w-16 h-11 rounded-md object-cover border border-[#D8C19B] shrink-0"
                            />
                          )}
                          <input
                            type="text"
                            placeholder="Paste image link or upload from your device"
                            value={editingArticle.imageUrl}
                            onChange={(e) => setEditingArticle({ ...editingArticle, imageUrl: e.target.value })}
                            className="w-full px-3.5 py-2 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md"
                          />
                        </div>
                        <div className="flex gap-2 overflow-x-auto pt-1 pb-1">
                          {media
                            .filter((m) => !isVideoMediaUrl(m.url))
                            .slice(0, 8)
                            .map((m) => {
                              const targetUrl = m.url.startsWith('data:') ? `/api/media-image/${m.id}` : m.url;
                              return (
                                <button
                                  key={m.id}
                                  type="button"
                                  onClick={() => setEditingArticle({ ...editingArticle, imageUrl: targetUrl })}
                                  className={`shrink-0 w-20 h-14 rounded-md overflow-hidden border-2 ${
                                    editingArticle.imageUrl === targetUrl || editingArticle.imageUrl === m.url
                                      ? 'border-[#163B59]'
                                      : 'border-transparent'
                                  }`}
                                >
                                  <img src={m.url} alt={m.title} className="w-full h-full object-cover" />
                                </button>
                              );
                            })}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <label className="block text-[11px] uppercase tracking-wider text-[#45637A]">
                          Article Body (Word-Style Editor)
                        </label>
                        <RichArticleEditor
                          value={editingArticle.content}
                          onChange={(nextHtml) =>
                            setEditingArticle((prev) => (prev ? { ...prev, content: nextHtml } : prev))
                          }
                        />
                      </div>

                      {saveError && (
                        <div className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs font-medium text-red-800" role="alert">
                          {saveError}
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-2">
                        <label className="inline-flex items-center gap-2 text-xs text-[#2E4D66] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editingArticle.featured}
                            onChange={(e) => setEditingArticle({ ...editingArticle, featured: e.target.checked })}
                          />
                          <span>Feature this article</span>
                        </label>
                        <div className="flex gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              setSaveError(null);
                              setEditingArticle(null);
                            }}
                            className="cursor-pointer px-5 py-2.5 rounded-full border border-[#D8C19B] bg-white text-xs font-medium hover:bg-[#FBF9F4] hover:border-[#163B59] active:scale-[0.98] transition-all"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={savingKey === 'article' || uploadingTarget !== null}
                            className="cursor-pointer inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-[#163B59] text-white text-xs uppercase tracking-[0.14em] font-semibold shadow-sm hover:bg-[#1E4D73] hover:shadow-md active:scale-[0.98] transition-all disabled:opacity-60"
                          >
                            {savingKey === 'article' ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Check className="w-3.5 h-3.5" />
                            )}
                            <span>{savingKey === 'article' ? 'Saving...' : 'Save & Publish'}</span>
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </form>
              ) : (
                <div className="bg-white border border-[#DFD2BA] rounded-xl p-6 space-y-5">
                  <div className="flex items-center justify-between gap-4">
                    <h2 className="font-serif font-normal text-2xl">Articles &amp; Blogs ({articles.length})</h2>
                    <button
                      type="button"
                      onClick={startNewArticle}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#163B59] text-white text-[10px] uppercase tracking-[0.16em] font-medium"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Upload Article / Blog</span>
                    </button>
                  </div>

                  <div className="divide-y divide-[#EDE4D3]">
                    {articles.map((art) => (
                      <div key={art.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <img src={art.imageUrl} alt={art.title} className="w-16 h-12 rounded-md object-cover shrink-0" />
                          <div className="min-w-0">
                            <p className="font-serif text-lg truncate">{art.title}</p>
                            <p className="text-xs text-[#7A6238]">
                              {art.category}
                              {art.author.trim() ? ` · ${art.author.trim()}` : ''} · {art.publishedDate} · {art.status}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setPreviewArticleMode(false);
                              setSaveError(null);
                              setEditingArticle(art);
                            }}
                            className="cursor-pointer px-4 py-1.5 rounded-full border border-[#D8C19B] bg-white text-xs font-medium hover:border-[#163B59] hover:bg-[#FBF9F4] transition-colors"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await deleteArticle(art.id);
                                showToast('Article deleted.');
                              } catch (err: unknown) {
                                showToast(err instanceof Error ? err.message : 'Unable to delete article.');
                              }
                            }}
                            className="p-2 rounded-full border border-red-200 text-red-700 hover:bg-red-50"
                            aria-label={`Delete ${art.title}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* BIBLE STUDY UPLOAD & MANAGER */}
          {activeTab === 'bible-study' && (
            <div className="bg-white border border-[#DFD2BA] rounded-xl p-6 space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-serif font-normal text-2xl">Bible Study Guides ({bibleStudies.length})</h2>
                  <p className="text-xs text-[#7A6238]">Upload and edit Old &amp; New Testament study lessons.</p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setEditingStudy({
                      id: `study-${Date.now()}`,
                      testament: 'New Testament',
                      group: 'Study Series',
                      title: '',
                      introduction: '',
                      context: '',
                      chapterHighlights: [],
                      keyVerse: '',
                      themes: [],
                      reflectionQuestions: [],
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#163B59] text-white text-[10px] uppercase tracking-[0.16em] font-medium"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Bible Study</span>
                </button>
              </div>

              {editingStudy && (
                <form onSubmit={handleSaveStudy} className="p-5 rounded-xl bg-[#FBF9F4] border border-[#DFD2BA] space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      required
                      placeholder="Book or Study Title (e.g. Romans)"
                      value={editingStudy.title}
                      onChange={(e) => setEditingStudy({ ...editingStudy, title: e.target.value })}
                      className="px-3.5 py-2 text-sm bg-white border border-[#D8C19B] rounded-md"
                    />
                    <select
                      value={editingStudy.testament}
                      onChange={(e) =>
                        setEditingStudy({
                          ...editingStudy,
                          testament: e.target.value as 'Old Testament' | 'New Testament',
                        })
                      }
                      className="px-3.5 py-2 text-sm bg-white border border-[#D8C19B] rounded-md"
                    >
                      <option value="Old Testament">Old Testament</option>
                      <option value="New Testament">New Testament</option>
                    </select>
                    <input
                      type="text"
                      required
                      placeholder="Group (e.g. Apostolic Letters)"
                      value={editingStudy.group}
                      onChange={(e) => setEditingStudy({ ...editingStudy, group: e.target.value })}
                      className="px-3.5 py-2 text-sm bg-white border border-[#D8C19B] rounded-md"
                    />
                  </div>
                  <input
                    type="text"
                    required
                    placeholder="Key Verse (e.g. Romans 8:1 — There is therefore now no condemnation...)"
                    value={editingStudy.keyVerse}
                    onChange={(e) => setEditingStudy({ ...editingStudy, keyVerse: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm bg-white border border-[#D8C19B] rounded-md"
                  />
                  <textarea
                    rows={3}
                    required
                    placeholder="Study Introduction"
                    value={editingStudy.introduction}
                    onChange={(e) => setEditingStudy({ ...editingStudy, introduction: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm bg-white border border-[#D8C19B] rounded-md"
                  />
                  <textarea
                    rows={2}
                    required
                    placeholder="Historical & Literary Context"
                    value={editingStudy.context}
                    onChange={(e) => setEditingStudy({ ...editingStudy, context: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm bg-white border border-[#D8C19B] rounded-md"
                  />
                  <textarea
                    rows={2}
                    placeholder="Chapter Highlights (one per line)"
                    value={editingStudy.chapterHighlights.join('\n')}
                    onChange={(e) =>
                      setEditingStudy({
                        ...editingStudy,
                        chapterHighlights: e.target.value.split('\n').filter(Boolean),
                      })
                    }
                    className="w-full px-3.5 py-2 text-sm bg-white border border-[#D8C19B] rounded-md"
                  />
                  <textarea
                    rows={2}
                    placeholder="Reflection Questions (one per line)"
                    value={editingStudy.reflectionQuestions.join('\n')}
                    onChange={(e) =>
                      setEditingStudy({
                        ...editingStudy,
                        reflectionQuestions: e.target.value.split('\n').filter(Boolean),
                      })
                    }
                    className="w-full px-3.5 py-2 text-sm bg-white border border-[#D8C19B] rounded-md"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingStudy(null)}
                      className="px-4 py-2 rounded-full border border-[#D8C19B] text-xs font-medium"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingKey === 'study'}
                      className="cursor-pointer inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#163B59] text-white text-xs uppercase tracking-[0.14em] font-semibold shadow-sm hover:bg-[#1E4D73] hover:shadow-md active:scale-[0.98] transition-all disabled:opacity-60"
                    >
                      {savingKey === 'study' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Check className="w-3.5 h-3.5" />
                      )}
                      <span>{savingKey === 'study' ? 'Saving...' : 'Save Bible Study'}</span>
                    </button>
                  </div>
                </form>
              )}

              <div className="divide-y divide-[#EDE4D3]">
                {bibleStudies.map((study) => (
                  <div key={study.id} className="py-4 flex items-center justify-between gap-4">
                    <div>
                      <p className="font-serif text-xl">{study.title}</p>
                      <p className="text-xs text-[#7A6238]">
                        {study.testament} · {study.group}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingStudy(study)}
                        className="px-4 py-1.5 rounded-full border border-[#D8C19B] text-xs font-medium"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void deleteBibleStudy(study.id);
                          showToast('Bible Study deleted.');
                        }}
                        className="p-2 rounded-full border border-red-200 text-red-700 hover:bg-red-50"
                        aria-label={`Delete ${study.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* DAILY WORD */}
          {activeTab === 'daily-word' && (() => {
            const handleGenerateAiVerse = async (saveForToday: boolean) => {
              setGeneratingVerse(true);
              try {
                const res = await fetch('/api/daily-verse/generate', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    date: newVerse.scheduledDate || new Date().toISOString().slice(0, 10),
                    excludeReference: newVerse.reference || todayVerse.reference,
                    saveForDate: saveForToday,
                  }),
                });
                const data = (await res.json()) as { verse?: DailyVerseRecord; error?: string };
                if (!res.ok || !data.verse) {
                  showToast(data.error || 'Could not generate a verse right now.');
                  return;
                }
                if (saveForToday) {
                  setAutoDailyVerse(data.verse);
                  showToast(`Today’s Scripture updated to ${data.verse.reference}.`);
                } else {
                  setNewVerse({
                    ...data.verse,
                    id: `verse-${Date.now()}`,
                    scheduledDate: newVerse.scheduledDate || data.verse.scheduledDate,
                    isToday: true,
                  });
                  showToast(`Generated ${data.verse.reference} — review and click Publish Daily Word.`);
                }
              } catch {
                showToast('Unable to reach the daily verse generator.');
              } finally {
                setGeneratingVerse(false);
              }
            };

            const sourceLabel =
              todayVerseSource === 'scheduled'
                ? 'Scheduled by Admin for Today'
                : todayVerseSource === 'gemini'
                  ? 'Auto-Generated Daily (AI)'
                  : 'Built-In Daily Rotation';

            return (
            <div className="bg-white border border-[#DFD2BA] rounded-xl p-6 space-y-6">
              <div className="p-4 sm:p-5 rounded-xl bg-[#FBF9F4] border border-[#D8C19B] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <p className="text-[10px] uppercase tracking-[0.18em] text-[#7A6238] font-semibold">
                    Live Today’s Scripture · {sourceLabel}
                  </p>
                  <p className="font-serif text-lg text-[#163B59]">{todayVerse.reference}</p>
                  <p className="font-serif italic text-base text-[#45637A] line-clamp-2">
                    “{todayVerse.text}”
                  </p>
                </div>
                <button
                  type="button"
                  disabled={generatingVerse}
                  onClick={() => void handleGenerateAiVerse(true)}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full border border-[#B69A62] bg-[#E9E0CE]/75 text-xs font-semibold text-[#163B59] hover:bg-[#E9E0CE] shrink-0 disabled:opacity-50"
                >
                  {generatingVerse ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>{generatingVerse ? 'Generating...' : 'Swap Today’s Verse'}</span>
                </button>
              </div>

              <form onSubmit={handleSaveVerse} className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-serif font-normal text-2xl">Publish / Schedule Daily Word</h2>
                    <p className="text-xs text-[#7A6238]">
                      A new verse rotates automatically every day. Schedule a verse for a specific date to override it for that day.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={generatingVerse}
                    onClick={() => void handleGenerateAiVerse(false)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#E9E0CE]/80 border border-[#B69A62] text-xs font-semibold text-[#163B59] hover:bg-[#E9E0CE] disabled:opacity-50"
                  >
                    {generatingVerse ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>{generatingVerse ? 'Generating...' : 'Generate with AI'}</span>
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <input
                    type="text"
                    required
                    placeholder="Scripture Reference (e.g. Psalm 27:1)"
                    value={newVerse.reference}
                    onChange={(e) => setNewVerse({ ...newVerse, reference: e.target.value })}
                    className="px-3.5 py-2 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md"
                  />
                  <input
                    type="date"
                    value={newVerse.scheduledDate}
                    onChange={(e) => setNewVerse({ ...newVerse, scheduledDate: e.target.value })}
                    className="px-3.5 py-2 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md"
                  />
                </div>
                <textarea
                  rows={2}
                  required
                  placeholder="Verse Text"
                  value={newVerse.text}
                  onChange={(e) => setNewVerse({ ...newVerse, text: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md"
                />
                <textarea
                  rows={2}
                  required
                  placeholder="Short Reflection Note"
                  value={newVerse.reflection}
                  onChange={(e) => setNewVerse({ ...newVerse, reflection: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md"
                />
                <textarea
                  rows={2}
                  placeholder="Chapter Summary Context"
                  value={newVerse.chapterSummary}
                  onChange={(e) => setNewVerse({ ...newVerse, chapterSummary: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md"
                />
                <div className="flex items-center justify-between">
                  <label className="inline-flex items-center gap-2 text-xs text-[#2E4D66]">
                    <input
                      type="checkbox"
                      checked={newVerse.isToday}
                      onChange={(e) => setNewVerse({ ...newVerse, isToday: e.target.checked })}
                    />
                    <span>Set as Featured for Selected Date</span>
                  </label>
                  <button
                    type="submit"
                    disabled={savingKey === 'verse'}
                    className="cursor-pointer inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-[#163B59] text-white text-xs uppercase tracking-[0.14em] font-semibold shadow-sm hover:bg-[#1E4D73] hover:shadow-md active:scale-[0.98] transition-all disabled:opacity-60"
                  >
                    {savingKey === 'verse' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Check className="w-3.5 h-3.5" />
                    )}
                    <span>{savingKey === 'verse' ? 'Saving...' : 'Publish Daily Word'}</span>
                  </button>
                </div>
              </form>

              <div className="pt-4 border-t border-[#EDE4D3] space-y-3">
                <h3 className="font-serif text-xl">Saved Daily Verses ({dailyVerses.length})</h3>
                {dailyVerses.map((v) => (
                  <div
                    key={v.id}
                    className="p-4 rounded-lg bg-[#FBF9F4] border border-[#DFD2BA] text-sm flex items-start justify-between gap-4"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap justify-between gap-2 text-xs text-[#7A6238] mb-1">
                        <span className="font-semibold text-[#163B59]">{v.reference}</span>
                        <span>{v.scheduledDate}{v.isToday ? ' · Active Today' : ''}</span>
                      </div>
                      <p className="font-serif italic text-lg">“{v.text}”</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await deleteDailyVerse(v.id);
                          showToast('Daily verse deleted.');
                        } catch (err: unknown) {
                          showToast(err instanceof Error ? err.message : 'Unable to delete verse.');
                        }
                      }}
                      className="p-2 rounded-full border border-red-200 text-red-700 hover:bg-red-50 shrink-0"
                      aria-label={`Delete ${v.reference}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
            );
          })()}

          {/* VIDEOS LINK MANAGER */}
          {activeTab === 'videos' && (
            <div className="bg-white border border-[#DFD2BA] rounded-xl p-5 sm:p-6 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-serif font-normal text-2xl">Videos Manager ({videos.length})</h2>
                  <p className="text-xs text-[#7A6238]">
                    Paste a video link (YouTube, Vimeo, Google Drive, Instagram, Facebook, TikTok, Dailymotion, Dropbox, or MP4) — only the URL is required and thumbnails fetch automatically.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => startNewVideo()}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#163B59] text-white text-[10px] uppercase tracking-[0.16em] font-medium hover:bg-[#1E4D73]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Video Link</span>
                </button>
              </div>

              {!editingVideo && (
                <div className="p-5 rounded-xl bg-[#FBF9F4] border border-dashed border-[#B69A62]/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="font-serif text-lg text-[#163B59]">Publish a New Study Video Link</p>
                    <p className="text-xs text-[#45637A]">
                      Only the video URL is required — title, description, and thumbnail are optional and auto-fetched whenever available.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => startNewVideo()}
                    className="px-5 py-2.5 rounded-full bg-[#163B59] text-white text-xs font-medium hover:bg-[#1E4D73] shrink-0"
                  >
                    Paste Video Link
                  </button>
                </div>
              )}

              {editingVideo && (() => {
                const resolvedPreview = editingVideo.videoUrl.trim()
                  ? resolveVideoPlayback(editingVideo.videoUrl)
                  : null;
                const isEmbedPreview =
                  Boolean(resolvedPreview) &&
                  resolvedPreview?.type !== 'video' &&
                  resolvedPreview?.type !== 'unsupported';
                const hasValidUrl = isValidHttpVideoUrl(editingVideo.videoUrl);
                const previewThumb =
                  editingVideo.thumbnailUrl && editingVideo.thumbnailUrl !== PHOTOS.heroLighthouse
                    ? editingVideo.thumbnailUrl
                    : getInstantThumbnailFromVideoUrl(editingVideo.videoUrl) || '';

                return (
                  <form onSubmit={handleSaveVideo} className="p-5 rounded-xl bg-[#FBF9F4] border border-[#DFD2BA] space-y-5">
                    {/* Video Link Source (Only Required Field) */}
                    <div className="space-y-3 p-4 rounded-xl bg-white border border-[#DFD2BA]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="block text-[11px] uppercase tracking-wider text-[#163B59] font-semibold">
                          Video URL <span className="text-red-700">*</span>
                        </label>
                        {resolvedPreview?.providerLabel && hasValidUrl && (
                          <span className="text-[11px] text-[#7A6238]">
                            Detected: {resolvedPreview.providerLabel}
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                        <div className="sm:col-span-8 flex flex-col sm:flex-row gap-2">
                          <input
                            type="url"
                            required
                            placeholder="https://youtube.com/... or Vimeo, Drive, Instagram, Facebook, TikTok, MP4"
                            value={editingVideo.videoUrl}
                            onChange={(e) => {
                              const nextUrl = e.target.value;
                              const instant = getInstantThumbnailFromVideoUrl(nextUrl);
                              setEditingVideo((prev) => {
                                if (!prev) return prev;
                                return {
                                  ...prev,
                                  videoUrl: nextUrl,
                                  thumbnailUrl: instant || '',
                                };
                              });
                            }}
                            className="w-full px-3.5 py-2 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md"
                          />
                          {hasValidUrl && (
                            <button
                              type="button"
                              disabled={fetchingVideoMeta}
                              onClick={() =>
                                void fetchVideoMetadataFromUrl(editingVideo.videoUrl, {
                                  silent: false,
                                  forceThumb: true,
                                })
                              }
                              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md border border-[#B69A62] bg-[#E9E0CE]/70 text-xs font-semibold text-[#163B59] hover:bg-[#E9E0CE] whitespace-nowrap shrink-0 disabled:opacity-50"
                            >
                              <RefreshCw className={`w-3.5 h-3.5 ${fetchingVideoMeta ? 'animate-spin' : ''}`} />
                              <span>{fetchingVideoMeta ? 'Fetching...' : 'Fetch Thumbnail'}</span>
                            </button>
                          )}
                        </div>
                        <input
                          type="text"
                          placeholder="Duration (optional, e.g. 12:40)"
                          value={editingVideo.duration}
                          onChange={(e) => setEditingVideo({ ...editingVideo, duration: e.target.value })}
                          className="sm:col-span-4 px-3.5 py-2 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md"
                        />
                      </div>

                      {/* Auto-fetched Thumbnail Status Preview */}
                      {(previewThumb || fetchingVideoMeta || hasValidUrl) && (
                        <div className="flex items-center gap-3 p-2.5 rounded-lg bg-[#FBF9F4] border border-[#EDE4D3]">
                          {previewThumb ? (
                            <img
                              src={previewThumb}
                              alt="Auto-fetched video thumbnail"
                              referrerPolicy="no-referrer"
                              className="w-24 h-14 rounded-md object-cover border border-[#D8C19B] shrink-0"
                            />
                          ) : (
                            <div className="w-24 h-14 rounded-md bg-[#E9E0CE]/60 border border-dashed border-[#B69A62]/60 flex items-center justify-center shrink-0">
                              {fetchingVideoMeta ? (
                                <Loader2 className="w-4 h-4 animate-spin text-[#7A6238]" />
                              ) : (
                                <VideoIcon className="w-4 h-4 text-[#7A6238]" />
                              )}
                            </div>
                          )}
                          <div className="min-w-0 text-xs text-[#45637A]">
                            <p className="font-medium text-[#163B59]">
                              {fetchingVideoMeta
                                ? 'Fetching thumbnail from URL...'
                                : previewThumb
                                  ? 'Thumbnail fetched automatically from URL'
                                  : 'No thumbnail exposed by this URL yet — click Fetch Thumbnail or save to retry.'}
                            </p>
                          </div>
                        </div>
                      )}

                      {isEmbedPreview && resolvedPreview && resolvedPreview.type === 'instagram' && (
                        <div className="w-full flex items-center justify-center bg-black rounded-lg py-1 border border-[#DFD2BA]">
                          <div className="relative w-full max-w-[260px] h-[390px] overflow-hidden bg-black rounded-md">
                            <iframe
                              key={resolvedPreview.embedPreviewUrl || resolvedPreview.playUrl}
                              src={resolvedPreview.embedPreviewUrl || resolvedPreview.playUrl}
                              title="Video playback preview"
                              scrolling="no"
                              className="absolute left-0 -top-[58px] w-full h-[calc(100%+200px)] border-0 bg-black"
                              allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                              referrerPolicy="strict-origin-when-cross-origin"
                              allowFullScreen
                            />
                          </div>
                        </div>
                      )}

                      {isEmbedPreview && resolvedPreview && resolvedPreview.type !== 'instagram' && (
                        <div
                          className={
                            resolvedPreview.isVertical
                              ? 'max-w-[260px] aspect-[9/16] mx-auto w-full rounded-lg overflow-hidden bg-black border border-[#DFD2BA]'
                              : 'aspect-video max-h-60 w-full rounded-lg overflow-hidden bg-black border border-[#DFD2BA]'
                          }
                        >
                          <iframe
                            key={resolvedPreview.embedPreviewUrl || resolvedPreview.playUrl}
                            src={resolvedPreview.embedPreviewUrl || resolvedPreview.playUrl}
                            title="Video playback preview"
                            className="w-full h-full border-0"
                            allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                            referrerPolicy="strict-origin-when-cross-origin"
                            allowFullScreen
                          />
                        </div>
                      )}

                      {resolvedPreview && resolvedPreview.type === 'video' && (
                        <video
                          controls
                          src={resolvedPreview.playUrl}
                          poster={previewThumb || undefined}
                          className="w-full max-h-52 rounded-lg bg-black mt-2"
                        />
                      )}

                      {resolvedPreview && resolvedPreview.type === 'unsupported' && hasValidUrl && (
                        <div className="p-3 rounded-lg bg-[#FDF6E8] border border-[#D8C19B] text-xs text-[#6B5430] flex flex-wrap items-center justify-between gap-2">
                          <span>
                            This link cannot be embedded directly inside the player. Visitors will see an &ldquo;Open Video Link&rdquo; button.
                          </span>
                          {resolvedPreview.externalUrl && (
                            <a
                              href={resolvedPreview.externalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-semibold text-[#163B59] underline underline-offset-2"
                            >
                              <span>Test Link</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] uppercase tracking-wider text-[#45637A] mb-1">
                          Title <span className="text-[#7A6238] normal-case">(optional)</span>
                        </label>
                        <input
                          type="text"
                          placeholder="Optional — auto-fills from URL when available"
                          value={editingVideo.title}
                          onChange={(e) => setEditingVideo({ ...editingVideo, title: e.target.value })}
                          className="w-full px-3.5 py-2 text-sm bg-white border border-[#D8C19B] rounded-md"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] uppercase tracking-wider text-[#45637A] mb-1">Category</label>
                        <select
                          value={editingVideo.category}
                          onChange={(e) => setEditingVideo({ ...editingVideo, category: e.target.value })}
                          className="w-full px-3.5 py-2 text-sm bg-white border border-[#D8C19B] rounded-md"
                        >
                          {[
                            'Christian Reflections',
                            'Bible Teachings',
                            'Prayer and Worship',
                            'Faith Conversations',
                            'Stories of Hope',
                          ].map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] uppercase tracking-wider text-[#45637A] mb-1">
                        Description <span className="text-[#7A6238] normal-case">(optional)</span>
                      </label>
                      <textarea
                        rows={2}
                        placeholder="Optional short video description"
                        value={editingVideo.description}
                        onChange={(e) => setEditingVideo({ ...editingVideo, description: e.target.value })}
                        className="w-full px-3.5 py-2 text-sm bg-white border border-[#D8C19B] rounded-md"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex gap-4 text-xs">
                        <label className="inline-flex items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={editingVideo.published}
                            onChange={(e) => setEditingVideo({ ...editingVideo, published: e.target.checked })}
                          />
                          <span>Published</span>
                        </label>
                        <label className="inline-flex items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={editingVideo.featured}
                            onChange={(e) => setEditingVideo({ ...editingVideo, featured: e.target.checked })}
                          />
                          <span>Featured</span>
                        </label>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingVideo(null)}
                          className="px-4 py-2 rounded-full border border-[#D8C19B] text-xs font-medium"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={uploadingTarget !== null || savingKey === 'video'}
                          className="cursor-pointer inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#163B59] text-white text-xs uppercase tracking-[0.14em] font-semibold shadow-sm hover:bg-[#1E4D73] hover:shadow-md active:scale-[0.98] transition-all disabled:opacity-50"
                        >
                          {savingKey === 'video' ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Check className="w-3.5 h-3.5" />
                          )}
                          <span>{savingKey === 'video' ? 'Saving...' : 'Save Video'}</span>
                        </button>
                      </div>
                    </div>
                  </form>
                );
              })()}

              <div className="divide-y divide-[#EDE4D3]">
                {videos.map((v) => {
                  const displayTitle = v.title.trim() || 'Untitled Video';
                  return (
                    <div key={v.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-20 h-12 rounded-md overflow-hidden border border-[#DFD2BA] shrink-0 bg-[#0B1E2E]">
                          <VideoThumbnail
                            videoUrl={v.videoUrl}
                            thumbnailUrl={v.thumbnailUrl}
                            title={displayTitle}
                            compact
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="font-serif text-lg truncate">{displayTitle}</p>
                          <p className="text-xs text-[#7A6238]">
                            {v.category}
                            {v.duration ? ` · ${v.duration}` : ''} · {v.published ? 'Published' : 'Hidden'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setPreviewVideoModal(v)}
                          className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#E9E0CE]/75 border border-[#B69A62]/60 text-xs font-semibold text-[#163B59] hover:bg-[#E9E0CE]"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span>Play</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            lastFetchedVideoUrlRef.current = v.videoUrl;
                            setEditingVideo(v);
                          }}
                          className="px-4 py-1.5 rounded-full border border-[#D8C19B] text-xs font-medium"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await deleteVideo(v.id);
                              showToast('Video removed.');
                            } catch (err: unknown) {
                              showToast(err instanceof Error ? err.message : 'Unable to delete video.');
                            }
                          }}
                          className="p-2 rounded-full border border-red-200 text-red-700 hover:bg-red-50"
                          aria-label={`Delete ${displayTitle}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* PRAYERS & CATEGORIES */}
          {activeTab === 'prayers-cats' && (
            <div className="space-y-6">
              <div className="bg-white border border-[#DFD2BA] rounded-xl p-6 space-y-4">
                <h2 className="font-serif font-normal text-2xl">Editorial Categories ({categories.length})</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {categories.map((cat) => (
                    <div key={cat.id} className="p-4 rounded-xl border border-[#DFD2BA] bg-[#FBF9F4] space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="font-serif text-xl">{cat.name}</p>
                        <button
                          type="button"
                          onClick={() => setEditingCategory(cat)}
                          className="text-xs underline"
                        >
                          Edit
                        </button>
                      </div>
                      <p className="text-xs text-[#45637A]">{cat.description}</p>
                    </div>
                  ))}
                </div>
                {editingCategory && (
                  <div className="p-5 rounded-xl border border-[#163B59] bg-white space-y-3 mt-4">
                    <h3 className="font-serif text-lg">Edit {editingCategory.name}</h3>
                    <textarea
                      rows={2}
                      value={editingCategory.description}
                      onChange={(e) => setEditingCategory({ ...editingCategory, description: e.target.value })}
                      className="w-full px-3.5 py-2 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-[11px] uppercase tracking-wider text-[#45637A]">
                        Category Cover Image
                      </label>
                      <label className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#B69A62] bg-[#E9E0CE]/70 text-xs font-semibold text-[#163B59] cursor-pointer hover:bg-[#E9E0CE] transition-colors">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{uploadingTarget === 'category-img' ? 'Uploading...' : 'Upload Image'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          disabled={uploadingTarget !== null}
                          onChange={handleCategoryImageUpload}
                          className="hidden"
                        />
                      </label>
                    </div>
                    <div className="flex items-center gap-3">
                      {editingCategory.imageUrl && (
                        <img
                          src={editingCategory.imageUrl}
                          alt={editingCategory.name}
                          className="w-16 h-11 rounded-md object-cover border border-[#D8C19B] shrink-0"
                        />
                      )}
                      <input
                        type="text"
                        value={editingCategory.imageUrl}
                        onChange={(e) => setEditingCategory({ ...editingCategory, imageUrl: e.target.value })}
                        className="w-full px-3.5 py-2 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={savingKey === 'category' || uploadingTarget !== null}
                        onClick={async () => {
                          setSavingKey('category');
                          try {
                            await saveCategory(editingCategory);
                            setEditingCategory(null);
                            showToast('Category updated.');
                          } catch (err: unknown) {
                            showToast(err instanceof Error ? err.message : 'Unable to save category.');
                          } finally {
                            setSavingKey(null);
                          }
                        }}
                        className="cursor-pointer inline-flex items-center justify-center gap-2 px-5 py-2 rounded-full bg-[#163B59] text-white text-xs uppercase tracking-[0.14em] font-semibold shadow-sm hover:bg-[#1E4D73] hover:shadow-md active:scale-[0.98] transition-all disabled:opacity-60"
                      >
                        {savingKey === 'category' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Check className="w-3.5 h-3.5" />
                        )}
                        <span>{savingKey === 'category' ? 'Saving...' : 'Save'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingCategory(null)}
                        className="px-4 py-2 rounded-full border border-[#D8C19B] text-xs"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <form onSubmit={handleSavePrayer} className="bg-white border border-[#DFD2BA] rounded-xl p-6 space-y-4">
                <h2 className="font-serif font-normal text-2xl">Add Prayer ({prayers.length} total)</h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Prayer Title"
                    value={newPrayer.title}
                    onChange={(e) => setNewPrayer({ ...newPrayer, title: e.target.value })}
                    className="px-3.5 py-2 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md"
                  />
                  <select
                    value={newPrayer.category}
                    onChange={(e) => setNewPrayer({ ...newPrayer, category: e.target.value })}
                    className="px-3.5 py-2 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md"
                  >
                    {[
                      'Morning Prayers',
                      'Evening Prayers',
                      'Prayers for Healing',
                      'Prayers for Family',
                      'Prayers for Strength',
                      'Prayers for Forgiveness',
                      'Prayers of Thanksgiving',
                      'Prayers for Peace',
                    ].map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    placeholder="Scripture Reference"
                    value={newPrayer.scriptureRef}
                    onChange={(e) => setNewPrayer({ ...newPrayer, scriptureRef: e.target.value })}
                    className="px-3.5 py-2 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md"
                  />
                </div>
                <textarea
                  rows={4}
                  required
                  placeholder="Write prayer body..."
                  value={newPrayer.body}
                  onChange={(e) => setNewPrayer({ ...newPrayer, body: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md"
                />
                <button
                  type="submit"
                  disabled={savingKey === 'prayer'}
                  className="cursor-pointer inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-[#163B59] text-white text-xs uppercase tracking-[0.14em] font-semibold shadow-sm hover:bg-[#1E4D73] hover:shadow-md active:scale-[0.98] transition-all disabled:opacity-60"
                >
                  {savingKey === 'prayer' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  <span>{savingKey === 'prayer' ? 'Saving...' : 'Publish Prayer'}</span>
                </button>
              </form>

              <div className="bg-white border border-[#DFD2BA] rounded-xl p-6 space-y-3">
                <h3 className="font-serif text-xl font-normal">Saved Prayers ({prayers.length})</h3>
                <div className="space-y-2.5">
                  {prayers.map((p) => (
                    <div
                      key={p.id}
                      className="p-4 rounded-lg bg-[#FBF9F4] border border-[#DFD2BA] flex items-start justify-between gap-4"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-serif text-lg text-[#163B59]">{p.title}</p>
                        <p className="text-xs text-[#7A6238]">
                          {p.category}{p.scriptureRef ? ` · ${p.scriptureRef}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await deletePrayer(p.id);
                            showToast('Prayer deleted.');
                          } catch (err: unknown) {
                            showToast(err instanceof Error ? err.message : 'Unable to delete prayer.');
                          }
                        }}
                        className="p-2 rounded-full border border-red-200 text-red-700 hover:bg-red-50 shrink-0"
                        aria-label={`Delete ${p.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* GALLERY MANAGER */}
          {activeTab === 'gallery' && (
            <div className="space-y-6">
              <div className="bg-white border border-[#DFD2BA] rounded-xl p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.2em] text-[#7A6238]">Public Gallery Page</p>
                    <h2 className="font-serif font-normal text-2xl">Add Picture to Gallery</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('gallery')}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-[#B69A62] bg-[#E9E0CE]/70 text-xs font-semibold text-[#163B59] hover:bg-[#E9E0CE] transition-colors self-start sm:self-auto"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>View Live Gallery</span>
                  </button>
                </div>

                <form onSubmit={handlePublishGalleryImage} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start pt-2 border-t border-[#EDE4D3]">
                  <div className="lg:col-span-7 space-y-4">
                    <div>
                      <label className="block text-[11px] uppercase tracking-wider text-[#45637A] mb-1">
                        Picture Title
                      </label>
                      <input
                        type="text"
                        required
                        value={galleryTitle}
                        onChange={(e) => setGalleryTitle(e.target.value)}
                        placeholder="e.g., Sunset Over the Sea"
                        className="w-full px-3.5 py-2.5 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[11px] uppercase tracking-wider text-[#45637A] mb-1">
                          Upload Image File
                        </label>
                        <label className="flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-md border border-dashed border-[#B69A62] bg-[#E9E0CE]/45 hover:bg-[#E9E0CE]/75 text-xs font-semibold text-[#163B59] cursor-pointer transition-colors">
                          <Upload className="w-4 h-4 text-[#7A6238]" />
                          <span className="truncate">
                            {galleryFile ? galleryFile.name : 'Choose Picture'}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            disabled={uploadingTarget !== null}
                            onChange={handleGalleryFileSelect}
                            className="hidden"
                          />
                        </label>
                      </div>

                      <div>
                        <label className="block text-[11px] uppercase tracking-wider text-[#45637A] mb-1">
                          Or Paste Image Link
                        </label>
                        <input
                          type="url"
                          value={galleryUrl}
                          onChange={(e) => {
                            setGalleryUrl(e.target.value);
                            if (galleryFile) {
                              setGalleryFile(null);
                              if (galleryPreviewUrl) {
                                URL.revokeObjectURL(galleryPreviewUrl);
                                setGalleryPreviewUrl('');
                              }
                            }
                          }}
                          placeholder="https://example.com/photo.jpg"
                          className="w-full px-3.5 py-2.5 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="submit"
                        disabled={uploadingTarget === 'gallery-img'}
                        className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[#163B59] text-white text-[10px] uppercase tracking-[0.16em] font-medium hover:bg-[#1E4D73] disabled:opacity-60"
                      >
                        {uploadingTarget === 'gallery-img' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Plus className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {uploadingTarget === 'gallery-img' ? 'Uploading...' : 'Publish to Gallery'}
                        </span>
                      </button>
                      {(galleryTitle || galleryUrl || galleryFile) && (
                        <button
                          type="button"
                          onClick={resetGalleryForm}
                          disabled={uploadingTarget === 'gallery-img'}
                          className="px-4 py-2 rounded-full text-xs text-[#45637A] hover:bg-[#E9E0CE]/60"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="lg:col-span-5">
                    <div className="aspect-[16/10] w-full rounded-xl overflow-hidden border border-[#DFD2BA] bg-[#FBF9F4] flex items-center justify-center text-[#7A6238]">
                      {galleryPreviewUrl || galleryUrl.trim() ? (
                        <img
                          src={galleryPreviewUrl || galleryUrl.trim()}
                          alt={galleryTitle || 'Gallery preview'}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="text-center space-y-1.5 px-4">
                          <ImageIcon className="w-6 h-6 mx-auto opacity-60" />
                          <p className="text-xs">Image preview appears here</p>
                        </div>
                      )}
                    </div>
                  </div>
                </form>
              </div>

              <div className="bg-white border border-[#DFD2BA] rounded-xl p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Camera className="w-4 h-4 text-[#7A6238]" />
                    <h3 className="font-serif text-2xl font-normal">
                      Published Gallery ({filteredGalleryMedia.length})
                    </h3>
                  </div>
                  <input
                    type="search"
                    value={gallerySearch}
                    onChange={(e) => setGallerySearch(e.target.value)}
                    placeholder="Filter gallery photos..."
                    className="px-3.5 py-2 text-xs bg-[#FBF9F4] border border-[#D8C19B] rounded-full sm:w-60"
                  />
                </div>

                {filteredGalleryMedia.length === 0 ? (
                  <p className="text-xs text-[#7A6238]">
                    No gallery pictures match right now. Upload your first photo above.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                    {filteredGalleryMedia.map((m) => (
                      <div key={m.id} className="border border-[#DFD2BA] rounded-xl overflow-hidden bg-[#FBF9F4] flex flex-col">
                        <img
                          src={m.url}
                          alt={m.altText || m.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-40 object-cover"
                        />
                        <div className="p-3.5 space-y-2 flex-1 flex flex-col justify-between">
                          <p className="font-serif text-lg leading-snug text-[#163B59] line-clamp-2">
                            {m.title}
                          </p>
                          <div className="flex items-center justify-between text-[11px] text-[#7A6238] pt-1 border-t border-[#EDE4D3]">
                            <button
                              type="button"
                              onClick={() => {
                                const shareableUrl = m.url.startsWith('data:')
                                  ? `/api/media-image/${m.id}`
                                  : m.url;
                                void navigator.clipboard?.writeText(shareableUrl);
                                showToast('Gallery image URL copied.');
                              }}
                              className="underline text-[#163B59]"
                            >
                              Copy URL
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                void deleteMediaAsset(m.id);
                                showToast('Gallery picture deleted.');
                              }}
                              className="text-red-700 hover:underline"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* MEDIA UPLOADS & LIBRARY */}
          {activeTab === 'media' && (
            <div className="space-y-6">
              <div className="bg-white border border-[#DFD2BA] rounded-xl p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.2em] text-[#7A6238]">Uploads &amp; Links</p>
                    <h2 className="font-serif font-normal text-2xl">Media Uploader</h2>
                  </div>
                  <div className="flex flex-wrap gap-2.5">
                    <label className="inline-flex items-center gap-2 px-5 py-2 rounded-full border border-[#B69A62] bg-[#E9E0CE]/70 text-xs font-semibold text-[#163B59] cursor-pointer hover:bg-[#E9E0CE] transition-colors">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingTarget === 'media-img' ? 'Uploading Photo...' : 'Upload Photo'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploadingTarget !== null}
                        onChange={handleUploadImageFile}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                <form onSubmit={handleSaveImageLink} className="space-y-3 pt-2 border-t border-[#EDE4D3]">
                  <p className="text-[11px] uppercase tracking-wider text-[#45637A]">Add Image by Link</p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      value={mediaLinkTitle}
                      onChange={(e) => setMediaLinkTitle(e.target.value)}
                      placeholder="Photo Title"
                      className="px-3.5 py-2 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md"
                    />
                    <input
                      type="url"
                      required
                      value={mediaLinkUrl}
                      onChange={(e) => setMediaLinkUrl(e.target.value)}
                      placeholder="https://example.com/photo.jpg"
                      className="px-3.5 py-2 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md"
                    />
                    <input
                      type="text"
                      value={mediaLinkAlt}
                      onChange={(e) => setMediaLinkAlt(e.target.value)}
                      placeholder="Alt Description (optional)"
                      className="px-3.5 py-2 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={savingKey === 'image-link'}
                    className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[#163B59] text-white text-[10px] uppercase tracking-[0.16em] font-medium hover:bg-[#1E4D73] disabled:opacity-60"
                  >
                    {savingKey === 'image-link' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Plus className="w-3.5 h-3.5" />
                    )}
                    <span>{savingKey === 'image-link' ? 'Saving...' : 'Save Image Link'}</span>
                  </button>
                </form>
              </div>

              <div className="bg-white border border-[#DFD2BA] rounded-xl p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <FolderOpen className="w-4 h-4 text-[#7A6238]" />
                    <h3 className="font-serif text-2xl font-normal">Media Library ({filteredMedia.length})</h3>
                  </div>
                  <input
                    type="search"
                    value={mediaSearch}
                    onChange={(e) => setMediaSearch(e.target.value)}
                    placeholder="Filter photos..."
                    className="px-3.5 py-2 text-xs bg-[#FBF9F4] border border-[#D8C19B] rounded-full sm:w-60"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  {filteredMedia.map((m) => {
                    const isVid = isVideoMediaUrl(m.url) || m.folder === 'Videos';
                    return (
                      <div key={m.id} className="border border-[#DFD2BA] rounded-xl overflow-hidden bg-[#FBF9F4]">
                        {isVid ? (
                          <video controls src={m.url} className="w-full h-36 object-cover bg-black" />
                        ) : (
                          <img src={m.url} alt={m.altText} className="w-full h-36 object-cover" />
                        )}
                        <div className="p-3 space-y-1.5">
                          <p className="text-xs font-medium truncate">
                            {isVid ? 'Video: ' : ''}
                            {m.title}
                          </p>
                          <div className="flex items-center justify-between text-[11px] text-[#7A6238]">
                            <button
                              type="button"
                              onClick={() => {
                                const shareableUrl = m.url.startsWith('data:')
                                  ? `/api/media-image/${m.id}`
                                  : m.url;
                                void navigator.clipboard?.writeText(shareableUrl);
                                showToast(isVid ? 'Video URL copied.' : 'Image URL copied.');
                              }}
                              className="underline text-[#163B59]"
                            >
                              Copy URL
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                void deleteMediaAsset(m.id);
                                showToast('Asset deleted.');
                              }}
                              className="text-red-700 hover:underline"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* MODERATION & INBOX */}
          {activeTab === 'moderation' && (
            <div className="space-y-6">
              <div className="bg-white border border-[#DFD2BA] rounded-xl p-6 space-y-4">
                <h2 className="font-serif font-normal text-2xl">Reader Comments ({comments.length})</h2>
                {comments.length === 0 ? (
                  <p className="text-xs text-[#7A6238]">No reader comments yet.</p>
                ) : (
                  <div className="space-y-3">
                    {comments.map((c) => (
                      <div key={c.id} className="p-4 rounded-xl bg-[#FBF9F4] border border-[#DFD2BA] space-y-2">
                        <div className="flex justify-between text-xs text-[#7A6238]">
                          <span>{c.authorName} on {c.articleTitle}</span>
                          <span className="uppercase">{c.status}</span>
                        </div>
                        <p className="text-sm">{c.body}</p>
                        <div className="flex gap-2">
                          {c.status !== 'approved' && (
                            <button
                              type="button"
                              disabled={savingKey === `cmt-${c.id}`}
                              onClick={async () => {
                                setSavingKey(`cmt-${c.id}`);
                                try {
                                  await moderateComment(c.id, 'approved');
                                  showToast('Comment approved.');
                                } finally {
                                  setSavingKey(null);
                                }
                              }}
                              className="inline-flex items-center gap-1.5 px-4 py-1 rounded-full bg-[#163B59] text-white text-xs disabled:opacity-60"
                            >
                              {savingKey === `cmt-${c.id}` && <Loader2 className="w-3 h-3 animate-spin" />}
                              <span>{savingKey === `cmt-${c.id}` ? 'Saving...' : 'Approve'}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={savingKey === `cmt-${c.id}`}
                            onClick={async () => {
                              setSavingKey(`cmt-${c.id}`);
                              try {
                                await moderateComment(c.id, 'rejected');
                                showToast('Comment hidden.');
                              } finally {
                                setSavingKey(null);
                              }
                            }}
                            className="px-4 py-1 rounded-full border border-red-300 text-red-700 text-xs disabled:opacity-60"
                          >
                            {c.status === 'rejected' ? 'Hidden' : 'Hide'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white border border-[#DFD2BA] rounded-xl p-6 space-y-4">
                <h2 className="font-serif font-normal text-2xl">Reader Questions ({questions.length})</h2>
                <div className="space-y-4">
                  {questions.map((q) => (
                    <div key={q.id} className="p-4 rounded-xl bg-[#FBF9F4] border border-[#DFD2BA] space-y-2">
                      <div className="flex justify-between text-xs text-[#7A6238]">
                        <span>{q.name} · {q.category}</span>
                        <span className="uppercase">{q.status}</span>
                      </div>
                      <p className="font-serif text-lg">{q.question}</p>
                      <textarea
                        rows={2}
                        placeholder="Write response..."
                        value={answerDrafts[q.id] ?? q.answer ?? ''}
                        onChange={(e) => setAnswerDrafts({ ...answerDrafts, [q.id]: e.target.value })}
                        className="w-full px-3 py-2 text-sm bg-white border border-[#D8C19B] rounded-md"
                      />
                      <button
                        type="button"
                        disabled={savingKey === `ans-${q.id}`}
                        onClick={async () => {
                          const text = (answerDrafts[q.id] ?? q.answer ?? '').trim();
                          if (!text) return;
                          setSavingKey(`ans-${q.id}`);
                          try {
                            await answerQuestion(q.id, text);
                            showToast('Answer published.');
                          } finally {
                            setSavingKey(null);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#163B59] text-white text-xs disabled:opacity-60"
                      >
                        {savingKey === `ans-${q.id}` && <Loader2 className="w-3 h-3 animate-spin" />}
                        <span>
                          {savingKey === `ans-${q.id}`
                            ? 'Saving...'
                            : q.status === 'answered'
                              ? 'Update Answer'
                              : 'Publish Answer'}
                        </span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white border border-[#DFD2BA] rounded-xl p-6 space-y-4">
                <h2 className="font-serif font-normal text-2xl">Contact Messages ({contactMessages.length})</h2>
                {contactMessages.length === 0 ? (
                  <p className="text-xs text-[#7A6238]">No contact messages yet.</p>
                ) : (
                  <div className="space-y-3">
                    {contactMessages.map((msg) => (
                      <div key={msg.id} className="p-4 rounded-xl bg-[#FBF9F4] border border-[#DFD2BA]">
                        <p className="text-xs font-medium text-[#45637A]">
                          {msg.subject} · from {msg.name} ({msg.email})
                        </p>
                        <p className="text-sm mt-1">{msg.message}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SETTINGS & SECURITY */}
          {activeTab === 'settings' && (
            <div className="space-y-6">
              <form onSubmit={handleSaveSettings} className="bg-white border border-[#DFD2BA] rounded-xl p-6 space-y-4">
                <h2 className="font-serif font-normal text-2xl">Website Settings</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-[#45637A] mb-1">Website Name</label>
                    <input
                      type="text"
                      value={settingsForm.siteName}
                      onChange={(e) => setSettingsForm({ ...settingsForm, siteName: e.target.value })}
                      className="w-full px-3.5 py-2 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-[#45637A] mb-1">Tagline</label>
                    <input
                      type="text"
                      value={settingsForm.tagline}
                      onChange={(e) => setSettingsForm({ ...settingsForm, tagline: e.target.value })}
                      className="w-full px-3.5 py-2 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-[#45637A] mb-1">Contact Email</label>
                    <input
                      type="email"
                      value={settingsForm.contactEmail}
                      onChange={(e) => setSettingsForm({ ...settingsForm, contactEmail: e.target.value })}
                      className="w-full px-3.5 py-2 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-[#45637A] mb-1">Submissions Email</label>
                    <input
                      type="email"
                      value={settingsForm.submissionsEmail}
                      onChange={(e) => setSettingsForm({ ...settingsForm, submissionsEmail: e.target.value })}
                      className="w-full px-3.5 py-2 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={savingKey === 'settings'}
                  className="cursor-pointer inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-[#163B59] text-white text-xs uppercase tracking-[0.14em] font-semibold shadow-sm hover:bg-[#1E4D73] hover:shadow-md active:scale-[0.98] transition-all disabled:opacity-60"
                >
                  {savingKey === 'settings' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  <span>{savingKey === 'settings' ? 'Saving...' : 'Save Settings'}</span>
                </button>
              </form>

              {/* GOOGLE ANALYTICS & SEO SETUP */}
              <div className="bg-white border border-[#DFD2BA] rounded-xl p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-engraved text-[10px] uppercase tracking-[0.2em] text-[#7A6238] font-semibold">
                      Search &amp; Traffic Insights
                    </p>
                    <h2 className="font-serif font-normal text-2xl">SEO Setup &amp; Google Analytics</h2>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-[11px] font-semibold ${
                      gaMeasurementId
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-[#FBF9F4] text-[#7A6238] border border-[#D8C19B]'
                    }`}
                  >
                    {gaMeasurementId ? `GA4 Active (${gaMeasurementId})` : 'GA4 Not Set'}
                  </span>
                </div>

                <form onSubmit={handleSaveAnalyticsId} className="space-y-3">
                  <label className="block text-[11px] uppercase tracking-wider text-[#45637A]">
                    Google Analytics 4 Measurement ID
                  </label>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <input
                      type="text"
                      placeholder="G-XXXXXXXXXX"
                      value={gaMeasurementId}
                      onChange={(e) => setGaMeasurementId(e.target.value)}
                      className="flex-1 px-3.5 py-2 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md"
                    />
                    <button
                      type="submit"
                      disabled={savingKey === 'analytics'}
                      className="cursor-pointer inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-[#163B59] text-white text-xs uppercase tracking-[0.14em] font-semibold whitespace-nowrap shadow-sm hover:bg-[#1E4D73] hover:shadow-md active:scale-[0.98] transition-all disabled:opacity-60"
                    >
                      {savingKey === 'analytics' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Check className="w-3.5 h-3.5" />
                      )}
                      <span>{savingKey === 'analytics' ? 'Saving...' : 'Save Google Analytics'}</span>
                    </button>
                  </div>
                  {gaNotice && (
                    <p className="text-xs text-[#163B59] flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5" />
                      <span>{gaNotice}</span>
                    </p>
                  )}
                </form>

                <div className="pt-4 border-t border-[#EDE4D3] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[#2E4D66]">
                  <div className="p-3.5 rounded-lg bg-[#FBF9F4] border border-[#DFD2BA] space-y-1">
                    <p className="font-semibold text-[#163B59]">On-Page &amp; Social SEO Active</p>
                    <p>Dynamic page titles, meta descriptions, canonical links, OpenGraph, and Twitter cards update automatically for every article and category.</p>
                  </div>
                  <div className="p-3.5 rounded-lg bg-[#FBF9F4] border border-[#DFD2BA] space-y-1">
                    <p className="font-semibold text-[#163B59]">Crawler &amp; Schema Endpoints</p>
                    <p>Schema.org JSON-LD (Organization, WebSite, Article) is active, alongside live <span className="font-mono">/robots.txt</span> and <span className="font-mono">/sitemap.xml</span> feeds.</p>
                  </div>
                </div>
              </div>

              {adminToken && (
                <form onSubmit={handleChangeAdminPass} className="bg-white border border-[#DFD2BA] rounded-xl p-6 space-y-4">
                  <h2 className="font-serif font-normal text-2xl">Update Admin Passcode</h2>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <input
                      type="password"
                      minLength={8}
                      required
                      placeholder="New passcode (min 8 chars)"
                      value={newAdminPass}
                      onChange={(e) => setNewAdminPass(e.target.value)}
                      className="flex-1 px-3.5 py-2 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md"
                    />
                    <button
                      type="submit"
                      disabled={savingKey === 'passcode'}
                      className="cursor-pointer inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-[#163B59] text-white text-xs uppercase tracking-[0.14em] font-semibold shadow-sm hover:bg-[#1E4D73] hover:shadow-md active:scale-[0.98] transition-all disabled:opacity-60"
                    >
                      {savingKey === 'passcode' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Check className="w-3.5 h-3.5" />
                      )}
                      <span>{savingKey === 'passcode' ? 'Saving...' : 'Update Passcode'}</span>
                    </button>
                  </div>
                  {passNotice && (
                    <p className="text-xs text-[#163B59] flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" />
                      <span>{passNotice}</span>
                    </p>
                  )}
                </form>
              )}
            </div>
          )}
        </main>
      </div>

      {previewVideoModal && (
        <VideoPlayerModal video={previewVideoModal} onClose={() => setPreviewVideoModal(null)} />
      )}
    </div>
  );
}
