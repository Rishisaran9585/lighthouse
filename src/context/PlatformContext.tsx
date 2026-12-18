import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { User, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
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
} from '../lib/firebase';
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
  loadingData: boolean;
  firestoreSeeded: boolean;

  recordArticleView: (articleId: string) => void;
  toggleSaveArticle: (articleId: string) => void;
  toggleJoinCommunity: (communityId: string) => void;
  submitComment: (articleId: string, articleTitle: string, authorName: string, body: string) => Promise<void>;
  submitQuestion: (payload: { name: string; email: string; category: string; question: string }) => Promise<void>;
  submitContactMessage: (payload: { name: string; email: string; subject: string; message: string }) => Promise<void>;
  subscribeNewsletter: (email: string) => Promise<void>;

  // Admin CRUD actions
  refreshAllData: () => Promise<void>;
  seedArchiveToFirestore: () => Promise<void>;
  saveArticle: (article: ArticleRecord) => Promise<void>;
  deleteArticle: (articleId: string) => Promise<void>;
  saveCategory: (cat: CategoryRecord) => Promise<void>;
  saveBibleStudy: (study: BibleBookStudy) => Promise<void>;
  deleteBibleStudy: (studyId: string) => Promise<void>;
  saveDailyVerse: (verse: DailyVerseRecord) => Promise<void>;
  savePrayer: (prayer: PrayerRecord) => Promise<void>;
  saveVideo: (video: VideoRecord) => Promise<void>;
  deleteVideo: (videoId: string) => Promise<void>;
  moderateComment: (commentId: string, status: 'approved' | 'rejected') => Promise<void>;
  answerQuestion: (questionId: string, answer: string) => Promise<void>;
  addMediaAsset: (asset: MediaRecord) => Promise<void>;
  deleteMediaAsset: (mediaId: string) => Promise<void>;
  saveSettings: (nextSettings: SiteSettingsRecord) => Promise<void>;
}

