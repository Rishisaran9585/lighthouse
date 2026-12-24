import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { User, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  runTransaction,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  ADMIN_OWNER_EMAIL,
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  testFirestoreConnection,
} from '../lib/firebase';
import {
  TodayVerseSource,
  getLocalDateKey,
  resolveTodayVerse,
} from '../lib/dailyVerseRotation';
import {
  ArticleRecord,
  BIBLE_STUDY_BOOKS,
  BibleBookStudy,
  CategoryRecord,
  CommentRecord,
  CommunityRecord,
  DailyVerseRecord,
  INITIAL_CATEGORIES,
  INITIAL_COMMUNITIES,
  INITIAL_DAILY_VERSES,
  INITIAL_MEDIA,
  INITIAL_PRAYERS,
  INITIAL_QUESTIONS,
  INITIAL_SETTINGS,
  INITIAL_VIDEOS,
  MediaRecord,
  ORIGINAL_ARTICLES,
  PHOTOS,
  PrayerRecord,
  QuestionRecord,
  SiteSettingsRecord,
  VideoRecord,
} from '../data/lighthouseData';

export interface ContactSubmission {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  createdAt: string;
}

interface DeletedIdsMap {
  articles: string[];
  bibleStudies: string[];
  dailyVerses: string[];
  prayers: string[];
  videos: string[];
  media: string[];
  questions: string[];
}

const EMPTY_DELETED_IDS: DeletedIdsMap = {
  articles: [],
  bibleStudies: [],
  dailyVerses: [],
  prayers: [],
  videos: [],
  media: [],
  questions: [],
};

interface PersistedCmsState {
  initialized?: boolean;
  updatedAt?: string;
  deletedIds?: Partial<DeletedIdsMap>;
  articles?: ArticleRecord[];
  categories?: CategoryRecord[];
  bibleStudies?: BibleBookStudy[];
  dailyVerses?: DailyVerseRecord[];
  prayers?: PrayerRecord[];
  videos?: VideoRecord[];
  communities?: CommunityRecord[];
  questions?: QuestionRecord[];
  media?: MediaRecord[];
  settings?: SiteSettingsRecord;
}

const LOCAL_CMS_CACHE_KEY = 'lh_cms_state_v1';
const LOCAL_ENGAGEMENT_KEY = 'lh_engagement_v1';
const LOCAL_LIKED_ITEMS_KEY = 'lh_liked_items_v1';
const LOCAL_PENDING_COMMENTS_KEY = 'lh_pending_comments_v1';
const SESSION_VIEWED_ITEMS_KEY = 'lh_viewed_items_v1';

export type EngagementTargetType =
  | 'article'
  | 'video'
  | 'dailyVerse'
  | 'prayer'
  | 'bibleStudy'
  | 'question';

export interface EngagementRecord {
  targetType: EngagementTargetType;
  views: number;
  likes: number;
  updatedAt?: string;
}

export interface EngagementSummary {
  views: number;
  likes: number;
  commentCount: number;
  liked: boolean;
}

interface PlatformContextValue {
  authReady: boolean;
  user: User | null;
  isFirebaseAdmin: boolean;
  adminToken: string | null;
  isAdminSession: boolean;
  setAdminToken: (token: string | null) => void;
  signInAdminWithGoogle: () => Promise<void>;
  signOutAll: () => Promise<void>;

  articles: ArticleRecord[];
  categories: CategoryRecord[];
  bibleStudies: BibleBookStudy[];
  dailyVerses: DailyVerseRecord[];
  todayVerse: DailyVerseRecord;
  todayVerseSource: TodayVerseSource;
  setAutoDailyVerse: (verse: DailyVerseRecord | null) => void;
  prayers: PrayerRecord[];
  videos: VideoRecord[];
  communities: CommunityRecord[];
  questions: QuestionRecord[];
  comments: CommentRecord[];
  media: MediaRecord[];
  settings: SiteSettingsRecord;
  contactMessages: ContactSubmission[];
  savedArticleIds: string[];
  joinedCommunityIds: string[];
  readingHistory: string[];
  likedIds: string[];
  engagement: Record<string, EngagementRecord>;
  loadingData: boolean;
  firestoreSeeded: boolean;

  recordArticleView: (articleId: string) => void;
  recordEngagementView: (targetType: EngagementTargetType, itemId: string) => void;
  toggleLike: (targetType: EngagementTargetType, itemId: string) => Promise<void>;
  getEngagementStats: (itemId: string, baseViews?: number) => EngagementSummary;
  getCommentsForItem: (itemId: string) => CommentRecord[];
  toggleSaveArticle: (articleId: string) => void;
  toggleJoinCommunity: (communityId: string) => void;
  submitComment: (articleId: string, articleTitle: string, authorName: string, body: string) => Promise<void>;
  submitQuestion: (payload: { name: string; email: string; category: string; question: string }) => Promise<void>;
  submitContactMessage: (payload: { name: string; email: string; subject: string; message: string }) => Promise<void>;
  subscribeNewsletter: (email: string) => Promise<void>;

  // Admin CRUD actions
  refreshAllData: () => Promise<void>;
  ensureMediaLoaded: () => Promise<void>;
  seedArchiveToFirestore: () => Promise<void>;
  saveArticle: (article: ArticleRecord) => Promise<void>;
  deleteArticle: (articleId: string) => Promise<void>;
  saveCategory: (cat: CategoryRecord) => Promise<void>;
  saveBibleStudy: (study: BibleBookStudy) => Promise<void>;
  deleteBibleStudy: (studyId: string) => Promise<void>;
  saveDailyVerse: (verse: DailyVerseRecord) => Promise<void>;
  deleteDailyVerse: (verseId: string) => Promise<void>;
  savePrayer: (prayer: PrayerRecord) => Promise<void>;
  deletePrayer: (prayerId: string) => Promise<void>;
  saveVideo: (video: VideoRecord) => Promise<void>;
  deleteVideo: (videoId: string) => Promise<void>;
  moderateComment: (commentId: string, status: 'approved' | 'rejected') => Promise<void>;
  answerQuestion: (questionId: string, answer: string) => Promise<void>;
  addMediaAsset: (asset: MediaRecord) => Promise<void>;
  deleteMediaAsset: (mediaId: string) => Promise<void>;
  saveSettings: (nextSettings: SiteSettingsRecord) => Promise<void>;
}

const PlatformContext = createContext<PlatformContextValue | null>(null);

