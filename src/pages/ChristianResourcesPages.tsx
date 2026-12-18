import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Play,
  Send,
  Users,
  X,
} from 'lucide-react';
import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
} from 'firebase/firestore';
import {
  AppRoute,
  BibleBookStudy,
  PHOTOS,
  VideoRecord,
} from '../data/lighthouseData';
import { usePlatform } from '../context/PlatformContext';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';

interface ResourceProps {
  route:
    | 'about'
    | 'bible-study'
    | 'daily-verse'
    | 'prayers'
    | 'videos'
    | 'communities'
    | 'contact'
    | 'privacy'
    | 'accessibility';
  onNavigate: (route: AppRoute, param?: string) => void;
}

interface CommunityPost {
  id: string;
  authorUid: string;
  authorName: string;
  body: string;
  createdAt: string;
}

export function ChristianResourcesPages({ route, onNavigate }: ResourceProps) {
  const {
    bibleStudies,
    dailyVerses,
    prayers,
    videos,
    communities,
    settings,
    joinedCommunityIds,
    toggleJoinCommunity,
    submitContactMessage,
  } = usePlatform();

  // Bible study state
  const [selectedBookId, setSelectedBookId] = useState<string>(bibleStudies[0]?.id || 'genesis');
  const [testamentFilter, setTestamentFilter] = useState<'All' | 'Old Testament' | 'New Testament'>('All');

  const selectedBook: BibleBookStudy | undefined =
    bibleStudies.find((b) => b.id === selectedBookId) || bibleStudies[0];

  // Daily verse copy state
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Prayer filter
  const [prayerCategory, setPrayerCategory] = useState('All');

  // Video modal & filter
  const [videoCategory, setVideoCategory] = useState('All');
  const [activeVideo, setActiveVideo] = useState<VideoRecord | null>(null);

  // Community posts
  const [activeCommunityId, setActiveCommunityId] = useState<string>(communities[0]?.id || 'comm-bible-study');
  const [communityPosts, setCommunityPosts] = useState<CommunityPost[]>([]);
  const [guestName, setGuestName] = useState('');
  const [newPostText, setNewPostText] = useState('');
  const [postError, setPostError] = useState('');

  // Contact form
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactSubject, setContactSubject] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactStatus, setContactStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [contactErr, setContactErr] = useState('');

  useEffect(() => {
    if (route !== 'communities' || !activeCommunityId) return;
    const loadPosts = async () => {
      try {
        const q = query(
          collection(db, 'communities', activeCommunityId, 'posts'),
          orderBy('createdAt', 'desc'),
          limit(25)
        );
        const snap = await getDocs(q);
        setCommunityPosts(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CommunityPost, 'id'>) }))
        );
      } catch (err) {
        console.warn('Community posts note:', err);
      }
    };
    void loadPosts();
  }, [route, activeCommunityId]);

  if (route === 'about') {
    return (
      <div className="bg-[#FBF9F4] text-[#163B59] pb-24">
        <section className="bg-[#163B59] text-white border-b border-[#B69A62]/40">
          <div className="max-w-[1440px] mx-auto grid grid-cols-1 lg:grid-cols-12 items-stretch min-h-[360px]">
            <div className="lg:col-span-6 flex flex-col justify-center px-6 sm:px-12 lg:px-16 py-14 space-y-4">
              <p className="text-[11px] uppercase tracking-[0.22em] text-[#D8C19B] font-semibold">
                About Lighthouse Keyes
              </p>
              <h1 className="font-serif font-medium text-4xl sm:text-5xl leading-tight">
                A Spiritual Pilgrimage From Darkness Into Light
              </h1>
              <p className="text-sm text-[#DCE7F0] leading-relaxed max-w-lg">
                {settings.tagline} — guiding thoughtful readers across desert questions, open horizons of Scripture, and scholarly inquiry.
              </p>
            </div>
            <div className="lg:col-span-6 relative min-h-[260px] bg-[#0F2B42]">
              <img
                src={PHOTOS.aboutSunrise}
                alt="Classical Greek limestone colonnade standing between dry desert earth and open blue sea"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </section>

        <div className="max-w-4xl mx-auto px-6 sm:px-10 pt-16 space-y-14">
          <section className="space-y-4">
            <p className="text-[11px] uppercase tracking-[0.22em] text-[#7A6238] font-semibold">Why We’re Here</p>
            <h2 className="font-serif font-medium text-3xl sm:text-4xl text-[#163B59]">
              The Journey Toward Truth
            </h2>
            <p className="text-[#2E4D66] leading-relaxed text-base">
              Inspired by John Bunyan’s <em>The Pilgrim’s Progress</em>, Lighthouse Keyes explores the spiritual
              journey from darkness toward light. Like a lighthouse standing firm on arid coastal ground between
              searching desert earth and the open blue sea—framed by classical pillars of learning and inquiry—we
              believe Scripture invites every traveler to reflect, question, learn, and discover the living wisdom of Christ.
            </p>
          </section>

          <section className="bg-[#E9E0CE]/75 border border-[#D8C19B] rounded-lg p-8 sm:p-10 space-y-5">
            <h2 className="font-serif font-medium text-3xl text-[#163B59]">Our Mission</h2>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-sm text-[#1C384E] leading-relaxed">
              <li>Encourage deeper scholarly understanding of the Bible.</li>
              <li>Explore the teachings and life of Jesus Christ.</li>
              <li>Share meaningful Christian reflections and essays.</li>
              <li>Connect biblical wisdom with contemporary culture.</li>
              <li>Welcome honest questions and respectful debate.</li>
              <li>Curate poetry, prayers, and spiritual encouragement.</li>
            </ul>
          </section>

          <section className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            {[
              { title: 'Biblical Reflections', body: 'Exploring Scripture, historical context, and redemptive hope.' },
              { title: 'Inspirational Writing', body: 'Stories and ideas that nurture steady courage and perseverance.' },
              { title: 'Wisdom & Dialogue', body: 'Examining moral conscience, humanity, and scholarly inquiry.' },
              { title: 'Healing & Restoration', body: 'Reflecting on forgiveness, repentance, and God’s grace.' },
            ].map((item) => (
              <div key={item.title} className="bg-white border border-[#DFD2BA] rounded-lg p-6 space-y-2">
                <h3 className="font-serif text-2xl font-medium text-[#163B59]">{item.title}</h3>
                <p className="text-xs sm:text-sm text-[#45637A] leading-relaxed">{item.body}</p>
              </div>
            ))}
          </section>

          <div className="text-center py-8 border-t border-[#DFD2BA] space-y-5">
            <p className="font-serif italic text-2xl text-[#163B59]">
              “Let the Word be your light, your guide, and your inspiration.”
            </p>
            <button
              type="button"
              onClick={() => onNavigate('articles')}
              className="px-7 py-3 rounded-md bg-[#163B59] text-white text-xs font-semibold uppercase tracking-[0.16em] hover:bg-[#1E4D73]"
            >
              Explore All Articles
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (route === 'bible-study') {
    const visibleBooks = bibleStudies.filter(
      (b) => testamentFilter === 'All' || b.testament === testamentFilter
    );
    return (
      <div className="bg-[#FBF9F4] text-[#163B59] min-h-screen pb-24">
        <section className="bg-[#163B59] text-white border-b border-[#B69A62]/40">
          <div className="max-w-[1440px] mx-auto grid grid-cols-1 lg:grid-cols-12 items-stretch min-h-[290px]">
            <div className="lg:col-span-7 flex flex-col justify-center px-6 sm:px-12 lg:px-16 py-12 space-y-3">
              <p className="text-[11px] uppercase tracking-[0.22em] text-[#D8C19B] font-semibold">
                Bible Study Library
              </p>
              <h1 className="font-serif font-medium text-4xl sm:text-5xl">Explore the Word of God</h1>
              <p className="text-sm text-[#DCE7F0] leading-relaxed max-w-2xl">
                Structured Old and New Testament guides with historical context, key chapters, and scholarly reflection questions.
              </p>
              <p className="text-xs text-[#A8C6DA] pt-1">{settings.bibleTranslation}</p>
            </div>
            <div className="lg:col-span-5 relative min-h-[200px] bg-[#0F2B42]">
              <img
                src={PHOTOS.wisdom}
                alt="Open Bible on limestone beside classical Greek pillar overlooking the blue sea"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </section>

        <div className="max-w-6xl mx-auto px-6 sm:px-10 pt-12 grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-4 space-y-4">
            <div className="flex gap-1.5 p-1 bg-[#E9E0CE] border border-[#D8C19B] rounded-md">
              {(['All', 'Old Testament', 'New Testament'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTestamentFilter(t)}
                  className={`flex-1 py-2 px-2 text-[11px] uppercase tracking-wider font-semibold rounded-sm transition-colors ${
                    testamentFilter === t ? 'bg-[#163B59] text-white' : 'text-[#2E4D66] hover:text-[#163B59]'
                  }`}
                >
                  {t === 'All' ? 'All' : t === 'Old Testament' ? 'Old' : 'New'}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              {visibleBooks.map((book) => (
                <button
                  key={book.id}
                  type="button"
                  onClick={() => setSelectedBookId(book.id)}
                  className={`w-full text-left p-4 rounded-lg border transition-colors ${
                    selectedBook?.id === book.id
                      ? 'bg-[#163B59] text-white border-[#163B59]'
                      : 'bg-white text-[#163B59] border-[#DFD2BA] hover:border-[#163B59]'
                  }`}
                >
                  <p className={`text-[10px] uppercase tracking-[0.16em] ${selectedBook?.id === book.id ? 'text-[#D8C19B]' : 'text-[#7A6238]'}`}>
                    {book.testament} · {book.group}
                  </p>
                  <p className="font-serif text-2xl font-medium mt-0.5">{book.title}</p>
                </button>
              ))}
            </div>
          </div>

          {selectedBook && (
            <div className="lg:col-span-8 bg-white border border-[#DFD2BA] rounded-lg p-7 sm:p-10 space-y-6">
              <div>
                <p className="text-[11px] uppercase tracking-[0.18em] text-[#7A6238] font-semibold">
                  {selectedBook.testament} · {selectedBook.group}
                </p>
                <h2 className="font-serif font-medium text-4xl text-[#163B59] mt-1">{selectedBook.title}</h2>
                <p className="text-[#2E4D66] leading-relaxed mt-3 text-sm sm:text-base">{selectedBook.introduction}</p>
              </div>

              <div className="p-6 rounded-md bg-[#E9E0CE]/60 border-y border-[#D8C19B]">
                <p className="text-[10px] uppercase tracking-[0.18em] text-[#7A6238] font-semibold mb-1.5">Key Verse</p>
                <p className="font-serif italic text-2xl text-[#163B59]">{selectedBook.keyVerse}</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <h3 className="font-serif font-medium text-2xl text-[#163B59] mb-2">Historical Context</h3>
                  <p className="text-xs sm:text-sm text-[#45637A] leading-relaxed">{selectedBook.context}</p>
                </div>
                <div>
                  <h3 className="font-serif font-medium text-2xl text-[#163B59] mb-2">Chapter Highlights</h3>
                  <ul className="space-y-1.5 text-xs sm:text-sm text-[#2E4D66]">
                    {selectedBook.chapterHighlights.map((ch) => (
                      <li key={ch}>{ch}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="pt-5 border-t border-[#EDE4D3] space-y-3">
                <h3 className="font-serif font-medium text-2xl text-[#163B59]">Reflection Questions</h3>
                <ul className="space-y-2 text-xs sm:text-sm text-[#2E4D66] list-disc list-inside">
                  {selectedBook.reflectionQuestions.map((q) => (
                    <li key={q}>{q}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (route === 'daily-verse') {
    const today = dailyVerses.find((v) => v.isToday) || dailyVerses[0];
    const archive = dailyVerses.filter((v) => v.id !== today?.id);

    const handleCopy = (id: string, text: string, ref: string) => {
      void navigator.clipboard?.writeText(`"${text}" — ${ref} (Lighthouse Keyes)`);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    };

    return (
      <div className="bg-[#FBF9F4] text-[#163B59] min-h-screen pb-24">
        <section className="relative bg-[#163B59] text-white py-20 px-6 sm:px-10 text-center overflow-hidden border-b border-[#B69A62]/40">
          <img
            src={PHOTOS.faithPsalms}
            alt="Open Book of Psalms facing open blue ocean horizon"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-25"
          />
          <div className="relative z-10 max-w-3xl mx-auto space-y-5">
            <p className="text-[11px] uppercase tracking-[0.24em] text-[#D8C19B] font-semibold">
              A Word for Today · {today.scheduledDate}
            </p>
            <h1 className="font-serif italic font-medium text-4xl sm:text-5xl leading-tight text-white">
              “{today.text}”
            </h1>
            <p className="text-sm font-semibold text-[#E9E0CE]">{today.reference}</p>
            <p className="text-sm text-[#DCE7F0] leading-relaxed max-w-xl mx-auto">
              {today.reflection}
            </p>
            <div className="pt-3 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => handleCopy(today.id, today.text, today.reference)}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-md bg-[#D8C19B] text-[#163B59] text-xs font-semibold uppercase tracking-[0.16em] hover:bg-[#E9E0CE]"
              >
                {copiedId === today.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedId === today.id ? 'Verse Copied' : 'Copy Verse'}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('bible-study')}
                className="px-6 py-2.5 rounded-md border border-[#E9E0CE]/50 text-white text-xs font-semibold uppercase tracking-[0.16em] hover:bg-white/10"
              >
                Open Bible Study
              </button>
            </div>
          </div>
        </section>

        <div className="max-w-4xl mx-auto px-6 sm:px-10 pt-14 space-y-10">
          <div className="bg-[#E9E0CE]/70 border border-[#D8C19B] rounded-lg p-7 space-y-2">
            <p className="text-[11px] uppercase tracking-[0.18em] text-[#7A6238] font-semibold">Chapter Context</p>
            <p className="text-sm text-[#163B59] leading-relaxed">{today.chapterSummary}</p>
          </div>

          <div className="space-y-4">
            <h2 className="font-serif font-medium text-3xl text-[#163B59]">Daily Word Archive</h2>
            {archive.map((v) => (
              <div key={v.id} className="bg-white border border-[#DFD2BA] rounded-lg p-6 space-y-2">
                <div className="flex items-center justify-between text-xs uppercase tracking-[0.14em] text-[#7A6238]">
                  <span className="font-semibold text-[#163B59]">{v.reference}</span>
                  <span className="tabular-nums">{v.scheduledDate}</span>
                </div>
                <p className="font-serif italic text-2xl text-[#163B59]">“{v.text}”</p>
                <p className="text-xs sm:text-sm text-[#45637A] leading-relaxed">{v.reflection}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (route === 'prayers') {
    const prayerCats = ['All', ...Array.from(new Set(prayers.map((p) => p.category)))];
    const filtered = prayers.filter((p) => prayerCategory === 'All' || p.category === prayerCategory);

    return (
      <div className="bg-[#FBF9F4] text-[#163B59] min-h-screen pb-24">
        <section className="bg-[#E9E0CE]/80 border-b border-[#D8C19B] py-16 px-6 sm:px-10 text-center">
          <div className="max-w-2xl mx-auto space-y-3">
            <p className="text-[11px] uppercase tracking-[0.22em] text-[#7A6238] font-semibold">Prayers Archive</p>
            <h1 className="font-serif font-medium text-4xl sm:text-5xl text-[#163B59]">A Quiet Place for Prayer</h1>
            <p className="text-sm text-[#2E4D66] leading-relaxed">
              Written prayers anchored in Scripture for morning stillness, evening rest, healing, and peace.
            </p>
          </div>
        </section>

        <div className="max-w-6xl mx-auto px-6 sm:px-10 pt-10 space-y-8">
          <div className="flex flex-wrap justify-center gap-2">
            {prayerCats.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setPrayerCategory(cat)}
                className={`px-4 py-2 rounded-md text-[11px] font-semibold uppercase tracking-[0.14em] transition-colors ${
                  prayerCategory === cat
                    ? 'bg-[#163B59] text-white'
                    : 'bg-white border border-[#D8C19B] text-[#163B59] hover:bg-[#E9E0CE]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {filtered.map((p) => (
              <div key={p.id} className="bg-white border border-[#DFD2BA] rounded-lg p-7 space-y-3">
                <div className="text-[11px] uppercase tracking-[0.14em] text-[#7A6238] font-medium">
                  {p.category} · {p.scriptureRef}
                </div>
                <h2 className="font-serif font-medium text-2xl text-[#163B59]">{p.title}</h2>
                <p className="text-sm text-[#2E4D66] leading-relaxed whitespace-pre-line">{p.body}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (route === 'videos') {
    const publishedVideos = videos.filter((v) => v.published);
    const vidCats = ['All', ...Array.from(new Set(publishedVideos.map((v) => v.category)))];
    const filtered = publishedVideos.filter((v) => videoCategory === 'All' || v.category === videoCategory);

    return (
      <div className="bg-[#FBF9F4] text-[#163B59] min-h-screen pb-24">
        <section className="bg-[#163B59] text-white py-16 px-6 sm:px-10 border-b border-[#B69A62]/40">
          <div className="max-w-6xl mx-auto space-y-2">
            <p className="text-[11px] uppercase tracking-[0.22em] text-[#D8C19B] font-semibold">Video Library</p>
            <h1 className="font-serif font-medium text-4xl sm:text-5xl">Watch, Listen and Reflect</h1>
            <p className="text-sm text-[#DCE7F0] max-w-2xl">
              Christian teachings, biblical studies, and inspirational visual reflections.
            </p>
          </div>
        </section>

        <div className="max-w-6xl mx-auto px-6 sm:px-10 pt-10 space-y-8">
          <div className="flex flex-wrap gap-2">
            {vidCats.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setVideoCategory(cat)}
                className={`px-4 py-2 rounded-md text-[11px] font-semibold uppercase tracking-[0.14em] ${
                  videoCategory === cat
                    ? 'bg-[#163B59] text-white'
                    : 'bg-white border border-[#D8C19B] text-[#163B59]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
            {filtered.map((vid) => (
              <button
                key={vid.id}
                type="button"
                onClick={() => setActiveVideo(vid)}
                className="group text-left bg-white border border-[#E5DAC5] rounded-lg overflow-hidden p-4 space-y-3 hover:border-[#163B59]/50 transition-colors"
              >
                <div className="relative aspect-[4/3] rounded-md bg-[#163B59] overflow-hidden">
                  <img
                    src={vid.thumbnailUrl}
                    alt={vid.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-[#163B59]/35 flex items-center justify-center">
                    <span className="w-12 h-12 rounded-full bg-[#D8C19B] text-[#163B59] flex items-center justify-center shadow-md">
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    </span>
                  </div>
                  <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-sm bg-[#163B59]/90 text-white text-[11px] tabular-nums">
                    {vid.duration}
                  </span>
                </div>
                <div className="space-y-1.5">
                  <p className="text-[11px] uppercase tracking-[0.14em] text-[#7A6238]">
                    {vid.category} · {vid.publishedDate}
                  </p>
                  <h2 className="font-serif font-medium text-2xl text-[#163B59]">{vid.title}</h2>
                  <p className="text-xs text-[#45637A] line-clamp-2">{vid.description}</p>
                </div>
              </button>
            ))}
          </div>
        </div>

        {activeVideo && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
          >
            <div className="bg-[#163B59] text-white rounded-lg max-w-3xl w-full overflow-hidden border border-[#D8C19B]/40 shadow-2xl">
              <div className="px-6 py-4 flex items-center justify-between border-b border-white/15">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.16em] text-[#D8C19B]">{activeVideo.category}</p>
                  <h3 className="font-serif text-2xl font-medium">{activeVideo.title}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveVideo(null)}
                  className="p-2 rounded-md text-[#DCE7F0] hover:text-white"
                  aria-label="Close video"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="aspect-video bg-black flex items-center justify-center">
                {activeVideo.videoUrl.includes('youtube.com/embed') || activeVideo.videoUrl.includes('vimeo.com') ? (
                  <iframe
                    src={activeVideo.videoUrl}
                    title={activeVideo.title}
                    className="w-full h-full border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                ) : (
                  <video controls className="w-full h-full" src={activeVideo.videoUrl} />
                )}
              </div>
              <div className="p-5 text-xs sm:text-sm text-[#DCE7F0]">{activeVideo.description}</div>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (route === 'communities') {
    const activeGroup = communities.find((c) => c.id === activeCommunityId) || communities[0];
    const isMember = joinedCommunityIds.includes(activeGroup.id);

    const handlePostSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!guestName.trim() || !newPostText.trim()) return;
      setPostError('');
      const postId = `post-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const payload: CommunityPost = {
        id: postId,
        authorUid: 'guest',
        authorName: guestName.trim(),
        body: newPostText.trim(),
        createdAt: new Date().toISOString(),
      };
      try {
        await setDoc(doc(db, 'communities', activeGroup.id, 'posts', postId), {
          authorUid: payload.authorUid,
          authorName: payload.authorName,
          body: payload.body,
          createdAt: payload.createdAt,
        });
        setCommunityPosts((prev) => [payload, ...prev]);
        setNewPostText('');
      } catch (err) {
        setPostError('Unable to post right now.');
        handleFirestoreError(err, OperationType.CREATE, `communities/${activeGroup.id}/posts/${postId}`);
      }
    };

    return (
      <div className="bg-[#FBF9F4] text-[#163B59] min-h-screen pb-24">
        <section className="bg-[#E9E0CE]/80 border-b border-[#D8C19B] py-16 px-6 sm:px-10 text-center">
          <div className="max-w-2xl mx-auto space-y-3">
            <p className="text-[11px] uppercase tracking-[0.22em] text-[#7A6238] font-semibold">Communities</p>
            <h1 className="font-serif font-medium text-4xl sm:text-5xl text-[#163B59]">
              Fellowship &amp; Dialogue Circles
            </h1>
            <p className="text-sm text-[#2E4D66]">
              Explore Scripture study groups, prayer circles, and thoughtful discussions open to all visitors.
            </p>
          </div>
        </section>

        <div className="max-w-6xl mx-auto px-6 sm:px-10 pt-10 grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-4 space-y-3">
            {communities.map((comm) => (
              <button
                key={comm.id}
                type="button"
                onClick={() => setActiveCommunityId(comm.id)}
                className={`w-full text-left p-5 rounded-lg border transition-colors ${
                  activeGroup.id === comm.id
                    ? 'bg-[#163B59] text-white border-[#163B59]'
                    : 'bg-white text-[#163B59] border-[#DFD2BA] hover:border-[#163B59]'
                }`}
              >
                <div className={`text-[10px] uppercase tracking-[0.16em] ${activeGroup.id === comm.id ? 'text-[#D8C19B]' : 'text-[#7A6238]'}`}>
                  {comm.topic} · {comm.memberCount} readers
                </div>
                <h2 className="font-serif font-medium text-2xl mt-1">{comm.name}</h2>
              </button>
            ))}
          </div>

          <div className="lg:col-span-8 space-y-6">
            <div className="bg-white border border-[#DFD2BA] rounded-lg p-7 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.16em] text-[#7A6238] font-semibold">{activeGroup.topic}</p>
                  <h2 className="font-serif font-medium text-3xl text-[#163B59]">{activeGroup.name}</h2>
                </div>
                <button
                  type="button"
                  onClick={() => toggleJoinCommunity(activeGroup.id)}
                  className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-md text-xs font-semibold uppercase tracking-[0.14em] ${
                    isMember
                      ? 'bg-[#B69A62] text-[#163B59]'
                      : 'bg-[#163B59] text-white hover:bg-[#1E4D73]'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>{isMember ? 'Following Circle' : 'Follow Circle'}</span>
                </button>
              </div>
              <p className="text-sm text-[#2E4D66] leading-relaxed">{activeGroup.description}</p>
              <div className="p-4 rounded-md bg-[#E9E0CE]/60 border border-[#D8C19B] text-xs text-[#163B59]">
                <strong>Weekly Focus:</strong> {activeGroup.announcement}
              </div>
            </div>

            <div className="bg-white border border-[#DFD2BA] rounded-lg p-6 space-y-5">
              <h3 className="font-serif font-medium text-2xl text-[#163B59]">Open Discussion</h3>
              <form onSubmit={handlePostSubmit} className="space-y-3">
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="text"
                    required
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Your Name"
                    className="sm:w-44 px-3.5 py-2.5 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md"
                  />
                  <input
                    type="text"
                    required
                    value={newPostText}
                    onChange={(e) => setNewPostText(e.target.value)}
                    placeholder={`Share a note in ${activeGroup.name}...`}
                    className="flex-1 px-4 py-2.5 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md"
                  />
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-md bg-[#163B59] text-white text-xs font-semibold uppercase tracking-[0.14em] inline-flex items-center justify-center gap-1.5 hover:bg-[#1E4D73]"
                  >
                    <span>Post</span>
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </div>
              </form>
              {postError && <p className="text-xs text-red-700">{postError}</p>}

              {communityPosts.length === 0 ? (
                <p className="text-xs text-[#5E778B]">Start the first fellowship note in this circle.</p>
              ) : (
                <div className="space-y-3">
                  {communityPosts.map((p) => (
                    <div key={p.id} className="p-4 rounded-md bg-[#FBF9F4] border border-[#DFD2BA] space-y-1">
                      <div className="flex justify-between text-xs text-[#5E778B]">
                        <span className="font-semibold text-[#163B59]">{p.authorName}</span>
                        <span className="tabular-nums">{p.createdAt.slice(0, 10)}</span>
                      </div>
                      <p className="text-sm text-[#2E4D66]">{p.body}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (route === 'contact') {
    const handleContactSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!contactName.trim() || !contactEmail.trim() || !contactSubject.trim() || !contactMessage.trim()) {
        setContactErr('Please complete all fields before sending.');
        return;
      }
      setContactErr('');
      setContactStatus('sending');
      try {
        await submitContactMessage({
          name: contactName,
          email: contactEmail,
          subject: contactSubject,
          message: contactMessage,
        });
        setContactStatus('sent');
        setContactName('');
        setContactEmail('');
        setContactSubject('');
        setContactMessage('');
      } catch {
        setContactStatus('error');
        setContactErr('Unable to send message right now.');
      }
    };

    return (
      <div className="bg-[#FBF9F4] text-[#163B59] min-h-screen py-16 px-6 sm:px-10">
        <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-5 space-y-5">
            <p className="text-[11px] uppercase tracking-[0.22em] text-[#7A6238] font-semibold">Contact Us</p>
            <h1 className="font-serif font-medium text-4xl sm:text-5xl text-[#163B59]">Get in Touch</h1>
            <p className="text-sm text-[#2E4D66] leading-relaxed">
              Questions about an essay, reflection notes, or writing contributions are warmly welcomed.
            </p>
            <div className="bg-[#E9E0CE]/80 border border-[#D8C19B] rounded-lg p-6 space-y-3 text-sm">
              <div>
                <p className="text-[10px] uppercase tracking-[0.18em] text-[#7A6238] font-semibold">General Enquiries</p>
                <p className="font-semibold text-[#163B59]">{settings.contactEmail}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-[0.18em] text-[#7A6238] font-semibold">Writing &amp; Contributions</p>
                <p className="font-semibold text-[#163B59]">{settings.submissionsEmail}</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white border border-[#DFD2BA] rounded-lg p-7 sm:p-9">
            {contactStatus === 'sent' ? (
              <div className="py-12 text-center space-y-3">
                <CheckCircle2 className="w-10 h-10 text-[#163B59] mx-auto" />
                <h2 className="font-serif text-3xl font-medium">Message Received</h2>
                <p className="text-sm text-[#45637A] max-w-sm mx-auto">
                  Thank you for writing to Lighthouse Keyes.
                </p>
                <button
                  type="button"
                  onClick={() => setContactStatus('idle')}
                  className="mt-2 px-6 py-2.5 rounded-md bg-[#163B59] text-white text-xs font-semibold uppercase tracking-[0.16em]"
                >
                  Send Another Message
                </button>
              </div>
            ) : (
              <form onSubmit={handleContactSubmit} className="space-y-4">
                <div>
                  <label htmlFor="c-name" className="block text-[11px] uppercase tracking-wider text-[#45637A] font-semibold mb-1">
                    Full Name
                  </label>
                  <input
                    id="c-name"
                    type="text"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md"
                  />
                </div>
                <div>
                  <label htmlFor="c-email" className="block text-[11px] uppercase tracking-wider text-[#45637A] font-semibold mb-1">
                    Email Address
                  </label>
                  <input
                    id="c-email"
                    type="email"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md"
                  />
                </div>
                <div>
                  <label htmlFor="c-subject" className="block text-[11px] uppercase tracking-wider text-[#45637A] font-semibold mb-1">
                    Subject
                  </label>
                  <input
                    id="c-subject"
                    type="text"
                    value={contactSubject}
                    onChange={(e) => setContactSubject(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md"
                  />
                </div>
                <div>
                  <label htmlFor="c-msg" className="block text-[11px] uppercase tracking-wider text-[#45637A] font-semibold mb-1">
                    Message
                  </label>
                  <textarea
                    id="c-msg"
                    rows={5}
                    value={contactMessage}
                    onChange={(e) => setContactMessage(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md"
                  />
                </div>
                {contactErr && (
                  <p className="text-xs text-red-700" role="alert">
                    {contactErr}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={contactStatus === 'sending'}
                  className="px-7 py-3 rounded-md bg-[#163B59] text-white text-xs font-semibold uppercase tracking-[0.16em] hover:bg-[#1E4D73]"
                >
                  {contactStatus === 'sending' ? 'Sending...' : 'Send Message'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (route === 'privacy') {
    return (
      <div className="bg-[#FBF9F4] text-[#163B59] py-16 px-6 sm:px-10">
        <div className="max-w-3xl mx-auto space-y-6">
          <p className="text-[11px] uppercase tracking-[0.22em] text-[#7A6238] font-semibold">Legal &amp; Stewardship</p>
          <h1 className="font-serif font-medium text-4xl">Privacy Policy</h1>
          <ol className="space-y-4 text-sm text-[#2E4D66] leading-relaxed list-decimal list-inside bg-white border border-[#DFD2BA] rounded-lg p-7">
            <li><strong>Reader Privacy:</strong> Reading history and article bookmarks are stored locally in your browser without requiring personal accounts.</li>
            <li><strong>Contact &amp; Questions:</strong> Messages and questions submitted via forms are reviewed solely by editorial administrators.</li>
            <li><strong>Newsletter Subscriptions:</strong> Email addresses are used solely to deliver new Lighthouse Keyes articles and reflections.</li>
            <li><strong>Inquiries:</strong> Contact {settings.contactEmail} for any privacy or removal request.</li>
          </ol>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#FBF9F4] text-[#163B59] py-16 px-6 sm:px-10">
      <div className="max-w-3xl mx-auto space-y-6">
        <p className="text-[11px] uppercase tracking-[0.22em] text-[#7A6238] font-semibold">Accessibility Commitment</p>
        <h1 className="font-serif font-medium text-4xl">Accessibility at Lighthouse Keyes</h1>
        <ul className="space-y-2.5 text-sm text-[#2E4D66] list-disc list-inside bg-white border border-[#DFD2BA] rounded-lg p-7">
          <li>Clear semantic headings and comfortable editorial reading measure (65–75ch).</li>
          <li>Keyboard-navigable menus, filters, modals, and form controls.</li>
          <li>Descriptive alternative text for all editorial photography.</li>
          <li>WCAG AA contrast across Deep Ocean Blue, Limestone, Desert Sand, and Warm White surfaces.</li>
        </ul>
        <p className="text-sm text-[#45637A]">
          Report accessibility barriers to <strong>{settings.contactEmail}</strong>.
        </p>
      </div>
    </div>
  );
}