const PlatformContext = createContext<PlatformContextValue | null>(null);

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

  const isFirebaseAdmin = Boolean(
    user?.emailVerified && user?.email?.toLowerCase() === ADMIN_OWNER_EMAIL.toLowerCase()
  );
  const isAdminSession = isFirebaseAdmin || Boolean(adminToken);

  const loadCollections = useCallback(async (firebaseAdminActive: boolean) => {
    setLoadingData(true);
    try {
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
        ? query(collection(db, 'comments'), limit(100))
        : query(collection(db, 'comments'), where('status', '==', 'approved'), limit(100));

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
        mediaSnap,
        settingsSnap,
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
        getDocs(query(collection(db, 'media'), limit(60))),
        getDocs(query(collection(db, 'settings'), limit(5))),
      ]);

      if (!artSnap.empty) {
        setFirestoreSeeded(true);
        const list = artSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ArticleRecord, 'id'>) }));
        list.sort((a, b) => b.publishedDate.localeCompare(a.publishedDate));
        setArticles(list);
      } else {
        setArticles(ORIGINAL_ARTICLES);
      }

      if (!catSnap.empty) {
        const cats = catSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CategoryRecord, 'id'>) }));
        cats.sort((a, b) => a.order - b.order);
        setCategories(cats);
      }

      if (!studySnap.empty) {
        setBibleStudies(studySnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BibleBookStudy, 'id'>) })));
      }

      if (!verseSnap.empty) {
        const vs = verseSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DailyVerseRecord, 'id'>) }));
        vs.sort((a, b) => b.scheduledDate.localeCompare(a.scheduledDate));
        setDailyVerses(vs);
      }

      if (!prayerSnap.empty) {
        setPrayers(prayerSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PrayerRecord, 'id'>) })));
      }

      if (!vidSnap.empty) {
        setVideos(vidSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VideoRecord, 'id'>) })));
      }

      if (!commSnap.empty) {
        setCommunities(commSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CommunityRecord, 'id'>) })));
      }

      if (!qSnap.empty) {
        setQuestions(qSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<QuestionRecord, 'id'>) })));
      }

      if (!cSnap.empty) {
        setComments(cSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CommentRecord, 'id'>) })));
      }

      if (!mediaSnap.empty) {
        setMedia(mediaSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MediaRecord, 'id'>) })));
      }

      if (!settingsSnap.empty) {
        setSettings(settingsSnap.docs[0].data() as SiteSettingsRecord);
      }

      if (firebaseAdminActive) {
        const msgSnap = await getDocs(query(collection(db, 'contactMessages'), limit(50)));
        setContactMessages(
          msgSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ContactSubmission, 'id'>) }))
        );
      }
    } catch (error) {
      console.warn('Using initial editorial archive:', error);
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

  const recordArticleView = useCallback((articleId: string) => {
    setReadingHistory((prev) => {
      const next = [articleId, ...prev.filter((id) => id !== articleId)].slice(0, 20);
      try {
        localStorage.setItem('lh_reading_history', JSON.stringify(next));
      } catch {
        // Ignore storage limits
      }
      return next;
    });
  }, []);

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
    const id = `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const payload: CommentRecord = {
      id,
      articleId,
      articleTitle,
      authorUid: user?.uid || 'guest',
      authorName: authorName.trim() || 'Reader',
      body: body.trim(),
      status: 'pending',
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
      if (isFirebaseAdmin) {
        setComments((prev) => [payload, ...prev]);
      }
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

  const refreshAllData = async () => {
    await loadCollections(isFirebaseAdmin);
  };

  const seedArchiveToFirestore = async () => {
    if (!isFirebaseAdmin) {
      throw new Error('Sign in with Google Admin account to sync Firestore database.');
    }
    try {
      await Promise.all([
        ...ORIGINAL_ARTICLES.map((art) => {
          const { id, ...rest } = art;
          return setDoc(doc(db, 'articles', id), rest);
        }),
        ...INITIAL_CATEGORIES.map((cat) => {
          const { id, ...rest } = cat;
          return setDoc(doc(db, 'categories', id), rest);
        }),
        ...BIBLE_STUDY_BOOKS.map((study) => {
          const { id, ...rest } = study;
          return setDoc(doc(db, 'bibleStudies', id), rest);
        }),
        ...INITIAL_DAILY_VERSES.map((v) => {
          const { id, ...rest } = v;
          return setDoc(doc(db, 'dailyVerses', id), rest);
        }),
        ...INITIAL_PRAYERS.map((p) => {
          const { id, ...rest } = p;
          return setDoc(doc(db, 'prayers', id), rest);
        }),
        ...INITIAL_VIDEOS.map((v) => {
          const { id, ...rest } = v;
          return setDoc(doc(db, 'videos', id), rest);
        }),
        ...INITIAL_COMMUNITIES.map((c) => {
          const { id, ...rest } = c;
          return setDoc(doc(db, 'communities', id), rest);
        }),
        ...INITIAL_QUESTIONS.map((q) => {
          const { id, ...rest } = q;
          return setDoc(doc(db, 'questions', id), rest);
        }),
        ...INITIAL_MEDIA.map((m) => {
          const { id, ...rest } = m;
          return setDoc(doc(db, 'media', id), rest);
        }),
        setDoc(doc(db, 'settings', 'site'), INITIAL_SETTINGS),
      ]);
      setFirestoreSeeded(true);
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
    setArticles((prev) => {
      const idx = prev.findIndex((a) => a.id === cleanId);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = nextArticle;
        return copy;
      }
      return [nextArticle, ...prev];
    });
    if (isFirebaseAdmin) {
      const { id: _ignored, ...docPayload } = nextArticle;
      try {
        await setDoc(doc(db, 'articles', cleanId), docPayload);
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `articles/${cleanId}`);
      }
    }
  };

  const deleteArticle = async (articleId: string) => {
    setArticles((prev) => prev.filter((a) => a.id !== articleId));
    if (isFirebaseAdmin) {
      try {
        await deleteDoc(doc(db, 'articles', articleId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `articles/${articleId}`);
      }
    }
  };

  const saveCategory = async (cat: CategoryRecord) => {
    const cleanId = cat.id.replace(/[^a-zA-Z0-9_-]/g, '-');
    setCategories((prev) => {
      const idx = prev.findIndex((c) => c.id === cleanId);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = cat;
        return copy;
      }
      return [...prev, cat];
    });
    if (isFirebaseAdmin) {
      const { id: _ignored, ...docPayload } = cat;
      try {
        await setDoc(doc(db, 'categories', cleanId), docPayload);
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `categories/${cleanId}`);
      }
    }
  };

  const saveBibleStudy = async (study: BibleBookStudy) => {
    const cleanId = study.id.replace(/[^a-zA-Z0-9_-]/g, '-');
    const cleanStudy: BibleBookStudy = { ...study, id: cleanId };
    setBibleStudies((prev) => {
      const idx = prev.findIndex((b) => b.id === cleanId);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = cleanStudy;
        return copy;
      }
      return [cleanStudy, ...prev];
    });
    if (isFirebaseAdmin) {
      const { id: _ignored, ...docPayload } = cleanStudy;
      try {
        await setDoc(doc(db, 'bibleStudies', cleanId), docPayload);
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `bibleStudies/${cleanId}`);
      }
    }
  };

  const deleteBibleStudy = async (studyId: string) => {
    setBibleStudies((prev) => prev.filter((b) => b.id !== studyId));
    if (isFirebaseAdmin) {
      try {
        await deleteDoc(doc(db, 'bibleStudies', studyId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `bibleStudies/${studyId}`);
      }
    }
  };

  const saveDailyVerse = async (verse: DailyVerseRecord) => {
    const cleanId = verse.id.replace(/[^a-zA-Z0-9_-]/g, '-');
    setDailyVerses((prev) => {
      const normalized = verse.isToday ? prev.map((v) => ({ ...v, isToday: false })) : prev;
      const idx = normalized.findIndex((v) => v.id === cleanId);
      if (idx >= 0) {
        const copy = [...normalized];
        copy[idx] = verse;
        return copy;
      }
      return [verse, ...normalized];
    });
    if (isFirebaseAdmin) {
      const { id: _ignored, ...docPayload } = verse;
      try {
        await setDoc(doc(db, 'dailyVerses', cleanId), docPayload);
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `dailyVerses/${cleanId}`);
      }
    }
  };

  const savePrayer = async (prayer: PrayerRecord) => {
    const cleanId = prayer.id.replace(/[^a-zA-Z0-9_-]/g, '-');
    setPrayers((prev) => {
      const idx = prev.findIndex((p) => p.id === cleanId);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = prayer;
        return copy;
      }
      return [prayer, ...prev];
    });
    if (isFirebaseAdmin) {
      const { id: _ignored, ...docPayload } = prayer;
      try {
        await setDoc(doc(db, 'prayers', cleanId), docPayload);
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `prayers/${cleanId}`);
      }
    }
  };

  const saveVideo = async (video: VideoRecord) => {
    const cleanId = video.id.replace(/[^a-zA-Z0-9_-]/g, '-');
    setVideos((prev) => {
      const idx = prev.findIndex((v) => v.id === cleanId);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = video;
        return copy;
      }
      return [video, ...prev];
    });
    if (isFirebaseAdmin) {
      const { id: _ignored, ...docPayload } = video;
      try {
        await setDoc(doc(db, 'videos', cleanId), docPayload);
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `videos/${cleanId}`);
      }
    }
  };

  const deleteVideo = async (videoId: string) => {
    setVideos((prev) => prev.filter((v) => v.id !== videoId));
    if (isFirebaseAdmin) {
      try {
        await deleteDoc(doc(db, 'videos', videoId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `videos/${videoId}`);
      }
    }
  };

  const moderateComment = async (commentId: string, status: 'approved' | 'rejected') => {
    const target = comments.find((c) => c.id === commentId);
    setComments((prev) => prev.map((c) => (c.id === commentId ? { ...c, status } : c)));
    if (isFirebaseAdmin && target) {
      try {
        const { id: _ignored, ...rest } = target;
        await setDoc(doc(db, 'comments', commentId), { ...rest, status });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `comments/${commentId}`);
      }
    }
  };

  const answerQuestion = async (questionId: string, answer: string) => {
    const target = questions.find((q) => q.id === questionId);
    setQuestions((prev) =>
      prev.map((q) => (q.id === questionId ? { ...q, answer, status: 'answered' } : q))
    );
    if (isFirebaseAdmin && target) {
      try {
        const { id: _ignored, ...rest } = target;
        await setDoc(doc(db, 'questions', questionId), { ...rest, answer, status: 'answered' });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `questions/${questionId}`);
      }
    }
  };

  const addMediaAsset = async (asset: MediaRecord) => {
    const cleanId = asset.id.replace(/[^a-zA-Z0-9_-]/g, '-');
    setMedia((prev) => [asset, ...prev]);
    if (isFirebaseAdmin) {
      const { id: _ignored, ...docPayload } = asset;
      try {
        await setDoc(doc(db, 'media', cleanId), docPayload);
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `media/${cleanId}`);
      }
    }
  };

  const deleteMediaAsset = async (mediaId: string) => {
    setMedia((prev) => prev.filter((m) => m.id !== mediaId));
    if (isFirebaseAdmin) {
      try {
        await deleteDoc(doc(db, 'media', mediaId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `media/${mediaId}`);
      }
    }
  };

  const saveSettings = async (nextSettings: SiteSettingsRecord) => {
    setSettings(nextSettings);
    if (isFirebaseAdmin) {
      try {
        await setDoc(doc(db, 'settings', 'site'), nextSettings);
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'settings/site');
      }
    }
  };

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
        loadingData,
        firestoreSeeded,
        recordArticleView,
        toggleSaveArticle,
        toggleJoinCommunity,
        submitComment,
        submitQuestion,
        submitContactMessage,
        subscribeNewsletter,
        refreshAllData,
        seedArchiveToFirestore,
        saveArticle,
        deleteArticle,
        saveCategory,
        saveBibleStudy,
        deleteBibleStudy,
        saveDailyVerse,
        savePrayer,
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