function readLocalCmsCache(): PersistedCmsState | null {
  try {
    const raw = localStorage.getItem(LOCAL_CMS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedCmsState;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function writeLocalCmsCache(state: PersistedCmsState): void {
  try {
    const slimMedia = Array.isArray(state.media)
      ? state.media.map((m) =>
          m.url.startsWith('data:') && m.url.length > 4000
            ? { ...m, url: `/api/media-image/${m.id}` }
            : m
        )
      : state.media;
    localStorage.setItem(LOCAL_CMS_CACHE_KEY, JSON.stringify({ ...state, media: slimMedia }));
  } catch {
    // Ignore storage quota errors
  }
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

function normalizeDeletedIds(raw?: Partial<DeletedIdsMap>): DeletedIdsMap {
  return {
    articles: Array.isArray(raw?.articles) ? raw.articles : [],
    bibleStudies: Array.isArray(raw?.bibleStudies) ? raw.bibleStudies : [],
    dailyVerses: Array.isArray(raw?.dailyVerses) ? raw.dailyVerses : [],
    prayers: Array.isArray(raw?.prayers) ? raw.prayers : [],
    videos: Array.isArray(raw?.videos) ? raw.videos : [],
    media: Array.isArray(raw?.media) ? raw.media : [],
    questions: Array.isArray(raw?.questions) ? raw.questions : [],
  };
}

function mergeWithPasscodeOverlay<T extends { id: string }>(
  primaryList: T[],
  overlayList: T[] | undefined,
  deletedIds: string[],
  useOverlayList: boolean
): T[] {
  const deletedSet = new Set(deletedIds);
  if (useOverlayList && overlayList) {
    return overlayList.filter((item) => !deletedSet.has(item.id));
  }
  if (!overlayList || overlayList.length === 0) {
    return primaryList.filter((item) => !deletedSet.has(item.id));
  }
  // Keep any newer passcode-added/edited items while filtering out deleted IDs
  const overlayById = new Map(overlayList.map((item) => [item.id, item]));
  const merged = primaryList
    .filter((item) => !deletedSet.has(item.id))
    .map((item) => {
      const overlayItem = overlayById.get(item.id);
      if (!overlayItem) return item;
      const itemUpdated = (item as { updatedAt?: string }).updatedAt || '';
      const overlayUpdated = (overlayItem as { updatedAt?: string }).updatedAt || '';
      if (itemUpdated && (!overlayUpdated || itemUpdated > overlayUpdated)) {
        return item;
      }
      return overlayItem;
    });
  const existingIds = new Set(merged.map((item) => item.id));
  for (const item of overlayList) {
    if (!existingIds.has(item.id) && !deletedSet.has(item.id)) {
      merged.unshift(item);
    }
  }
  return merged;
}

function upgradeDefaultArticleArtwork(list: ArticleRecord[]): ArticleRecord[] {
  return list.map((art) => {
    if (art.id === 'art-1-the-restoration' && (!art.imageUrl || art.imageUrl === PHOTOS.inspirational)) {
      return { ...art, imageUrl: PHOTOS.theRestoration };
    }
    if (art.id === 'art-8-the-creation-within' && (!art.imageUrl || art.imageUrl === PHOTOS.faithPsalms)) {
      return { ...art, imageUrl: PHOTOS.theCreationWithin };
    }
    return art;
  });
}

function ensureDefaultGalleryMedia(list: MediaRecord[], deletedIds: string[]): MediaRecord[] {
  const defaultGalleryId = 'media-gallery-lighthouse-milky-way';
  if (deletedIds.includes(defaultGalleryId)) {
    return list;
  }
  if (list.some((m) => m.id === defaultGalleryId)) {
    return list;
  }
  const seedItem = INITIAL_MEDIA.find((m) => m.id === defaultGalleryId);
  return seedItem ? [...list, seedItem] : list;
}

function upgradeDefaultCategoryArtwork(list: CategoryRecord[]): CategoryRecord[] {
  return list.map((cat) => {
    if (cat.id === 'questions' && (!cat.imageUrl || cat.imageUrl === PHOTOS.wisdom)) {
      return { ...cat, imageUrl: PHOTOS.questions };
    }
    return cat;
  });
}

export function PlatformProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [adminToken, setAdminTokenState] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem('lh_admin_token');
    } catch {
      return null;
    }
  });

  const setAdminToken = useCallback((token: string | null) => {
    setAdminTokenState(token);
    try {
      if (token) {
        sessionStorage.setItem('lh_admin_token', token);
      } else {
        sessionStorage.removeItem('lh_admin_token');
      }
    } catch {
      // Ignore storage limits
    }
  }, []);

  const [articles, setArticles] = useState<ArticleRecord[]>(ORIGINAL_ARTICLES);
  const [categories, setCategories] = useState<CategoryRecord[]>(INITIAL_CATEGORIES);
  const [bibleStudies, setBibleStudies] = useState<BibleBookStudy[]>(BIBLE_STUDY_BOOKS);
  const [dailyVerses, setDailyVerses] = useState<DailyVerseRecord[]>(INITIAL_DAILY_VERSES);
  const [todayDateKey, setTodayDateKey] = useState<string>(() => getLocalDateKey());
  const [autoDailyVerse, setAutoDailyVerse] = useState<DailyVerseRecord | null>(null);
  const [prayers, setPrayers] = useState<PrayerRecord[]>(INITIAL_PRAYERS);
  const [videos, setVideos] = useState<VideoRecord[]>(INITIAL_VIDEOS);
  const [communities, setCommunities] = useState<CommunityRecord[]>(INITIAL_COMMUNITIES);
  const [questions, setQuestions] = useState<QuestionRecord[]>(INITIAL_QUESTIONS);
  const [comments, setComments] = useState<CommentRecord[]>([]);
  const [media, setMedia] = useState<MediaRecord[]>(INITIAL_MEDIA);
  const [settings, setSettings] = useState<SiteSettingsRecord>(INITIAL_SETTINGS);
  const [contactMessages, setContactMessages] = useState<ContactSubmission[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [firestoreSeeded, setFirestoreSeeded] = useState(false);
  const mediaLoadedRef = useRef(false);
  const mediaLoadPromiseRef = useRef<Promise<void> | null>(null);
  const fallbackCmsRef = useRef<PersistedCmsState | null>(null);

  const liveRef = useRef({
    articles: ORIGINAL_ARTICLES,
    categories: INITIAL_CATEGORIES,
    bibleStudies: BIBLE_STUDY_BOOKS,
    dailyVerses: INITIAL_DAILY_VERSES,
    prayers: INITIAL_PRAYERS,
    videos: INITIAL_VIDEOS,
    communities: INITIAL_COMMUNITIES,
    questions: INITIAL_QUESTIONS,
    media: INITIAL_MEDIA,
    settings: INITIAL_SETTINGS,
    deletedIds: { ...EMPTY_DELETED_IDS },
    firestoreSeeded: false,
  });

  liveRef.current = {
    ...liveRef.current,
    articles,
    categories,
    bibleStudies,
    dailyVerses,
    prayers,
    videos,
    communities,
    questions,
    media,
    settings,
    firestoreSeeded,
  };

  const [savedArticleIds, setSavedArticleIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('lh_saved_articles');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const [joinedCommunityIds, setJoinedCommunityIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('lh_joined_communities');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const [readingHistory, setReadingHistory] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('lh_reading_history');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const [likedIds, setLikedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_LIKED_ITEMS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const [engagement, setEngagement] = useState<Record<string, EngagementRecord>>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_ENGAGEMENT_KEY);
      return raw ? (JSON.parse(raw) as Record<string, EngagementRecord>) : {};
    } catch {
      return {};
    }
  });

  const [localPendingComments, setLocalPendingComments] = useState<CommentRecord[]>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_PENDING_COMMENTS_KEY);
      return raw ? (JSON.parse(raw) as CommentRecord[]) : [];
    } catch {
      return [];
    }
  });

  const isFirebaseAdmin = Boolean(
    user?.emailVerified && user?.email?.toLowerCase() === ADMIN_OWNER_EMAIL.toLowerCase()
  );
  const isAdminSession = isFirebaseAdmin || Boolean(adminToken);

  const persistCmsSnapshot = useCallback(
    async (
      partial: Partial<PersistedCmsState>,
      options?: { mediaUpsert?: MediaRecord; mediaDeleteId?: string }
    ) => {
      const nextDeleted = partial.deletedIds
        ? normalizeDeletedIds(partial.deletedIds)
        : liveRef.current.deletedIds;
      liveRef.current.deletedIds = nextDeleted;

      const updatedAt = new Date().toISOString();
      const localSnapshot: PersistedCmsState = {
        initialized: true,
        updatedAt,
        deletedIds: nextDeleted,
        articles: partial.articles ?? liveRef.current.articles,
        categories: partial.categories ?? liveRef.current.categories,
        bibleStudies: partial.bibleStudies ?? liveRef.current.bibleStudies,
        dailyVerses: partial.dailyVerses ?? liveRef.current.dailyVerses,
        prayers: partial.prayers ?? liveRef.current.prayers,
        videos: partial.videos ?? liveRef.current.videos,
        communities: partial.communities ?? liveRef.current.communities,
        questions: partial.questions ?? liveRef.current.questions,
        media: partial.media ?? liveRef.current.media,
        settings: partial.settings ?? liveRef.current.settings,
      };
      writeLocalCmsCache(localSnapshot);

      if (adminToken) {
        // Send only changed fields so we never re-upload megabytes of unrelated base64 media over HTTP/2
        const remoteDelta: PersistedCmsState = {
          initialized: true,
          updatedAt,
          ...(partial.deletedIds ? { deletedIds: nextDeleted } : {}),
          ...(partial.articles ? { articles: partial.articles } : {}),
          ...(partial.categories ? { categories: partial.categories } : {}),
          ...(partial.bibleStudies ? { bibleStudies: partial.bibleStudies } : {}),
          ...(partial.dailyVerses ? { dailyVerses: partial.dailyVerses } : {}),
          ...(partial.prayers ? { prayers: partial.prayers } : {}),
          ...(partial.videos ? { videos: partial.videos } : {}),
          ...(partial.communities ? { communities: partial.communities } : {}),
          ...(partial.questions ? { questions: partial.questions } : {}),
          ...(partial.settings ? { settings: partial.settings } : {}),
          ...(!options?.mediaUpsert && !options?.mediaDeleteId && partial.media
            ? {
                media: partial.media.map((m) =>
                  m.url.startsWith('data:') && m.url.length > 4000
                    ? { ...m, url: `/api/media-image/${m.id}` }
                    : m
                ),
              }
            : {}),
        };

        try {
          const res = await fetch('/api/admin/cms-state', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${adminToken}`,
            },
            body: JSON.stringify({
              state: remoteDelta,
              ...(options?.mediaUpsert ? { mediaUpsert: options.mediaUpsert } : {}),
              ...(options?.mediaDeleteId ? { mediaDeleteId: options.mediaDeleteId } : {}),
            }),
          });
          if (!res.ok) {
            if (res.status === 401) {
              setAdminToken(null);
              if (!isFirebaseAdmin) {
                throw new Error('Your admin passcode session expired. Please sign in again to save.');
              }
            } else if (!isFirebaseAdmin) {
              const data = (await res.json().catch(() => ({}))) as { error?: string };
              throw new Error(data.error || `Unable to save changes to the server (HTTP ${res.status}).`);
            }
          }
        } catch (err) {
          if (!isFirebaseAdmin) {
            throw err instanceof Error ? err : new Error('Network error while saving changes to the server.');
          }
        }
      }
    },
    [adminToken, isFirebaseAdmin, setAdminToken]
  );

  const syncSnapshotToFirestore = useCallback(
    async (snapshot: {
      articles: ArticleRecord[];
      categories: CategoryRecord[];
      bibleStudies: BibleBookStudy[];
      dailyVerses: DailyVerseRecord[];
      prayers: PrayerRecord[];
      videos: VideoRecord[];
      communities: CommunityRecord[];
      questions: QuestionRecord[];
      media: MediaRecord[];
      settings: SiteSettingsRecord;
      deletedIds?: DeletedIdsMap;
    }) => {
      const deleted = snapshot.deletedIds || EMPTY_DELETED_IDS;
      await Promise.all([
        ...snapshot.articles.map((art) => {
          const { id, ...rest } = art;
          return setDoc(doc(db, 'articles', id), stripUndefined(rest));
        }),
        ...deleted.articles.map((id) => deleteDoc(doc(db, 'articles', id)).catch(() => undefined)),
        ...snapshot.categories.map((cat) => {
          const { id, ...rest } = cat;
          return setDoc(doc(db, 'categories', id), stripUndefined(rest));
        }),
        ...snapshot.bibleStudies.map((study) => {
          const { id, ...rest } = study;
          return setDoc(doc(db, 'bibleStudies', id), stripUndefined(rest));
        }),
        ...deleted.bibleStudies.map((id) => deleteDoc(doc(db, 'bibleStudies', id)).catch(() => undefined)),
        ...snapshot.dailyVerses.map((v) => {
          const { id, ...rest } = v;
          return setDoc(doc(db, 'dailyVerses', id), stripUndefined(rest));
        }),
        ...deleted.dailyVerses.map((id) => deleteDoc(doc(db, 'dailyVerses', id)).catch(() => undefined)),
        ...snapshot.prayers.map((p) => {
          const { id, ...rest } = p;
          return setDoc(doc(db, 'prayers', id), stripUndefined(rest));
        }),
        ...deleted.prayers.map((id) => deleteDoc(doc(db, 'prayers', id)).catch(() => undefined)),
        ...snapshot.videos.map((v) => {
          const { id, ...rest } = v;
          return setDoc(doc(db, 'videos', id), stripUndefined(rest));
        }),
        ...deleted.videos.map((id) => deleteDoc(doc(db, 'videos', id)).catch(() => undefined)),
        ...snapshot.communities.map((c) => {
          const { id, ...rest } = c;
          return setDoc(doc(db, 'communities', id), stripUndefined(rest));
        }),
        ...snapshot.questions.map((qItem) => {
          const { id, ...rest } = qItem;
          return setDoc(doc(db, 'questions', id), stripUndefined(rest));
        }),
        ...deleted.questions.map((id) => deleteDoc(doc(db, 'questions', id)).catch(() => undefined)),
        ...snapshot.media.map((m) => {
          const { id, ...rest } = m;
          return setDoc(doc(db, 'media', id), stripUndefined(rest));
        }),
        ...deleted.media.map((id) => deleteDoc(doc(db, 'media', id)).catch(() => undefined)),
        setDoc(doc(db, 'settings', 'site'), stripUndefined({ ...snapshot.settings })),
      ]);
      liveRef.current.deletedIds = { ...EMPTY_DELETED_IDS };
      liveRef.current.firestoreSeeded = true;
      setFirestoreSeeded(true);
      await persistCmsSnapshot({ ...snapshot, deletedIds: { ...EMPTY_DELETED_IDS } });
    },
    [persistCmsSnapshot]
  );

  const loadCollections = useCallback(async (firebaseAdminActive: boolean, forceFresh = false) => {
    setLoadingData(true);
    const serverCmsPromise: Promise<PersistedCmsState | null> = fetch('/api/cms-state')
      .then(async (r) => (r.ok ? ((await r.json()) as { state?: PersistedCmsState | null }) : { state: null }))
      .then((d) => d.state || null)
      .catch(() => null);
    try {
      type RawArchiveData = {
        articles: ArticleRecord[];
        categories: CategoryRecord[];
        bibleStudies: BibleBookStudy[];
        dailyVerses: DailyVerseRecord[];
        prayers: PrayerRecord[];
        videos: VideoRecord[];
        communities: CommunityRecord[];
        questions: QuestionRecord[];
        comments: CommentRecord[];
        settings: SiteSettingsRecord[];
        engagement: Array<Partial<EngagementRecord> & { id: string }>;
      };

      const serverCmsTask = serverCmsPromise;
      let rawData: RawArchiveData | null = null;

      // For public visitors, fetch live Firestore collections through same-origin HTTPS REST first
      // to avoid browser WebChannel 10s timeouts behind proxies or restrictive networks.
      if (!firebaseAdminActive) {
        try {
          const archiveRes = await fetch(
            forceFresh ? '/api/public-archive?fresh=1' : '/api/public-archive'
          );
          if (archiveRes.ok) {
            const parsed = (await archiveRes.json()) as { ok?: boolean; data?: RawArchiveData };
            if (parsed?.ok && parsed.data) {
              rawData = parsed.data;
            }
          }
        } catch {
          rawData = null;
        }
      } else {
        void testFirestoreConnection();
      }

      if (!rawData) {
        const articlesQuery = firebaseAdminActive
          ? query(collection(db, 'articles'), limit(100))
          : query(collection(db, 'articles'), where('status', '==', 'published'), limit(100));

        const videosQuery = firebaseAdminActive
          ? query(collection(db, 'videos'), limit(50))
          : query(collection(db, 'videos'), where('published', '==', true), limit(50));

        const questionsQuery = firebaseAdminActive
          ? query(collection(db, 'questions'), limit(60))
          : query(collection(db, 'questions'), where('status', '==', 'answered'), limit(60));

        const commentsQuery = firebaseAdminActive
          ? query(collection(db, 'comments'), limit(250))
          : query(collection(db, 'comments'), where('status', '==', 'approved'), limit(250));

        const [
          artSnap,
          catSnap,
          studySnap,
          verseSnap,
          prayerSnap,
          vidSnap,
          commSnap,
          qSnap,
          cSnap,
          settingsSnap,
          engSnap,
        ] = await Promise.all([
          getDocs(articlesQuery),
          getDocs(query(collection(db, 'categories'), limit(25))),
          getDocs(query(collection(db, 'bibleStudies'), limit(60))),
          getDocs(query(collection(db, 'dailyVerses'), limit(30))),
          getDocs(query(collection(db, 'prayers'), limit(50))),
          getDocs(videosQuery),
          getDocs(query(collection(db, 'communities'), limit(20))),
          getDocs(questionsQuery),
          getDocs(commentsQuery),
          getDocs(query(collection(db, 'settings'), limit(5))),
          getDocs(query(collection(db, 'engagement'), limit(300))).catch(() => null),
        ]);

        rawData = {
          articles: artSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ArticleRecord, 'id'>) })),
          categories: catSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CategoryRecord, 'id'>) })),
          bibleStudies: studySnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BibleBookStudy, 'id'>) })),
          dailyVerses: verseSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DailyVerseRecord, 'id'>) })),
          prayers: prayerSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PrayerRecord, 'id'>) })),
          videos: vidSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VideoRecord, 'id'>) })),
          communities: commSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CommunityRecord, 'id'>) })),
          questions: qSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<QuestionRecord, 'id'>) })),
          comments: cSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CommentRecord, 'id'>) })),
          settings: settingsSnap.docs.map((d) => d.data() as SiteSettingsRecord),
          engagement: engSnap
            ? engSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Partial<EngagementRecord>) }))
            : [],
        };
      }

      const serverCms = await serverCmsTask;

      if (rawData.engagement.length > 0) {
        setEngagement((prev) => {
          const next = { ...prev };
          for (const data of rawData.engagement) {
            if (data.targetType && data.id) {
              next[data.id] = {
                targetType: data.targetType,
                views: typeof data.views === 'number' ? data.views : 0,
                likes: typeof data.likes === 'number' ? data.likes : 0,
                updatedAt: data.updatedAt,
              };
            }
          }
          try {
            localStorage.setItem(LOCAL_ENGAGEMENT_KEY, JSON.stringify(next));
          } catch {
            // Ignore storage limits
          }
          return next;
        });
      }

      const localCms = readLocalCmsCache();
      const serverTime = serverCms?.updatedAt || '';
      const localTime = localCms?.updatedAt || '';
      const fallbackCms =
        serverCms && localCms
          ? localTime > serverTime
            ? localCms
            : serverCms
          : serverCms || localCms;
      const deleted = normalizeDeletedIds(fallbackCms?.deletedIds);
      liveRef.current.deletedIds = deleted;
      fallbackCmsRef.current = fallbackCms;
      const hasPasscodeOverlay = Boolean(fallbackCms?.initialized);

      const hasSettingsDoc = rawData.settings.length > 0;
      const hasFirestoreArchive =
        hasSettingsDoc ||
        rawData.articles.length > 0 ||
        rawData.videos.length > 0 ||
        rawData.bibleStudies.length > 0 ||
        rawData.dailyVerses.length > 0 ||
        rawData.prayers.length > 0;

      if (hasFirestoreArchive) {
        setFirestoreSeeded(true);
        liveRef.current.firestoreSeeded = true;

        const baseArticles =
          rawData.articles.length > 0
            ? [...rawData.articles].sort((a, b) => b.publishedDate.localeCompare(a.publishedDate))
            : hasSettingsDoc
              ? []
              : ORIGINAL_ARTICLES;
        setArticles(
          upgradeDefaultArticleArtwork(
            mergeWithPasscodeOverlay(baseArticles, fallbackCms?.articles, deleted.articles, false)
          ).sort((a, b) => b.publishedDate.localeCompare(a.publishedDate))
        );

        const baseCats =
          rawData.categories.length > 0
            ? [...rawData.categories].sort((a, b) => a.order - b.order)
            : INITIAL_CATEGORIES;
        setCategories(
          upgradeDefaultCategoryArtwork(
            mergeWithPasscodeOverlay(baseCats, fallbackCms?.categories, [], false)
          )
        );

        const baseStudies =
          rawData.bibleStudies.length > 0
            ? rawData.bibleStudies
            : hasSettingsDoc
              ? []
              : BIBLE_STUDY_BOOKS;
        setBibleStudies(mergeWithPasscodeOverlay(baseStudies, fallbackCms?.bibleStudies, deleted.bibleStudies, false));

        const baseVerses =
          rawData.dailyVerses.length > 0
            ? [...rawData.dailyVerses].sort((a, b) => b.scheduledDate.localeCompare(a.scheduledDate))
            : hasSettingsDoc
              ? []
              : INITIAL_DAILY_VERSES;
        setDailyVerses(mergeWithPasscodeOverlay(baseVerses, fallbackCms?.dailyVerses, deleted.dailyVerses, false));

        const basePrayers =
          rawData.prayers.length > 0
            ? rawData.prayers
            : hasSettingsDoc
              ? []
              : INITIAL_PRAYERS;
        setPrayers(mergeWithPasscodeOverlay(basePrayers, fallbackCms?.prayers, deleted.prayers, false));

        const baseVideos =
          rawData.videos.length > 0
            ? rawData.videos
            : hasSettingsDoc
              ? []
              : INITIAL_VIDEOS;
        setVideos(mergeWithPasscodeOverlay(baseVideos, fallbackCms?.videos, deleted.videos, false));

        const baseComms =
          rawData.communities.length > 0 ? rawData.communities : INITIAL_COMMUNITIES;
        setCommunities(mergeWithPasscodeOverlay(baseComms, fallbackCms?.communities, [], false));

        const baseQs =
          rawData.questions.length > 0
            ? rawData.questions
            : hasSettingsDoc
              ? []
              : INITIAL_QUESTIONS;
        setQuestions(mergeWithPasscodeOverlay(baseQs, fallbackCms?.questions, deleted.questions, false));

        if (rawData.comments.length > 0) {
          setComments(rawData.comments);
        }

        if (!mediaLoadedRef.current) {
          setMedia(
            ensureDefaultGalleryMedia(
              mergeWithPasscodeOverlay(INITIAL_MEDIA, fallbackCms?.media, deleted.media, hasPasscodeOverlay),
              deleted.media
            )
          );
        }

        if (hasSettingsDoc) {
          setSettings(fallbackCms?.settings ?? rawData.settings[0]);
        } else if (fallbackCms?.settings) {
          setSettings(fallbackCms.settings);
        }
      } else {
        setFirestoreSeeded(false);
        liveRef.current.firestoreSeeded = false;
        setArticles(
          upgradeDefaultArticleArtwork(
            mergeWithPasscodeOverlay(ORIGINAL_ARTICLES, fallbackCms?.articles, deleted.articles, hasPasscodeOverlay)
          )
        );
        setCategories(
          upgradeDefaultCategoryArtwork(
            mergeWithPasscodeOverlay(INITIAL_CATEGORIES, fallbackCms?.categories, [], hasPasscodeOverlay)
          )
        );
        setBibleStudies(mergeWithPasscodeOverlay(BIBLE_STUDY_BOOKS, fallbackCms?.bibleStudies, deleted.bibleStudies, hasPasscodeOverlay));
        setDailyVerses(mergeWithPasscodeOverlay(INITIAL_DAILY_VERSES, fallbackCms?.dailyVerses, deleted.dailyVerses, hasPasscodeOverlay));
        setPrayers(mergeWithPasscodeOverlay(INITIAL_PRAYERS, fallbackCms?.prayers, deleted.prayers, hasPasscodeOverlay));
        setVideos(mergeWithPasscodeOverlay(INITIAL_VIDEOS, fallbackCms?.videos, deleted.videos, hasPasscodeOverlay));
        setCommunities(mergeWithPasscodeOverlay(INITIAL_COMMUNITIES, fallbackCms?.communities, [], hasPasscodeOverlay));
        setQuestions(mergeWithPasscodeOverlay(INITIAL_QUESTIONS, fallbackCms?.questions, deleted.questions, hasPasscodeOverlay));
        setMedia(
          ensureDefaultGalleryMedia(
            mergeWithPasscodeOverlay(INITIAL_MEDIA, fallbackCms?.media, deleted.media, hasPasscodeOverlay),
            deleted.media
          )
        );
        setSettings(fallbackCms?.settings ?? INITIAL_SETTINGS);
      }

      if (firebaseAdminActive) {
        const msgSnap = await getDocs(query(collection(db, 'contactMessages'), limit(50)));
        setContactMessages(
          msgSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ContactSubmission, 'id'>) }))
        );
      }
    } catch (error) {
      console.warn('Using fallback editorial archive:', error);
      const serverCms = await serverCmsPromise;
      const localCms = readLocalCmsCache();
      const serverTime = serverCms?.updatedAt || '';
      const localTime = localCms?.updatedAt || '';
      const fallbackCms =
        serverCms && localCms
          ? localTime > serverTime
            ? localCms
            : serverCms
          : serverCms || localCms;
      if (fallbackCms?.initialized) {
        const deleted = normalizeDeletedIds(fallbackCms.deletedIds);
        setArticles(
          upgradeDefaultArticleArtwork(
            (fallbackCms.articles ?? ORIGINAL_ARTICLES).filter((a) => !deleted.articles.includes(a.id))
          )
        );
        setCategories(upgradeDefaultCategoryArtwork(fallbackCms.categories ?? INITIAL_CATEGORIES));
        setBibleStudies((fallbackCms.bibleStudies ?? BIBLE_STUDY_BOOKS).filter((b) => !deleted.bibleStudies.includes(b.id)));
        setDailyVerses((fallbackCms.dailyVerses ?? INITIAL_DAILY_VERSES).filter((v) => !deleted.dailyVerses.includes(v.id)));
        setPrayers((fallbackCms.prayers ?? INITIAL_PRAYERS).filter((p) => !deleted.prayers.includes(p.id)));
        setVideos((fallbackCms.videos ?? INITIAL_VIDEOS).filter((v) => !deleted.videos.includes(v.id)));
        setCommunities(fallbackCms.communities ?? INITIAL_COMMUNITIES);
        setQuestions((fallbackCms.questions ?? INITIAL_QUESTIONS).filter((qItem) => !deleted.questions.includes(qItem.id)));
        setMedia(
          ensureDefaultGalleryMedia(
            (fallbackCms.media ?? INITIAL_MEDIA).filter((m) => !deleted.media.includes(m.id)),
            deleted.media
          )
        );
        setSettings(fallbackCms.settings ?? INITIAL_SETTINGS);
      }
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      const adminActive = Boolean(
        nextUser?.emailVerified && nextUser?.email?.toLowerCase() === ADMIN_OWNER_EMAIL.toLowerCase()
      );
      await loadCollections(adminActive);
    });
    return () => unsub();
  }, [loadCollections]);

  const signInAdminWithGoogle = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const signOutAll = async () => {
    setAdminToken(null);
    if (auth.currentUser) {
      await signOut(auth);
    }
  };

  const persistEngagementMap = useCallback((next: Record<string, EngagementRecord>) => {
    try {
      localStorage.setItem(LOCAL_ENGAGEMENT_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage limits
    }
  }, []);

  const recordEngagementView = useCallback(
    (targetType: EngagementTargetType, itemId: string) => {
      const cleanId = itemId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
      if (!cleanId) return;

      if (targetType === 'article') {
        setReadingHistory((prev) => {
          const next = [cleanId, ...prev.filter((id) => id !== cleanId)].slice(0, 20);
          try {
            localStorage.setItem('lh_reading_history', JSON.stringify(next));
          } catch {
            // Ignore storage limits
          }
          return next;
        });
      }

      let alreadyViewedThisSession = false;
      try {
        const raw = sessionStorage.getItem(SESSION_VIEWED_ITEMS_KEY);
        const viewed: string[] = raw ? JSON.parse(raw) : [];
        if (viewed.includes(cleanId)) {
          alreadyViewedThisSession = true;
        } else {
          sessionStorage.setItem(SESSION_VIEWED_ITEMS_KEY, JSON.stringify([...viewed, cleanId].slice(-200)));
        }
      } catch {
        // Proceed if sessionStorage is unavailable
      }
      if (alreadyViewedThisSession) return;

      setEngagement((prev) => {
        const cur = prev[cleanId];
        const next: Record<string, EngagementRecord> = {
          ...prev,
          [cleanId]: {
            targetType,
            views: (cur?.views || 0) + 1,
            likes: cur?.likes || 0,
            updatedAt: new Date().toISOString(),
          },
        };
        persistEngagementMap(next);
        return next;
      });

      const engRef = doc(db, 'engagement', cleanId);
      void runTransaction(db, async (tx) => {
        const snap = await tx.get(engRef);
        const now = new Date().toISOString();
        if (!snap.exists()) {
          tx.set(engRef, {
            targetType,
            views: 1,
            likes: 0,
            updatedAt: now,
          });
        } else {
          const data = snap.data() as Partial<EngagementRecord>;
          tx.update(engRef, {
            views: (typeof data.views === 'number' ? data.views : 0) + 1,
            updatedAt: now,
          });
        }
      }).catch(() => {
        // Local count remains updated even if offline or blocked
      });
    },
    [persistEngagementMap]
  );

  const recordArticleView = useCallback(
    (articleId: string) => {
      recordEngagementView('article', articleId);
    },
    [recordEngagementView]
  );

  const toggleLike = useCallback(
    async (targetType: EngagementTargetType, itemId: string) => {
      const cleanId = itemId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
      if (!cleanId) return;

      const currentlyLiked = likedIds.includes(cleanId);
      const delta = currentlyLiked ? -1 : 1;
      const nextLiked = currentlyLiked
        ? likedIds.filter((id) => id !== cleanId)
        : [cleanId, ...likedIds];

      setLikedIds(nextLiked);
      try {
        localStorage.setItem(LOCAL_LIKED_ITEMS_KEY, JSON.stringify(nextLiked));
      } catch {
        // Ignore storage limits
      }

      setEngagement((prev) => {
        const cur = prev[cleanId];
        const nextLikes = Math.max(0, (cur?.likes || 0) + delta);
        const next: Record<string, EngagementRecord> = {
          ...prev,
          [cleanId]: {
            targetType,
            views: cur?.views || 0,
            likes: nextLikes,
            updatedAt: new Date().toISOString(),
          },
        };
        persistEngagementMap(next);
        return next;
      });

      const engRef = doc(db, 'engagement', cleanId);
      try {
        await runTransaction(db, async (tx) => {
          const snap = await tx.get(engRef);
          const now = new Date().toISOString();
          if (!snap.exists()) {
            tx.set(engRef, {
              targetType,
              views: 0,
              likes: delta > 0 ? 1 : 0,
              updatedAt: now,
            });
          } else {
            const data = snap.data() as Partial<EngagementRecord>;
            const currentLikes = typeof data.likes === 'number' ? data.likes : 0;
            tx.update(engRef, {
              likes: Math.max(0, currentLikes + delta),
              updatedAt: now,
            });
          }
        });
      } catch {
        // Local state preserved if offline
      }
    },
    [likedIds, persistEngagementMap]
  );

  const getCommentsForItem = useCallback(
    (itemId: string): CommentRecord[] => {
      const cleanId = itemId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
      const remoteVisible = comments.filter(
        (c) => c.articleId === cleanId && c.status === 'approved'
      );
      const remoteAllIds = new Set(comments.map((c) => c.id));
      const pendingLocal = localPendingComments.filter(
        (c) => c.articleId === cleanId && !remoteAllIds.has(c.id)
      );
      return [...pendingLocal, ...remoteVisible].sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
      );
    },
    [comments, localPendingComments]
  );

  const getEngagementStats = useCallback(
    (itemId: string, baseViews = 0): EngagementSummary => {
      const cleanId = itemId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
      const rec = engagement[cleanId];
      const views = (baseViews || 0) + (rec?.views || 0);
      const likes = rec?.likes || 0;
      const commentCount = getCommentsForItem(cleanId).length;
      return {
        views,
        likes,
        commentCount,
        liked: likedIds.includes(cleanId),
      };
    },
    [engagement, getCommentsForItem, likedIds]
  );

  const toggleSaveArticle = (articleId: string) => {
    setSavedArticleIds((prev) => {
      const next = prev.includes(articleId)
        ? prev.filter((id) => id !== articleId)
        : [articleId, ...prev];
      try {
        localStorage.setItem('lh_saved_articles', JSON.stringify(next));
      } catch {
        // Ignore storage limits
      }
      return next;
    });
  };

  const toggleJoinCommunity = (communityId: string) => {
    setJoinedCommunityIds((prev) => {
      const next = prev.includes(communityId)
        ? prev.filter((id) => id !== communityId)
        : [communityId, ...prev];
      try {
        localStorage.setItem('lh_joined_communities', JSON.stringify(next));
      } catch {
        // Ignore storage limits
      }
      return next;
    });
  };

  const submitComment = async (
    articleId: string,
    articleTitle: string,
    authorName: string,
    body: string
  ) => {
    const cleanTargetId = articleId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
    const id = `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const payload: CommentRecord = {
      id,
      articleId: cleanTargetId,
      articleTitle: articleTitle.trim().slice(0, 180) || 'Reflection',
      authorUid: user?.uid || 'guest',
      authorName: authorName.trim().slice(0, 100) || 'Reader',
      body: body.trim().slice(0, 2000),
      status: 'approved',
      createdAt: new Date().toISOString(),
    };
    try {
      await setDoc(doc(db, 'comments', id), {
        articleId: payload.articleId,
        articleTitle: payload.articleTitle,
        authorUid: payload.authorUid,
        authorName: payload.authorName,
        body: payload.body,
        status: payload.status,
        createdAt: payload.createdAt,
      });
      setComments((prev) => [payload, ...prev]);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `comments/${id}`);
    }
  };

  const submitQuestion = async (payload: { name: string; email: string; category: string; question: string }) => {
    const id = `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const record: QuestionRecord = {
      id,
      name: payload.name.trim(),
      email: payload.email.trim(),
      category: payload.category,
      question: payload.question.trim(),
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    try {
      await setDoc(doc(db, 'questions', id), {
        name: record.name,
        email: record.email,
        category: record.category,
        question: record.question,
        status: record.status,
        createdAt: record.createdAt,
      });
      if (isFirebaseAdmin) {
        setQuestions((prev) => [record, ...prev]);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `questions/${id}`);
    }
  };

  const submitContactMessage = async (payload: { name: string; email: string; subject: string; message: string }) => {
    const id = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const docData = {
      name: payload.name.trim(),
      email: payload.email.trim(),
      subject: payload.subject.trim(),
      message: payload.message.trim(),
      createdAt: new Date().toISOString(),
    };
    try {
      await setDoc(doc(db, 'contactMessages', id), docData);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `contactMessages/${id}`);
    }
  };

  const subscribeNewsletter = async (email: string) => {
    const id = `sub-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    try {
      await setDoc(doc(db, 'newsletterSubscribers', id), {
        email: email.trim(),
        createdAt: new Date().toISOString(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `newsletterSubscribers/${id}`);
    }
  };

  const ensureMediaLoaded = useCallback(async () => {
    if (mediaLoadedRef.current) return;
    if (mediaLoadPromiseRef.current) return mediaLoadPromiseRef.current;

    const promise = (async () => {
      try {
        const mediaSnap = await getDocs(query(collection(db, 'media'), limit(60)));
        const fallbackCms = fallbackCmsRef.current ?? readLocalCmsCache();
        const deleted = liveRef.current.deletedIds;
        const baseMedia = !mediaSnap.empty
          ? mediaSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MediaRecord, 'id'>) }))
          : liveRef.current.firestoreSeeded
            ? []
            : INITIAL_MEDIA;
        const nextMedia = ensureDefaultGalleryMedia(
          mergeWithPasscodeOverlay(baseMedia, fallbackCms?.media, deleted.media, false),
          deleted.media
        );
        liveRef.current.media = nextMedia;
        setMedia(nextMedia);
        mediaLoadedRef.current = true;
      } catch (error) {
        console.warn('Unable to load media library from Firestore:', error);
      } finally {
        mediaLoadPromiseRef.current = null;
      }
    })();

    mediaLoadPromiseRef.current = promise;
    return promise;
  }, []);

  const refreshAllData = async () => {
    await loadCollections(isFirebaseAdmin, true);
    if (mediaLoadedRef.current) {
      mediaLoadedRef.current = false;
      await ensureMediaLoaded();
    }
  };

  const refreshPublicArchiveCache = () => {
    fetch('/api/public-archive?fresh=1').catch(() => {
      // Cache expires automatically after 15s
    });
  };

  const seedArchiveToFirestore = async () => {
    if (!isFirebaseAdmin) {
      throw new Error('Sign in with Google Owner account to sync Firestore database.');
    }
    try {
      await ensureMediaLoaded();
      await syncSnapshotToFirestore({
        articles: liveRef.current.articles,
        categories: liveRef.current.categories,
        bibleStudies: liveRef.current.bibleStudies,
        dailyVerses: liveRef.current.dailyVerses,
        prayers: liveRef.current.prayers,
        videos: liveRef.current.videos,
        communities: liveRef.current.communities,
        questions: liveRef.current.questions,
        media: liveRef.current.media,
        settings: liveRef.current.settings,
        deletedIds: liveRef.current.deletedIds,
      });
      refreshPublicArchiveCache();
      await refreshAllData();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'articles/seed');
    }
  };

  const saveArticle = async (article: ArticleRecord) => {
    const cleanId = article.id.replace(/[^a-zA-Z0-9_-]/g, '-');
    const nextArticle: ArticleRecord = {
      ...article,
      id: cleanId,
      updatedAt: new Date().toISOString(),
    };
    const prev = liveRef.current.articles;
    const idx = prev.findIndex((a) => a.id === cleanId);
    const nextList = idx >= 0 ? prev.map((a, i) => (i === idx ? nextArticle : a)) : [nextArticle, ...prev];
    const nextDeleted = {
      ...liveRef.current.deletedIds,
      articles: liveRef.current.deletedIds.articles.filter((id) => id !== cleanId),
    };
    liveRef.current.articles = nextList;
    setArticles(nextList);

    await persistCmsSnapshot({ articles: nextList, deletedIds: nextDeleted });

    if (isFirebaseAdmin) {
      try {
        if (!liveRef.current.firestoreSeeded) {
          await syncSnapshotToFirestore({ ...liveRef.current, articles: nextList, deletedIds: nextDeleted });
        } else {
          const { id: _ignored, ...docPayload } = nextArticle;
          await setDoc(doc(db, 'articles', cleanId), stripUndefined(docPayload));
        }
        refreshPublicArchiveCache();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `articles/${cleanId}`);
      }
    }
  };

  const deleteArticle = async (articleId: string) => {
    const nextList = liveRef.current.articles.filter((a) => a.id !== articleId);
    const nextDeleted = {
      ...liveRef.current.deletedIds,
      articles: Array.from(new Set([...liveRef.current.deletedIds.articles, articleId])),
    };
    liveRef.current.articles = nextList;
    setArticles(nextList);

    if (isFirebaseAdmin) {
      try {
        if (!liveRef.current.firestoreSeeded) {
          await syncSnapshotToFirestore({ ...liveRef.current, articles: nextList, deletedIds: nextDeleted });
        } else {
          await deleteDoc(doc(db, 'articles', articleId));
          await persistCmsSnapshot({
            articles: nextList,
            deletedIds: {
              ...nextDeleted,
              articles: nextDeleted.articles.filter((id) => id !== articleId),
            },
          });
        }
        refreshPublicArchiveCache();
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `articles/${articleId}`);
      }
    } else {
      await persistCmsSnapshot({ articles: nextList, deletedIds: nextDeleted });
    }
  };

  const saveCategory = async (cat: CategoryRecord) => {
    const cleanId = cat.id.replace(/[^a-zA-Z0-9_-]/g, '-');
    const cleanCat = { ...cat, id: cleanId };
    const prev = liveRef.current.categories;
    const idx = prev.findIndex((c) => c.id === cleanId);
    const nextList = idx >= 0 ? prev.map((c, i) => (i === idx ? cleanCat : c)) : [...prev, cleanCat];
    liveRef.current.categories = nextList;
    setCategories(nextList);

    await persistCmsSnapshot({ categories: nextList });

    if (isFirebaseAdmin) {
      try {
        if (!liveRef.current.firestoreSeeded) {
          await syncSnapshotToFirestore({ ...liveRef.current, categories: nextList });
        } else {
          const { id: _ignored, ...docPayload } = cleanCat;
          await setDoc(doc(db, 'categories', cleanId), stripUndefined(docPayload));
        }
        refreshPublicArchiveCache();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `categories/${cleanId}`);
      }
    }
  };

  const saveBibleStudy = async (study: BibleBookStudy) => {
    const cleanId = study.id.replace(/[^a-zA-Z0-9_-]/g, '-');
    const cleanStudy: BibleBookStudy = { ...study, id: cleanId };
    const prev = liveRef.current.bibleStudies;
    const idx = prev.findIndex((b) => b.id === cleanId);
    const nextList = idx >= 0 ? prev.map((b, i) => (i === idx ? cleanStudy : b)) : [cleanStudy, ...prev];
    const nextDeleted = {
      ...liveRef.current.deletedIds,
      bibleStudies: liveRef.current.deletedIds.bibleStudies.filter((id) => id !== cleanId),
    };
    liveRef.current.bibleStudies = nextList;
    setBibleStudies(nextList);

    await persistCmsSnapshot({ bibleStudies: nextList, deletedIds: nextDeleted });

    if (isFirebaseAdmin) {
      try {
        if (!liveRef.current.firestoreSeeded) {
          await syncSnapshotToFirestore({ ...liveRef.current, bibleStudies: nextList, deletedIds: nextDeleted });
        } else {
          const { id: _ignored, ...docPayload } = cleanStudy;
          await setDoc(doc(db, 'bibleStudies', cleanId), stripUndefined(docPayload));
        }
        refreshPublicArchiveCache();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `bibleStudies/${cleanId}`);
      }
    }
  };

  const deleteBibleStudy = async (studyId: string) => {
    const nextList = liveRef.current.bibleStudies.filter((b) => b.id !== studyId);
    const nextDeleted = {
      ...liveRef.current.deletedIds,
      bibleStudies: Array.from(new Set([...liveRef.current.deletedIds.bibleStudies, studyId])),
    };
    liveRef.current.bibleStudies = nextList;
    setBibleStudies(nextList);

    if (isFirebaseAdmin) {
      try {
        if (!liveRef.current.firestoreSeeded) {
          await syncSnapshotToFirestore({ ...liveRef.current, bibleStudies: nextList, deletedIds: nextDeleted });
        } else {
          await deleteDoc(doc(db, 'bibleStudies', studyId));
          await persistCmsSnapshot({
            bibleStudies: nextList,
            deletedIds: {
              ...nextDeleted,
              bibleStudies: nextDeleted.bibleStudies.filter((id) => id !== studyId),
            },
          });
        }
        refreshPublicArchiveCache();
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `bibleStudies/${studyId}`);
      }
    } else {
      await persistCmsSnapshot({ bibleStudies: nextList, deletedIds: nextDeleted });
    }
  };

  const saveDailyVerse = async (verse: DailyVerseRecord) => {
    const cleanId = verse.id.replace(/[^a-zA-Z0-9_-]/g, '-');
    const cleanVerse: DailyVerseRecord = { ...verse, id: cleanId };
    const normalized = cleanVerse.isToday
      ? liveRef.current.dailyVerses.map((v) => ({ ...v, isToday: false }))
      : liveRef.current.dailyVerses;
    const idx = normalized.findIndex((v) => v.id === cleanId);
    const nextList = idx >= 0 ? normalized.map((v, i) => (i === idx ? cleanVerse : v)) : [cleanVerse, ...normalized];
    const nextDeleted = {
      ...liveRef.current.deletedIds,
      dailyVerses: liveRef.current.deletedIds.dailyVerses.filter((id) => id !== cleanId),
    };
    liveRef.current.dailyVerses = nextList;
    setDailyVerses(nextList);

    await persistCmsSnapshot({ dailyVerses: nextList, deletedIds: nextDeleted });

    if (isFirebaseAdmin) {
      try {
        if (!liveRef.current.firestoreSeeded) {
          await syncSnapshotToFirestore({ ...liveRef.current, dailyVerses: nextList, deletedIds: nextDeleted });
        } else {
          const { id: _ignored, ...docPayload } = cleanVerse;
          await setDoc(doc(db, 'dailyVerses', cleanId), stripUndefined(docPayload));
        }
        refreshPublicArchiveCache();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `dailyVerses/${cleanId}`);
      }
    }
  };

  const deleteDailyVerse = async (verseId: string) => {
    const nextList = liveRef.current.dailyVerses.filter((v) => v.id !== verseId);
    const nextDeleted = {
      ...liveRef.current.deletedIds,
      dailyVerses: Array.from(new Set([...liveRef.current.deletedIds.dailyVerses, verseId])),
    };
    liveRef.current.dailyVerses = nextList;
    setDailyVerses(nextList);

    if (isFirebaseAdmin) {
      try {
        if (!liveRef.current.firestoreSeeded) {
          await syncSnapshotToFirestore({ ...liveRef.current, dailyVerses: nextList, deletedIds: nextDeleted });
        } else {
          await deleteDoc(doc(db, 'dailyVerses', verseId));
          await persistCmsSnapshot({
            dailyVerses: nextList,
            deletedIds: {
              ...nextDeleted,
              dailyVerses: nextDeleted.dailyVerses.filter((id) => id !== verseId),
            },
          });
        }
        refreshPublicArchiveCache();
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `dailyVerses/${verseId}`);
      }
    } else {
      await persistCmsSnapshot({ dailyVerses: nextList, deletedIds: nextDeleted });
    }
  };

  const savePrayer = async (prayer: PrayerRecord) => {
    const cleanId = prayer.id.replace(/[^a-zA-Z0-9_-]/g, '-');
    const cleanPrayer: PrayerRecord = { ...prayer, id: cleanId };
    const prev = liveRef.current.prayers;
    const idx = prev.findIndex((p) => p.id === cleanId);
    const nextList = idx >= 0 ? prev.map((p, i) => (i === idx ? cleanPrayer : p)) : [cleanPrayer, ...prev];
    const nextDeleted = {
      ...liveRef.current.deletedIds,
      prayers: liveRef.current.deletedIds.prayers.filter((id) => id !== cleanId),
    };
    liveRef.current.prayers = nextList;
    setPrayers(nextList);

    await persistCmsSnapshot({ prayers: nextList, deletedIds: nextDeleted });

    if (isFirebaseAdmin) {
      try {
        if (!liveRef.current.firestoreSeeded) {
          await syncSnapshotToFirestore({ ...liveRef.current, prayers: nextList, deletedIds: nextDeleted });
        } else {
          const { id: _ignored, ...docPayload } = cleanPrayer;
          await setDoc(doc(db, 'prayers', cleanId), stripUndefined(docPayload));
        }
        refreshPublicArchiveCache();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `prayers/${cleanId}`);
      }
    }
  };

  const deletePrayer = async (prayerId: string) => {
    const nextList = liveRef.current.prayers.filter((p) => p.id !== prayerId);
    const nextDeleted = {
      ...liveRef.current.deletedIds,
      prayers: Array.from(new Set([...liveRef.current.deletedIds.prayers, prayerId])),
    };
    liveRef.current.prayers = nextList;
    setPrayers(nextList);

    if (isFirebaseAdmin) {
      try {
        if (!liveRef.current.firestoreSeeded) {
          await syncSnapshotToFirestore({ ...liveRef.current, prayers: nextList, deletedIds: nextDeleted });
        } else {
          await deleteDoc(doc(db, 'prayers', prayerId));
          await persistCmsSnapshot({
            prayers: nextList,
            deletedIds: {
              ...nextDeleted,
              prayers: nextDeleted.prayers.filter((id) => id !== prayerId),
            },
          });
        }
        refreshPublicArchiveCache();
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `prayers/${prayerId}`);
      }
    } else {
      await persistCmsSnapshot({ prayers: nextList, deletedIds: nextDeleted });
    }
  };

  const saveVideo = async (video: VideoRecord) => {
    const cleanId = video.id.replace(/[^a-zA-Z0-9_-]/g, '-');
    const cleanVideo: VideoRecord = { ...video, id: cleanId };
    const prev = liveRef.current.videos;
    const idx = prev.findIndex((v) => v.id === cleanId);
    const nextList = idx >= 0 ? prev.map((v, i) => (i === idx ? cleanVideo : v)) : [cleanVideo, ...prev];
    const nextDeleted = {
      ...liveRef.current.deletedIds,
      videos: liveRef.current.deletedIds.videos.filter((id) => id !== cleanId),
    };
    liveRef.current.videos = nextList;
    setVideos(nextList);

    await persistCmsSnapshot({ videos: nextList, deletedIds: nextDeleted });

    if (isFirebaseAdmin) {
      try {
        if (!liveRef.current.firestoreSeeded) {
          await syncSnapshotToFirestore({ ...liveRef.current, videos: nextList, deletedIds: nextDeleted });
        } else {
          const { id: _ignored, ...docPayload } = cleanVideo;
          await setDoc(doc(db, 'videos', cleanId), stripUndefined(docPayload));
        }
        refreshPublicArchiveCache();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `videos/${cleanId}`);
      }
    }
  };

  const deleteVideo = async (videoId: string) => {
    const nextList = liveRef.current.videos.filter((v) => v.id !== videoId);
    const nextDeleted = {
      ...liveRef.current.deletedIds,
      videos: Array.from(new Set([...liveRef.current.deletedIds.videos, videoId])),
    };
    liveRef.current.videos = nextList;
    setVideos(nextList);

    if (isFirebaseAdmin) {
      try {
        if (!liveRef.current.firestoreSeeded) {
          await syncSnapshotToFirestore({ ...liveRef.current, videos: nextList, deletedIds: nextDeleted });
        } else {
          await deleteDoc(doc(db, 'videos', videoId));
          await persistCmsSnapshot({
            videos: nextList,
            deletedIds: {
              ...nextDeleted,
              videos: nextDeleted.videos.filter((id) => id !== videoId),
            },
          });
        }
        refreshPublicArchiveCache();
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `videos/${videoId}`);
      }
    } else {
      await persistCmsSnapshot({ videos: nextList, deletedIds: nextDeleted });
    }
  };

  const moderateComment = async (commentId: string, status: 'approved' | 'rejected') => {
    const target = comments.find((c) => c.id === commentId);
    setComments((prev) => prev.map((c) => (c.id === commentId ? { ...c, status } : c)));
    if (isFirebaseAdmin && target) {
      try {
        const { id: _ignored, ...rest } = target;
        await setDoc(doc(db, 'comments', commentId), stripUndefined({ ...rest, status }));
        refreshPublicArchiveCache();
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `comments/${commentId}`);
      }
    }
  };

  const answerQuestion = async (questionId: string, answer: string) => {
    const target = liveRef.current.questions.find((qItem) => qItem.id === questionId);
    const nextList = liveRef.current.questions.map((qItem) =>
      qItem.id === questionId ? { ...qItem, answer, status: 'answered' as const } : qItem
    );
    liveRef.current.questions = nextList;
    setQuestions(nextList);

    await persistCmsSnapshot({ questions: nextList });

    if (isFirebaseAdmin && target) {
      try {
        if (!liveRef.current.firestoreSeeded) {
          await syncSnapshotToFirestore({ ...liveRef.current, questions: nextList });
        } else {
          const { id: _ignored, ...rest } = target;
          await setDoc(doc(db, 'questions', questionId), stripUndefined({ ...rest, answer, status: 'answered' }));
        }
        refreshPublicArchiveCache();
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `questions/${questionId}`);
      }
    }
  };

  const addMediaAsset = async (asset: MediaRecord) => {
    const cleanId = asset.id.replace(/[^a-zA-Z0-9_-]/g, '-');
    const cleanAsset: MediaRecord = { ...asset, id: cleanId };

    if (isFirebaseAdmin) {
      try {
        const { id: _ignored, ...docPayload } = cleanAsset;
        await setDoc(doc(db, 'media', cleanId), stripUndefined(docPayload));
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `media/${cleanId}`);
      }
    }

    const nextList = [cleanAsset, ...liveRef.current.media.filter((m) => m.id !== cleanId)];
    const nextDeleted = {
      ...liveRef.current.deletedIds,
      media: liveRef.current.deletedIds.media.filter((id) => id !== cleanId),
    };
    liveRef.current.media = nextList;
    setMedia(nextList);

    await persistCmsSnapshot(
      { media: nextList, deletedIds: nextDeleted },
      { mediaUpsert: cleanAsset }
    );
  };

  const deleteMediaAsset = async (mediaId: string) => {
    const nextList = liveRef.current.media.filter((m) => m.id !== mediaId);
    const nextDeleted = {
      ...liveRef.current.deletedIds,
      media: Array.from(new Set([...liveRef.current.deletedIds.media, mediaId])),
    };
    liveRef.current.media = nextList;
    setMedia(nextList);

    if (isFirebaseAdmin) {
      try {
        if (!liveRef.current.firestoreSeeded) {
          await syncSnapshotToFirestore({ ...liveRef.current, media: nextList, deletedIds: nextDeleted });
        } else {
          await deleteDoc(doc(db, 'media', mediaId));
          await persistCmsSnapshot(
            {
              media: nextList,
              deletedIds: {
                ...nextDeleted,
                media: nextDeleted.media.filter((id) => id !== mediaId),
              },
            },
            { mediaDeleteId: mediaId }
          );
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `media/${mediaId}`);
      }
    } else {
      await persistCmsSnapshot(
        { media: nextList, deletedIds: nextDeleted },
        { mediaDeleteId: mediaId }
      );
    }
  };

  const saveSettings = async (nextSettings: SiteSettingsRecord) => {
    liveRef.current.settings = nextSettings;
    setSettings(nextSettings);

    await persistCmsSnapshot({ settings: nextSettings });

    if (isFirebaseAdmin) {
      try {
        if (!liveRef.current.firestoreSeeded) {
          await syncSnapshotToFirestore({ ...liveRef.current, settings: nextSettings });
        } else {
          await setDoc(doc(db, 'settings', 'site'), stripUndefined({ ...nextSettings }));
        }
        refreshPublicArchiveCache();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'settings/site');
      }
    }
  };

  useEffect(() => {
    const checkDate = () => {
      const next = getLocalDateKey();
      setTodayDateKey((prev) => (prev === next ? prev : next));
    };
    const interval = window.setInterval(checkDate, 60000);
    const onVis = () => {
      if (document.visibilityState === 'visible') checkDate();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/daily-verse?date=${encodeURIComponent(todayDateKey)}`)
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as { verse?: DailyVerseRecord };
      })
      .then((data) => {
        if (!cancelled && data?.verse && data.verse.reference && data.verse.text) {
          setAutoDailyVerse(data.verse);
        }
      })
      .catch(() => {
        // Silently keep built-in daily rotation if offline or API unavailable
      });
    return () => {
      cancelled = true;
    };
  }, [todayDateKey]);

  const { verse: todayVerse, source: todayVerseSource } = resolveTodayVerse(
    dailyVerses,
    autoDailyVerse,
    todayDateKey
  );

  return (
    <PlatformContext.Provider
      value={{
        authReady,
        user,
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
        communities,
        questions,
        comments,
        media,
        settings,
        contactMessages,
        savedArticleIds,
        joinedCommunityIds,
        readingHistory,
        likedIds,
        engagement,
        loadingData,
        firestoreSeeded,
        recordArticleView,
        recordEngagementView,
        toggleLike,
        getEngagementStats,
        getCommentsForItem,
        toggleSaveArticle,
        toggleJoinCommunity,
        submitComment,
        submitQuestion,
        submitContactMessage,
        subscribeNewsletter,
        refreshAllData,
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
      }}
    >
      {children}
    </PlatformContext.Provider>
  );
}

export function usePlatform() {
  const ctx = useContext(PlatformContext);
  if (!ctx) {
    throw new Error('usePlatform must be used within PlatformProvider');
  }
  return ctx;
}
