import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  Play,
  Send,
  Users,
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
import { BrandWordmark } from '../components/BrandWordmark';
import { VideoPlayerModal } from '../components/VideoPlayerModal';
import { EngagementStatsStrip, ItemCommentsSection } from '../components/EngagementBar';
import { getInstantThumbnailFromVideoUrl } from '../lib/videoUtils';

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
    recordEngagementView,
  } = usePlatform();

  // Bible study state
  const [selectedBookId, setSelectedBookId] = useState<string>(bibleStudies[0]?.id || 'genesis');
  const [testamentFilter, setTestamentFilter] = useState<'All' | 'Old Testament' | 'New Testament'>('All');

  const selectedBook: BibleBookStudy | undefined =
    bibleStudies.find((b) => b.id === selectedBookId) || bibleStudies[0];

  // Daily verse copy & expandable archive comments
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [openVerseComments, setOpenVerseComments] = useState<Record<string, boolean>>({});

  // Prayer filter & expandable prayer comments
  const [prayerCategory, setPrayerCategory] = useState('All');
  const [openPrayerComments, setOpenPrayerComments] = useState<Record<string, boolean>>({});

  // Video modal & filter
  const [videoCategory, setVideoCategory] = useState('All');
  const [activeVideo, setActiveVideo] = useState<VideoRecord | null>(null);

  // Community posts
  const [activeCommunityId, setActiveCommunityId] = useState<string>(communities[0]?.id || 'comm-bible-study');
  const [communityPosts, setCommunityPosts] = useState<CommunityPost[]>([]);
  const [guestName, setGuestName] = useState('');
  const [newPostText, setNewPostText] = useState('');
  const [postError, setPostError] = useState('');
  const [postingCommunity, setPostingCommunity] = useState(false);

  // Contact form
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactSubject, setContactSubject] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactStatus, setContactStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [contactErr, setContactErr] = useState('');

  const todayDailyVerse = dailyVerses.find((v) => v.isToday) || dailyVerses[0];

  useEffect(() => {
    if (route === 'bible-study' && selectedBook?.id) {
      void recordEngagementView('bibleStudy', selectedBook.id);
    } else if (route === 'daily-verse' && todayDailyVerse?.id) {
      void recordEngagementView('dailyVerse', todayDailyVerse.id);
    }
  }, [route, selectedBook?.id, todayDailyVerse?.id, recordEngagementView]);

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
      <div className="w-full bg-[#FBF9F4] text-[#163B59] lk-aura-surface pb-24">
        <section className="w-full bg-[#163B59] text-white border-b border-[#B69A62]/60">
          <div className="w-full grid grid-cols-1 lg:grid-cols-12 items-stretch min-h-[380px]">
            <div className="lg:col-span-6 flex flex-col justify-center px-6 sm:px-10 lg:px-14 xl:px-20 py-14 space-y-4">
              <p className="font-engraved text-[11px] uppercase tracking-[0.22em] text-[#D8C19B] font-semibold flex items-center gap-2.5">
                <span className="inline-block w-6 h-px bg-[#B69A62]" aria-hidden="true" />
                <span>
                  About{' '}
                  <BrandWordmark className="text-xl text-white normal-case tracking-normal ml-1" />
                </span>
              </p>
              <h1 className="font-serif font-semibold text-4xl sm:text-5xl leading-tight">
                A Spiritual Pilgrimage From Darkness Into{' '}
                <span className="italic text-[#D8C19B]">Light</span>
              </h1>
              <p className="text-sm sm:text-base text-[#DCE7F0] leading-relaxed max-w-xl">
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
              <div className="pointer-events-none absolute inset-4 rounded-2xl border border-[#D8C19B]/40" aria-hidden="true" />
            </div>
          </div>
        </section>

        <div className="w-full px-6 sm:px-10 lg:px-14 xl:px-20 pt-16 space-y-14">
          <section className="max-w-4xl space-y-4">
            <p className="font-engraved text-[11px] uppercase tracking-[0.22em] text-[#7A6238] font-semibold flex items-center gap-2.5">
              <span className="inline-block w-6 h-px bg-[#B69A62]" aria-hidden="true" />
              <span>Why We’re Here</span>
            </p>
            <h2 className="font-serif font-semibold text-3xl sm:text-4xl text-[#163B59]">
              The Journey Toward Truth
            </h2>
            <p className="text-[#2E4D66] leading-relaxed text-base">
              Inspired by John Bunyan’s <em>The Pilgrim’s Progress</em>,{' '}
              <BrandWordmark className="text-xl text-[#163B59]" /> explores the spiritual
              journey from darkness toward light. Like a lighthouse standing firm on arid coastal ground between
              searching desert earth and the open blue sea—framed by classical pillars of learning and inquiry—we
              believe Scripture invites every traveler to reflect, question, learn, and discover the living wisdom of Christ.
            </p>
          </section>

          <section className="lk-limestone-panel rounded-2xl p-8 sm:p-10 space-y-6">
            <div className="flex items-center justify-between border-b border-[#B69A62]/45 pb-4">
              <h2 className="font-serif font-semibold text-3xl text-[#163B59]">Our Mission</h2>
              <span className="font-engraved text-[10px] uppercase tracking-[0.2em] text-[#7A6238] font-semibold">
                Six Commitments
              </span>
            </div>
            <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm text-[#1C384E] leading-relaxed">
              <li className="bg-white/90 border border-[#DFD2BA] rounded-xl p-5 shadow-xs">Encourage deeper scholarly understanding of the Bible.</li>
              <li className="bg-white/90 border border-[#DFD2BA] rounded-xl p-5 shadow-xs">Explore the teachings and life of Jesus Christ.</li>
              <li className="bg-white/90 border border-[#DFD2BA] rounded-xl p-5 shadow-xs">Share meaningful Christian reflections and essays.</li>
              <li className="bg-white/90 border border-[#DFD2BA] rounded-xl p-5 shadow-xs">Connect biblical wisdom with contemporary culture.</li>
              <li className="bg-white/90 border border-[#DFD2BA] rounded-xl p-5 shadow-xs">Welcome honest questions and respectful debate.</li>
              <li className="bg-white/90 border border-[#DFD2BA] rounded-xl p-5 shadow-xs">Curate poetry, prayers, and spiritual encouragement.</li>
            </ul>
          </section>

          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              { idx: 'I', title: 'Biblical Reflections', body: 'Exploring Scripture, historical context, and redemptive hope.' },
              { idx: 'II', title: 'Inspirational Writing', body: 'Stories and ideas that nurture steady courage and perseverance.' },
              { idx: 'III', title: 'Wisdom & Dialogue', body: 'Examining moral conscience, humanity, and scholarly inquiry.' },
              { idx: 'IV', title: 'Healing & Restoration', body: 'Reflecting on forgiveness, repentance, and God’s grace.' },
            ].map((item) => (
              <div key={item.title} className="lk-vintage-card rounded-2xl p-6 space-y-2.5">
                <p className="font-engraved text-[10px] uppercase tracking-[0.2em] text-[#7A6238] font-semibold pb-2 border-b border-[#EDE4D3]">
                  Pillar {item.idx}
                </p>
                <h3 className="font-serif text-2xl font-semibold text-[#163B59]">{item.title}</h3>
                <p className="text-xs sm:text-sm text-[#45637A] leading-relaxed">{item.body}</p>
              </div>
            ))}
          </section>

          <div className="text-center py-10 border-y border-[#B69A62]/55 space-y-5">
            <div className="flex items-center justify-center gap-3 text-[#B69A62]" aria-hidden="true">
              <span className="w-12 h-px bg-[#B69A62]/65" />
              <span className="text-xs">❖</span>
              <span className="w-12 h-px bg-[#B69A62]/65" />
            </div>
            <p className="font-serif italic text-2xl sm:text-3xl text-[#163B59]">
              “Let the Word be your light, your guide, and your inspiration.”
            </p>
            <button
              type="button"
              onClick={() => onNavigate('articles')}
              className="px-7 py-3 rounded-full bg-[#163B59] text-white text-xs font-semibold uppercase tracking-[0.16em] hover:bg-[#1E4D73] transition-colors shadow-sm"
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
      <div className="w-full bg-[#FBF9F4] text-[#163B59] lk-aura-surface min-h-screen pb-24">
        <section className="w-full bg-[#163B59] text-white border-b border-[#B69A62]/60">
          <div className="w-full grid grid-cols-1 lg:grid-cols-12 items-stretch min-h-[310px]">
            <div className="lg:col-span-7 flex flex-col justify-center px-6 sm:px-10 lg:px-14 xl:px-20 py-14 space-y-3.5">
              <p className="font-engraved text-[11px] uppercase tracking-[0.22em] text-[#D8C19B] font-semibold flex items-center gap-2.5">
                <span className="inline-block w-6 h-px bg-[#B69A62]" aria-hidden="true" />
                <span>Bible Study Library</span>
              </p>
              <h1 className="font-serif font-semibold text-4xl sm:text-5xl">Explore the Word of God</h1>
              <p className="text-sm sm:text-base text-[#DCE7F0] leading-relaxed max-w-2xl">
                Structured Old and New Testament guides with historical context, key chapters, and scholarly reflection questions.
              </p>
              <p className="text-xs text-[#A8C6DA] pt-1">{settings.bibleTranslation}</p>
            </div>
            <div className="lg:col-span-5 relative min-h-[220px] bg-[#0F2B42]">
              <img
                src={PHOTOS.wisdom}
                alt="Open Bible on limestone beside classical Greek pillar overlooking the blue sea"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="pointer-events-none absolute inset-3.5 rounded-2xl border border-[#D8C19B]/40" aria-hidden="true" />
            </div>
          </div>
        </section>

        <div className="w-full px-6 sm:px-10 lg:px-14 xl:px-20 pt-12 grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-4 space-y-4">
            <div className="flex gap-1.5 p-1.5 bg-[#E9E0CE] border border-[#B69A62]/55 rounded-full">
              {(['All', 'Old Testament', 'New Testament'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTestamentFilter(t)}
                  className={`flex-1 py-2 px-3 text-[11px] uppercase tracking-wider font-semibold rounded-full transition-colors ${
                    testamentFilter === t ? 'bg-[#163B59] text-white shadow-xs' : 'text-[#2E4D66] hover:text-[#163B59]'
                  }`}
                >
                  {t === 'All' ? 'All' : t === 'Old Testament' ? 'Old' : 'New'}
                </button>
              ))}
            </div>

            <div className="space-y-2.5">
              {visibleBooks.map((book) => (
                <button
                  key={book.id}
                  type="button"
                  onClick={() => setSelectedBookId(book.id)}
                  className={`w-full text-left p-4.5 rounded-2xl border transition-all duration-200 ${
                    selectedBook?.id === book.id
                      ? 'bg-[#163B59] text-white border-[#B69A62] shadow-[0_12px_28px_rgba(22,59,89,0.16)]'
                      : 'bg-white/95 text-[#163B59] border-[#DFD2BA] hover:border-[#163B59]'
                  }`}
                >
                  <p className={`font-engraved text-[10px] uppercase tracking-[0.18em] ${selectedBook?.id === book.id ? 'text-[#D8C19B]' : 'text-[#7A6238]'}`}>
                    {book.testament} · {book.group}
                  </p>
                  <p className="font-serif text-2xl font-semibold mt-0.5">{book.title}</p>
                </button>
              ))}
            </div>
          </div>

          {selectedBook && (
            <div className="lg:col-span-8 lk-folio-panel rounded-2xl p-7 sm:p-10 space-y-7">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="font-engraved text-[11px] uppercase tracking-[0.18em] text-[#7A6238] font-semibold">
                    {selectedBook.testament} · {selectedBook.group}
                  </p>
                  <EngagementStatsStrip
                    targetType="bibleStudy"
                    itemId={selectedBook.id}
                    onCommentClick={() =>
                      document.getElementById('bible-study-comments')?.scrollIntoView({ behavior: 'smooth' })
                    }
                  />
                </div>
                <h2 className="font-serif font-semibold text-4xl sm:text-5xl text-[#163B59]">{selectedBook.title}</h2>
                <p className="text-[#2E4D66] leading-relaxed pt-1 text-sm sm:text-base">{selectedBook.introduction}</p>
              </div>

              <div className="lk-limestone-panel rounded-2xl p-6 sm:p-7 space-y-2">
                <p className="font-engraved text-[10px] uppercase tracking-[0.2em] text-[#7A6238] font-semibold">Key Verse</p>
                <p className="font-serif italic text-2xl sm:text-[26px] text-[#163B59] leading-relaxed">“{selectedBook.keyVerse}”</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-1">
                <div className="space-y-2">
                  <h3 className="font-serif font-semibold text-2xl text-[#163B59] pb-1.5 border-b border-[#EDE4D3]">Historical Context</h3>
                  <p className="text-xs sm:text-sm text-[#45637A] leading-relaxed">{selectedBook.context}</p>
                </div>
                <div className="space-y-2">
                  <h3 className="font-serif font-semibold text-2xl text-[#163B59] pb-1.5 border-b border-[#EDE4D3]">Chapter Highlights</h3>
                  <ul className="space-y-1.5 text-xs sm:text-sm text-[#2E4D66]">
                    {selectedBook.chapterHighlights.map((ch) => (
                      <li key={ch}>{ch}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="pt-5 border-t border-[#D8C19B] space-y-3">
                <h3 className="font-serif font-semibold text-2xl text-[#163B59]">Reflection Questions</h3>
                <ul className="space-y-2.5 text-xs sm:text-sm text-[#2E4D66] list-disc list-inside leading-relaxed">
                  {selectedBook.reflectionQuestions.map((q) => (
                    <li key={q}>{q}</li>
                  ))}
                </ul>
              </div>

              <div id="bible-study-comments" className="pt-6 border-t border-[#D8C19B]">
                <ItemCommentsSection
                  targetType="bibleStudy"
                  itemId={selectedBook.id}
                  itemTitle={`Bible Study: ${selectedBook.title}`}
                  heading={`${selectedBook.title} Study Comments`}
                  placeholder="Share your study notes, questions, or insights on this book..."
                />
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
      void navigator.clipboard?.writeText(`"${text}" — ${ref} (LighthouseKeyes)`);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    };

    return (
      <div className="w-full bg-[#FBF9F4] text-[#163B59] lk-aura-surface min-h-screen pb-24">
        <section className="w-full relative bg-[#163B59] text-white py-20 px-6 sm:px-10 lg:px-14 xl:px-20 text-center overflow-hidden border-b border-[#B69A62]/60">
          <img
            src={PHOTOS.faithPsalms}
            alt="Open Book of Psalms facing open blue ocean horizon"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-25"
          />
          <div className="pointer-events-none absolute inset-4 sm:inset-6 rounded-2xl border border-[#D8C19B]/30" aria-hidden="true" />
          <div className="relative z-10 max-w-4xl mx-auto space-y-5">
            <p className="font-engraved text-[11px] uppercase tracking-[0.24em] text-[#D8C19B] font-semibold">
              A Word for Today · {today.scheduledDate}
            </p>
            <h1 className="font-serif italic font-medium text-4xl sm:text-5xl leading-tight text-white">
              “{today.text}”
            </h1>
            <div className="flex items-center justify-center gap-3 text-[#B69A62]" aria-hidden="true">
              <span className="w-10 h-px bg-[#B69A62]/70" />
              <span className="text-[10px]">◆</span>
              <span className="w-10 h-px bg-[#B69A62]/70" />
            </div>
            <p className="font-engraved text-sm font-semibold tracking-[0.16em] text-[#E9E0CE]">{today.reference}</p>
            <p className="text-sm sm:text-base text-[#DCE7F0] leading-relaxed max-w-2xl mx-auto">
              {today.reflection}
            </p>
            <div className="flex justify-center pt-1">
              <EngagementStatsStrip
                targetType="dailyVerse"
                itemId={today.id}
                tone="dark"
                onCommentClick={() =>
                  document.getElementById('daily-verse-comments')?.scrollIntoView({ behavior: 'smooth' })
                }
              />
            </div>
            <div className="pt-2 flex flex-wrap justify-center gap-3.5">
              <button
                type="button"
                onClick={() => handleCopy(today.id, today.text, today.reference)}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#D8C19B] text-[#163B59] text-xs font-semibold uppercase tracking-[0.16em] hover:bg-[#E9E0CE] transition-colors"
              >
                {copiedId === today.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedId === today.id ? 'Verse Copied' : 'Copy Verse'}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('bible-study')}
                className="px-6 py-2.5 rounded-full border border-[#E9E0CE]/65 text-white text-xs font-semibold uppercase tracking-[0.16em] hover:bg-white/10 transition-colors"
              >
                Open Bible Study
              </button>
            </div>
          </div>
        </section>

        <div className="w-full px-6 sm:px-10 lg:px-14 xl:px-20 pt-14 space-y-10">
          <div className="lk-limestone-panel rounded-2xl p-7 sm:p-8 space-y-2.5">
            <p className="font-engraved text-[11px] uppercase tracking-[0.2em] text-[#7A6238] font-semibold">Chapter Context</p>
            <p className="text-sm sm:text-base text-[#163B59] leading-relaxed">{today.chapterSummary}</p>
          </div>

          <div id="daily-verse-comments" className="lk-folio-panel rounded-2xl p-6 sm:p-8">
            <ItemCommentsSection
              targetType="dailyVerse"
              itemId={today.id}
              itemTitle={`Daily Word: ${today.reference}`}
              heading="Reflections & Comments on Today’s Word"
              placeholder="Share how this Scripture speaks to your day..."
            />
          </div>

          <div className="space-y-5">
            <h2 className="font-serif font-semibold text-3xl sm:text-4xl text-[#163B59]">Daily Word Archive</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {archive.map((v) => {
                const isOpen = Boolean(openVerseComments[v.id]);
                return (
                  <div key={v.id} className="lk-vintage-card rounded-2xl p-6 sm:p-7 space-y-3.5">
                    <div className="flex items-center justify-between font-engraved text-[11px] uppercase tracking-[0.16em] text-[#7A6238] pb-2 border-b border-[#EDE4D3]">
                      <span className="font-semibold text-[#163B59]">{v.reference}</span>
                      <span className="tabular-nums">{v.scheduledDate}</span>
                    </div>
                    <p className="font-serif italic text-2xl text-[#163B59] leading-snug">“{v.text}”</p>
                    <p className="text-xs sm:text-sm text-[#45637A] leading-relaxed">{v.reflection}</p>
                    <div className="pt-2 border-t border-[#EDE4D3] flex flex-wrap items-center justify-between gap-2">
                      <EngagementStatsStrip
                        targetType="dailyVerse"
                        itemId={v.id}
                        compact
                        onCommentClick={() => {
                          void recordEngagementView('dailyVerse', v.id);
                          setOpenVerseComments((prev) => ({ ...prev, [v.id]: !prev[v.id] }));
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          void recordEngagementView('dailyVerse', v.id);
                          setOpenVerseComments((prev) => ({ ...prev, [v.id]: !prev[v.id] }));
                        }}
                        className="text-xs font-semibold text-[#163B59] hover:text-[#4B84A6] underline underline-offset-4"
                      >
                        {isOpen ? 'Hide Comments' : 'Add / View Comments'}
                      </button>
                    </div>
                    {isOpen && (
                      <div className="pt-3 border-t border-[#EDE4D3]">
                        <ItemCommentsSection
                          targetType="dailyVerse"
                          itemId={v.id}
                          itemTitle={`Daily Word: ${v.reference}`}
                          compact
                          hideStatsHeader
                          placeholder="Share a reflection on this verse..."
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (route === 'prayers') {
    const prayerCats = ['All', ...Array.from(new Set(prayers.map((p) => p.category)))];
    const filtered = prayers.filter((p) => prayerCategory === 'All' || p.category === prayerCategory);

    return (
      <div className="w-full bg-[#FBF9F4] text-[#163B59] lk-aura-surface min-h-screen pb-24">
        <section className="w-full bg-[#E9E0CE]/85 lk-vintage-grain border-b border-[#B69A62]/55 py-16 px-6 sm:px-10 lg:px-14 xl:px-20 text-center">
          <div className="max-w-3xl mx-auto space-y-3.5">
            <p className="font-engraved text-[11px] uppercase tracking-[0.22em] text-[#7A6238] font-semibold">Prayers Archive</p>
            <h1 className="font-serif font-semibold text-4xl sm:text-5xl text-[#163B59]">A Quiet Place for Prayer</h1>
            <div className="flex items-center justify-center gap-3 text-[#B69A62]" aria-hidden="true">
              <span className="w-10 h-px bg-[#B69A62]/70" />
              <span className="text-[10px]">❖</span>
              <span className="w-10 h-px bg-[#B69A62]/70" />
            </div>
            <p className="text-sm sm:text-base text-[#2E4D66] leading-relaxed">
              Written prayers anchored in Scripture for morning stillness, evening rest, healing, and peace.
            </p>
          </div>
        </section>

        <div className="w-full px-6 sm:px-10 lg:px-14 xl:px-20 pt-10 space-y-8">
          <div className="flex flex-wrap justify-center gap-2">
            {prayerCats.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setPrayerCategory(cat)}
                className={`px-4 py-2 rounded-full text-xs font-semibold transition-colors ${
                  prayerCategory === cat
                    ? 'bg-[#163B59] text-white shadow-xs'
                    : 'bg-white border border-[#D8C19B] text-[#163B59] hover:bg-[#E9E0CE]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7 items-start">
            {filtered.map((p) => {
              const isOpen = Boolean(openPrayerComments[p.id]);
              return (
                <div key={p.id} className="lk-vintage-card rounded-2xl p-7 flex flex-col justify-between space-y-4">
                  <div className="space-y-3">
                    <div className="font-engraved text-[11px] uppercase tracking-[0.14em] text-[#7A6238] font-medium pb-2 border-b border-[#EDE4D3]">
                      {p.category} · {p.scriptureRef}
                    </div>
                    <h2 className="font-serif font-semibold text-2xl text-[#163B59]">{p.title}</h2>
                    <p className="text-sm text-[#2E4D66] leading-relaxed whitespace-pre-line">{p.body}</p>
                  </div>
                  <div className="space-y-3 pt-2 border-t border-[#EDE4D3]">
                    <p className="font-serif italic text-xs text-[#7A6238]">
                      Scripture Anchor · {p.scriptureRef}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <EngagementStatsStrip
                        targetType="prayer"
                        itemId={p.id}
                        compact
                        onCommentClick={() => {
                          void recordEngagementView('prayer', p.id);
                          setOpenPrayerComments((prev) => ({ ...prev, [p.id]: !prev[p.id] }));
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          void recordEngagementView('prayer', p.id);
                          setOpenPrayerComments((prev) => ({ ...prev, [p.id]: !prev[p.id] }));
                        }}
                        className="text-xs font-semibold text-[#163B59] hover:text-[#4B84A6] underline underline-offset-4"
                      >
                        {isOpen ? 'Hide Comments' : 'Comments & Amen'}
                      </button>
                    </div>
                    {isOpen && (
                      <div className="pt-3 border-t border-[#EDE4D3]">
                        <ItemCommentsSection
                          targetType="prayer"
                          itemId={p.id}
                          itemTitle={`Prayer: ${p.title}`}
                          compact
                          hideStatsHeader
                          placeholder="Leave a prayer note or Amen..."
                        />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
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
      <div className="w-full bg-[#FBF9F4] text-[#163B59] lk-aura-surface min-h-screen pb-24">
        <section className="w-full bg-[#163B59] text-white py-16 px-6 sm:px-10 lg:px-14 xl:px-20 border-b border-[#B69A62]/60">
          <div className="w-full space-y-2.5">
            <p className="font-engraved text-[11px] uppercase tracking-[0.22em] text-[#D8C19B] font-semibold flex items-center gap-2.5">
              <span className="inline-block w-6 h-px bg-[#B69A62]" aria-hidden="true" />
              <span>Video Library</span>
            </p>
            <h1 className="font-serif font-semibold text-4xl sm:text-5xl">Watch, Listen and Reflect</h1>
            <p className="text-sm sm:text-base text-[#DCE7F0] max-w-2xl">
              Christian teachings, biblical studies, and inspirational visual reflections.
            </p>
          </div>
        </section>

        <div className="w-full px-6 sm:px-10 lg:px-14 xl:px-20 pt-10 space-y-8">
          <div className="flex flex-wrap gap-2">
            {vidCats.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setVideoCategory(cat)}
                className={`px-4 py-2 rounded-full text-xs font-semibold transition-colors ${
                  videoCategory === cat
                    ? 'bg-[#163B59] text-white shadow-xs'
                    : 'bg-white border border-[#D8C19B] text-[#163B59] hover:bg-[#E9E0CE]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {filtered.map((vid) => (
              <div
                key={vid.id}
                role="button"
                tabIndex={0}
                onClick={() => setActiveVideo(vid)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setActiveVideo(vid);
                  }
                }}
                className="group text-left lk-vintage-card rounded-2xl overflow-hidden cursor-pointer flex flex-col justify-between"
              >
                <div>
                  <div className="relative aspect-[16/10] bg-[#163B59] overflow-hidden">
                    <img
                      src={vid.thumbnailUrl || getInstantThumbnailFromVideoUrl(vid.videoUrl) || PHOTOS.heroLighthouse}
                      alt={vid.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
                    />
                    <div className="pointer-events-none absolute inset-2.5 rounded-xl border border-white/30" aria-hidden="true" />
                    <div className="absolute inset-0 bg-[#163B59]/35 flex items-center justify-center">
                      <span className="w-12 h-12 rounded-full bg-[#D8C19B] text-[#163B59] flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform">
                        <Play className="w-4 h-4 fill-current ml-0.5" />
                      </span>
                    </div>
                    <span className="absolute bottom-3 right-3 px-2.5 py-0.5 rounded-full bg-[#163B59]/90 text-white text-[11px] tabular-nums">
                      {vid.duration}
                    </span>
                  </div>
                  <div className="p-6 space-y-2">
                    <p className="font-engraved text-[11px] uppercase tracking-[0.14em] text-[#7A6238]">
                      {vid.category} · {vid.publishedDate}
                    </p>
                    <h2 className="font-serif font-semibold text-2xl text-[#163B59] leading-snug">{vid.title}</h2>
                    <p className="text-xs sm:text-sm text-[#45637A] line-clamp-2 leading-relaxed">{vid.description}</p>
                  </div>
                </div>
                <div className="px-6 pb-5 pt-3 border-t border-[#EDE4D3] flex items-center justify-between">
                  <EngagementStatsStrip
                    targetType="video"
                    itemId={vid.id}
                    compact
                    onCommentClick={() => setActiveVideo(vid)}
                  />
                  <span className="text-xs font-semibold text-[#163B59] group-hover:text-[#4B84A6]">
                    Watch &amp; Discuss →
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {activeVideo && (
          <VideoPlayerModal video={activeVideo} onClose={() => setActiveVideo(null)} />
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
      setPostingCommunity(true);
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
      } finally {
        setPostingCommunity(false);
      }
    };

    return (
      <div className="w-full bg-[#FBF9F4] text-[#163B59] lk-aura-surface min-h-screen pb-24">
        <section className="w-full bg-[#E9E0CE]/85 lk-vintage-grain border-b border-[#B69A62]/55 py-16 px-6 sm:px-10 lg:px-14 xl:px-20 text-center">
          <div className="max-w-3xl mx-auto space-y-3.5">
            <p className="font-engraved text-[11px] uppercase tracking-[0.22em] text-[#7A6238] font-semibold">Communities</p>
            <h1 className="font-serif font-semibold text-4xl sm:text-5xl text-[#163B59]">
              Fellowship &amp; Dialogue Circles
            </h1>
            <div className="flex items-center justify-center gap-3 text-[#B69A62]" aria-hidden="true">
              <span className="w-10 h-px bg-[#B69A62]/70" />
              <span className="text-[10px]">❖</span>
              <span className="w-10 h-px bg-[#B69A62]/70" />
            </div>
            <p className="text-sm sm:text-base text-[#2E4D66]">
              Explore Scripture study groups, prayer circles, and thoughtful discussions open to all visitors.
            </p>
          </div>
        </section>

        <div className="w-full px-6 sm:px-10 lg:px-14 xl:px-20 pt-10 grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-4 space-y-3">
            {communities.map((comm) => (
              <button
                key={comm.id}
                type="button"
                onClick={() => setActiveCommunityId(comm.id)}
                className={`w-full text-left p-5 rounded-2xl border transition-all duration-200 ${
                  activeGroup.id === comm.id
                    ? 'bg-[#163B59] text-white border-[#B69A62] shadow-[0_12px_28px_rgba(22,59,89,0.16)]'
                    : 'bg-white/95 text-[#163B59] border-[#DFD2BA] hover:border-[#163B59]'
                }`}
              >
                <div className={`font-engraved text-[10px] uppercase tracking-[0.18em] ${activeGroup.id === comm.id ? 'text-[#D8C19B]' : 'text-[#7A6238]'}`}>
                  {comm.topic} · {comm.memberCount} readers
                </div>
                <h2 className="font-serif font-semibold text-2xl mt-1">{comm.name}</h2>
              </button>
            ))}
          </div>

          <div className="lg:col-span-8 space-y-6">
            <div className="lk-folio-panel rounded-2xl p-7 sm:p-8 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="font-engraved text-[11px] uppercase tracking-[0.18em] text-[#7A6238] font-semibold">{activeGroup.topic}</p>
                  <h2 className="font-serif font-semibold text-3xl text-[#163B59]">{activeGroup.name}</h2>
                </div>
                <button
                  type="button"
                  onClick={() => toggleJoinCommunity(activeGroup.id)}
                  className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-semibold uppercase tracking-[0.14em] transition-colors ${
                    isMember
                      ? 'bg-[#D8C19B] text-[#163B59] border border-[#B69A62]'
                      : 'bg-[#163B59] text-white hover:bg-[#1E4D73]'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>{isMember ? 'Following Circle' : 'Follow Circle'}</span>
                </button>
              </div>
              <p className="text-sm text-[#2E4D66] leading-relaxed">{activeGroup.description}</p>
              <div className="lk-limestone-panel p-4 rounded-xl text-xs text-[#163B59]">
                <strong>Weekly Focus:</strong> {activeGroup.announcement}
              </div>
            </div>

            <div className="lk-folio-panel rounded-2xl p-6 sm:p-7 space-y-5">
              <h3 className="font-serif font-semibold text-2xl text-[#163B59]">Open Discussion</h3>
              <form onSubmit={handlePostSubmit} className="space-y-3">
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="text"
                    required
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Your Name"
                    className="sm:w-44 px-4 py-2.5 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-xl focus:outline-none focus:border-[#163B59]"
                  />
                  <input
                    type="text"
                    required
                    value={newPostText}
                    onChange={(e) => setNewPostText(e.target.value)}
                    placeholder={`Share a note in ${activeGroup.name}...`}
                    className="flex-1 px-4 py-2.5 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-xl focus:outline-none focus:border-[#163B59]"
                  />
                  <button
                    type="submit"
                    disabled={postingCommunity}
                    className="px-6 py-2.5 rounded-full bg-[#163B59] text-white text-xs font-semibold uppercase tracking-[0.14em] inline-flex items-center justify-center gap-1.5 hover:bg-[#1E4D73] transition-colors disabled:opacity-60"
                  >
                    {postingCommunity ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    <span>{postingCommunity ? 'Posting...' : 'Post'}</span>
                  </button>
                </div>
              </form>
              {postError && <p className="text-xs text-red-700">{postError}</p>}

              {communityPosts.length === 0 ? (
                <p className="text-xs text-[#5E778B]">Start the first fellowship note in this circle.</p>
              ) : (
                <div className="space-y-3">
                  {communityPosts.map((p) => (
                    <div key={p.id} className="p-4 rounded-xl bg-[#FBF9F4] border border-[#DFD2BA] space-y-1">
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
      <div className="w-full bg-[#FBF9F4] text-[#163B59] lk-aura-surface min-h-screen py-16 px-6 sm:px-10 lg:px-14 xl:px-20">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-5 space-y-5">
            <p className="font-engraved text-[11px] uppercase tracking-[0.22em] text-[#7A6238] font-semibold">Contact Us</p>
            <h1 className="font-serif font-semibold text-4xl sm:text-5xl text-[#163B59]">Get in Touch</h1>
            <p className="text-sm text-[#2E4D66] leading-relaxed">
              Questions about an essay, reflection notes, or writing contributions are warmly welcomed.
            </p>
            <div className="lk-vintage-card rounded-2xl p-6 space-y-3 text-sm">
              <div>
                <p className="font-engraved text-[10px] uppercase tracking-[0.18em] text-[#7A6238] font-semibold">General Enquiries</p>
                <p className="font-semibold text-[#163B59]">{settings.contactEmail}</p>
              </div>
              <div>
                <p className="font-engraved text-[10px] uppercase tracking-[0.18em] text-[#7A6238] font-semibold">Writing &amp; Contributions</p>
                <p className="font-semibold text-[#163B59]">{settings.submissionsEmail}</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 lk-vintage-card rounded-2xl p-7 sm:p-9">
            {contactStatus === 'sent' ? (
              <div className="py-12 text-center space-y-3">
                <CheckCircle2 className="w-10 h-10 text-[#163B59] mx-auto" />
                <h2 className="font-serif text-3xl font-semibold">Message Received</h2>
                <p className="text-sm text-[#45637A] max-w-sm mx-auto">
                  Thank you for writing to <BrandWordmark className="text-lg text-[#163B59]" />.
                </p>
                <button
                  type="button"
                  onClick={() => setContactStatus('idle')}
                  className="mt-2 px-6 py-2.5 rounded-full bg-[#163B59] text-white text-xs font-semibold uppercase tracking-[0.16em]"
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
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-xl"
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
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-xl"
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
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-xl"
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
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-xl"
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
                  className="inline-flex items-center justify-center gap-2 px-7 py-3 rounded-full bg-[#163B59] text-white text-xs font-semibold uppercase tracking-[0.16em] hover:bg-[#1E4D73] disabled:opacity-60"
                >
                  {contactStatus === 'sending' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{contactStatus === 'sending' ? 'Sending...' : 'Send Message'}</span>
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
      <div className="w-full bg-[#FBF9F4] text-[#163B59] lk-aura-surface py-16 px-6 sm:px-10 lg:px-14 xl:px-20">
        <div className="max-w-4xl mx-auto space-y-6">
          <p className="font-engraved text-[11px] uppercase tracking-[0.22em] text-[#7A6238] font-semibold">Legal &amp; Stewardship</p>
          <h1 className="font-serif font-semibold text-4xl">Privacy Policy</h1>
          <ol className="space-y-4 text-sm text-[#2E4D66] leading-relaxed list-decimal list-inside lk-vintage-card rounded-2xl p-8">
            <li><strong>Reader Privacy:</strong> Reading history and article bookmarks are stored locally in your browser without requiring personal accounts.</li>
            <li><strong>Contact &amp; Questions:</strong> Messages and questions submitted via forms are reviewed solely by editorial administrators.</li>
            <li><strong>Newsletter Subscriptions:</strong> Email addresses are used solely to deliver new LighthouseKeyes articles and reflections.</li>
            <li><strong>Inquiries:</strong> Contact {settings.contactEmail} for any privacy or removal request.</li>
          </ol>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full bg-[#FBF9F4] text-[#163B59] lk-aura-surface py-16 px-6 sm:px-10 lg:px-14 xl:px-20">
      <div className="max-w-4xl mx-auto space-y-6">
        <p className="font-engraved text-[11px] uppercase tracking-[0.22em] text-[#7A6238] font-semibold">Accessibility Commitment</p>
        <h1 className="font-serif font-semibold text-4xl">
          Accessibility at{' '}
          <BrandWordmark className="text-4xl text-[#163B59]" />
        </h1>
        <ul className="space-y-2.5 text-sm text-[#2E4D66] list-disc list-inside lk-vintage-card rounded-2xl p-8">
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
