import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Headphones,
  Loader2,
  Play,
  Search,
  X,
} from 'lucide-react';
import {
  AppRoute,
  ArticleRecord,
  CategoryName,
  PHOTOS,
  SUGGESTED_QUESTIONS,
  VideoRecord,
} from '../data/lighthouseData';
import { usePlatform } from '../context/PlatformContext';
import { BrandWordmark } from '../components/BrandWordmark';
import { VideoPlayerModal } from '../components/VideoPlayerModal';
import { VideoThumbnail } from '../components/VideoThumbnail';
import { RichArticleContent } from '../components/RichArticleEditor';
import { ArticleAudioPlayer } from '../components/ArticleAudioPlayer';
import { ArticleAudioLibrary } from '../components/ArticleAudioLibrary';
import { EngagementStatsStrip, ItemCommentsSection } from '../components/EngagementBar';

interface ArticlesLibraryPageProps {
  mode: 'articles' | 'category' | 'article';
  categorySlug?: string;
  articleSlug?: string;
  onNavigate: (route: AppRoute, param?: string) => void;
}

const PAGE_SIZE = 6;

export function ArticlesLibraryPage({
  mode,
  categorySlug,
  articleSlug,
  onNavigate,
}: ArticlesLibraryPageProps) {
  const {
    articles,
    categories,
    videos,
    questions,
    savedArticleIds,
    recordArticleView,
    recordEngagementView,
    toggleSaveArticle,
    submitQuestion,
  } = usePlatform();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCat, setSelectedCat] = useState<'All' | CategoryName | 'Audio' | 'Videos' | 'Saved'>('All');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'popular'>('newest');
  const [dateFilter, setDateFilter] = useState<string>('all');
  const [exactDate, setExactDate] = useState<string>('');
  const [page, setPage] = useState(1);
  const [activeVideo, setActiveVideo] = useState<VideoRecord | null>(null);
  const [openQuestionComments, setOpenQuestionComments] = useState<Record<string, boolean>>({});

  // Question composer state
  const [qName, setQName] = useState('');
  const [qEmail, setQEmail] = useState('');
  const [qCategory, setQCategory] = useState('Faith & Suffering');
  const [qText, setQText] = useState('');
  const [qSubmitting, setQSubmitting] = useState(false);
  const [qSubmitted, setQSubmitted] = useState(false);
  const [qError, setQError] = useState('');

  const activeCategoryObj = useMemo(() => {
    if (mode === 'category' && categorySlug) {
      return categories.find((c) => c.slug === categorySlug) || null;
    }
    return null;
  }, [mode, categorySlug, categories]);

  useEffect(() => {
    if (mode === 'category' && activeCategoryObj) {
      setSelectedCat(activeCategoryObj.name);
      setPage(1);
    } else if (mode === 'articles') {
      setSelectedCat('All');
      setPage(1);
    }
  }, [mode, activeCategoryObj]);

  const currentArticle: ArticleRecord | null = useMemo(() => {
    if (mode === 'article' && articleSlug) {
      return articles.find((a) => a.slug === articleSlug) || null;
    }
    return null;
  }, [mode, articleSlug, articles]);

  useEffect(() => {
    if (currentArticle) {
      recordArticleView(currentArticle.id);
    }
  }, [currentArticle, recordArticleView]);

  const availableMonths = useMemo(() => {
    const months = new Set<string>();
    for (const a of articles) {
      if (a.status === 'published' && /^\d{4}-\d{2}/.test(a.publishedDate)) {
        months.add(a.publishedDate.slice(0, 7));
      }
    }
    for (const v of videos) {
      if (v.published && /^\d{4}-\d{2}/.test(v.publishedDate)) {
        months.add(v.publishedDate.slice(0, 7));
      }
    }
    return Array.from(months)
      .sort((a, b) => b.localeCompare(a))
      .map((ym) => {
        const [y, m] = ym.split('-').map(Number);
        const label = new Date(y, (m || 1) - 1, 1).toLocaleDateString('en-US', {
          month: 'long',
          year: 'numeric',
        });
        return { value: `month:${ym}`, label };
      });
  }, [articles, videos]);

  const matchesDateFilter = useMemo(() => {
    const now = new Date();
    const currentYear = String(now.getFullYear());
    return (dateStr: string): boolean => {
      if (dateFilter === 'all') return true;
      if (dateFilter === 'exact') {
        return !exactDate || dateStr.slice(0, 10) === exactDate;
      }
      if (dateFilter === 'year') {
        return dateStr.startsWith(currentYear);
      }
      if (dateFilter.startsWith('month:')) {
        const ym = dateFilter.slice(6);
        return dateStr.startsWith(ym);
      }
      const parsed = Date.parse(dateStr);
      if (Number.isNaN(parsed)) return true;
      const diffDays = (now.getTime() - parsed) / (1000 * 60 * 60 * 24);
      if (dateFilter === '7d') return diffDays <= 7;
      if (dateFilter === '30d') return diffDays <= 30;
      if (dateFilter === '90d') return diffDays <= 90;
      return true;
    };
  }, [dateFilter, exactDate]);

  const filteredArticles = useMemo(() => {
    const published = articles.filter((a) => a.status === 'published');
    const q = searchQuery.trim().toLowerCase();
    const list = published.filter((a) => {
      const catMatch =
        selectedCat === 'All' || selectedCat === 'Audio'
          ? true
          : selectedCat === 'Saved'
            ? savedArticleIds.includes(a.id)
            : a.category === selectedCat;
      const searchMatch =
        !q ||
        a.title.toLowerCase().includes(q) ||
        a.excerpt.toLowerCase().includes(q) ||
        a.author.toLowerCase().includes(q);
      const dateMatch = matchesDateFilter(a.publishedDate);
      return catMatch && searchMatch && dateMatch;
    });
    const sorted = [...list];
    if (sortBy === 'newest') {
      sorted.sort((a, b) => {
        const dateCmp = b.publishedDate.localeCompare(a.publishedDate);
        if (dateCmp !== 0) return dateCmp;
        return (b.updatedAt || '').localeCompare(a.updatedAt || '');
      });
    } else if (sortBy === 'oldest') {
      sorted.sort((a, b) => {
        const dateCmp = a.publishedDate.localeCompare(b.publishedDate);
        if (dateCmp !== 0) return dateCmp;
        return (a.updatedAt || '').localeCompare(b.updatedAt || '');
      });
    } else if (sortBy === 'popular') {
      sorted.sort((a, b) => b.views - a.views || b.publishedDate.localeCompare(a.publishedDate));
    }
    return sorted;
  }, [articles, selectedCat, savedArticleIds, searchQuery, matchesDateFilter, sortBy]);

  const filteredVideos = useMemo(() => {
    const published = videos.filter((v) => v.published);
    const q = searchQuery.trim().toLowerCase();
    const list = published.filter(
      (v) =>
        (!q ||
          v.title.toLowerCase().includes(q) ||
          v.description.toLowerCase().includes(q) ||
          v.category.toLowerCase().includes(q)) &&
        matchesDateFilter(v.publishedDate)
    );
    const sorted = [...list];
    if (sortBy === 'oldest') {
      sorted.sort((a, b) => a.publishedDate.localeCompare(b.publishedDate));
    } else {
      sorted.sort((a, b) => b.publishedDate.localeCompare(a.publishedDate));
    }
    return sorted;
  }, [videos, searchQuery, matchesDateFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredArticles.length / PAGE_SIZE));
  const paginatedArticles = filteredArticles.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  // --- INDIVIDUAL ARTICLE PAGE (Prioritizes Scholarly Readability) ---
  if (mode === 'article') {
    if (!currentArticle) {
      return (
        <div className="bg-[#FBF9F4] text-[#163B59] max-w-3xl mx-auto px-6 py-28 text-center space-y-5">
          <h1 className="font-serif font-medium text-4xl">Article Not Found</h1>
          <p className="text-sm text-[#45637A]">
            This reflection may have moved or is currently in draft status.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('articles')}
            className="px-6 py-2.5 rounded-md bg-[#163B59] text-white text-xs font-semibold uppercase tracking-[0.16em]"
          >
            Return to All Articles
          </button>
        </div>
      );
    }

    const isSaved = savedArticleIds.includes(currentArticle.id);
    const related = articles
      .filter((a) => a.status === 'published' && a.id !== currentArticle.id && a.category === currentArticle.category)
      .slice(0, 3);

    return (
      <article className="w-full bg-[#FBF9F4] text-[#163B59] lk-aura-surface pb-24">
        {/* Limestone Editorial Article Masthead */}
        <div className="w-full bg-[#E9E0CE]/80 lk-vintage-grain border-b border-[#B69A62]/55 py-14 px-6 sm:px-10 lg:px-14 xl:px-20 mb-14">
          <div className="max-w-5xl mx-auto space-y-5">
            <button
              type="button"
              onClick={() => onNavigate('articles')}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-white/95 border border-[#D8C19B] text-xs font-semibold text-[#163B59] hover:border-[#163B59] shadow-sm transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>All Articles</span>
            </button>

            <div className="text-xs font-engraved uppercase tracking-[0.16em] text-[#7A6238] font-medium flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() =>
                  onNavigate(
                    'category',
                    categories.find((c) => c.name === currentArticle.category)?.slug || 'inspirational'
                  )
                }
                className="cursor-pointer font-semibold text-[#163B59] hover:underline underline-offset-4"
              >
                {currentArticle.category}
              </button>
              {currentArticle.author.trim() && (
                <>
                  <span className="text-[#B69A62]" aria-hidden="true">◆</span>
                  <span>By {currentArticle.author}</span>
                </>
              )}
              <span className="text-[#B69A62]" aria-hidden="true">·</span>
              <span className="tabular-nums">{currentArticle.publishedDate}</span>
              <span className="text-[#B69A62]" aria-hidden="true">·</span>
              <span>{currentArticle.readTime}</span>
            </div>

            <h1 className="font-article font-medium text-[clamp(2.25rem,4.4vw,3.75rem)] leading-[1.1] text-[#163B59] text-balance">
              {currentArticle.title}
            </h1>

            <p className="lk-article-summary max-w-3xl mt-3">
              {currentArticle.excerpt}
            </p>

            {/* Scripture Reference Strip, Engagement & Bookmark */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-5 border-t border-[#B69A62]/45">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#2E4D66] font-medium">
                <BookOpen className="w-4 h-4 text-[#7A6238]" />
                <span>Scripture References: {currentArticle.scriptureRefs.join(' · ')}</span>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <EngagementStatsStrip
                  targetType="article"
                  itemId={currentArticle.id}
                  baseViews={currentArticle.views}
                  onCommentClick={() =>
                    document.getElementById('article-comments-section')?.scrollIntoView({ behavior: 'smooth' })
                  }
                />
                <button
                  type="button"
                  onClick={() => toggleSaveArticle(currentArticle.id)}
                  aria-pressed={isSaved}
                  className={`cursor-pointer inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full text-xs font-semibold border shadow-xs active:scale-[0.98] transition-all ${
                    isSaved
                      ? 'bg-[#163B59] text-white border-[#163B59] hover:bg-[#1E4D73]'
                      : 'bg-[#FBF9F4] border-[#D8C19B] text-[#163B59] hover:border-[#163B59] hover:bg-[#E9E0CE]/70'
                  }`}
                >
                  {isSaved ? <Check className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
                  <span>{isSaved ? 'Saved to Library' : 'Save Essay'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Photographic Featured Plate with Scholarly Caption */}
        <div className="max-w-5xl mx-auto px-6 sm:px-10 mb-14 space-y-3">
          <div className="relative aspect-[16/9] rounded-3xl overflow-hidden border border-[#B69A62]/70 shadow-[0_26px_64px_rgba(22,59,89,0.14)] bg-[#E9E0CE]">
            <img
              src={currentArticle.imageUrl}
              alt={currentArticle.title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="pointer-events-none absolute inset-3.5 rounded-2xl border border-white/40" aria-hidden="true" />
          </div>
          <p className="text-xs font-serif italic text-[#4E677B] px-1">
            Plate I — {currentArticle.category} Study: {currentArticle.title} ({currentArticle.scriptureRefs.join(', ')})
          </p>
        </div>

        {/* Clean Standardized Long-Form Reading Column */}
        <div className="max-w-3xl mx-auto px-6 space-y-10">
          <ArticleAudioPlayer
            articleId={currentArticle.id}
            title={currentArticle.title}
            author={currentArticle.author}
            excerpt={currentArticle.excerpt}
            content={currentArticle.content}
          />
          <RichArticleContent content={currentArticle.content} />
        </div>

        {/* Scripture Study Summary Callout */}
        {currentArticle.scriptureRefs.length > 0 && (
          <div className="max-w-2xl mx-auto px-6 mt-14">
            <div className="lk-limestone-panel rounded-2xl py-7 px-6 space-y-2.5 text-center">
              <div className="flex items-center justify-center gap-3 text-[#B69A62]" aria-hidden="true">
                <span className="w-10 h-px bg-[#B69A62]/70" />
                <span className="text-[10px]">❖</span>
                <span className="w-10 h-px bg-[#B69A62]/70" />
              </div>
              <p className="font-engraved text-[10px] uppercase tracking-[0.22em] text-[#7A6238] font-semibold">
                Scripture Anchors for Further Study
              </p>
              <p className="font-serif italic text-2xl text-[#163B59]">
                {currentArticle.scriptureRefs.join('  ·  ')}
              </p>
            </div>
          </div>
        )}

        {/* Guest Reader Dialogue & Comments */}
        <section
          id="article-comments-section"
          className="max-w-2xl mx-auto px-6 mt-14 pt-12 border-t border-[#D8C19B]"
        >
          <ItemCommentsSection
            targetType="article"
            itemId={currentArticle.id}
            itemTitle={currentArticle.title}
            baseViews={currentArticle.views}
            heading="Reader Dialogue & Comments"
            placeholder="Share a thoughtful reflection on this passage..."
          />
        </section>

        {/* Related Reading */}
        {related.length > 0 && (
          <section className="w-full px-6 sm:px-10 lg:px-14 xl:px-20 mt-16 pt-14 border-t border-[#DFD2BA]">
            <h2 className="font-serif font-semibold text-3xl sm:text-4xl text-[#163B59] mb-8 text-center">
              Continue <span className="italic text-[#4B84A6]">Reading</span>
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
              {related.map((rel) => (
                <button
                  key={rel.id}
                  type="button"
                  onClick={() => onNavigate('article', rel.slug)}
                  className="text-left group space-y-3 lk-vintage-card rounded-2xl overflow-hidden p-4"
                >
                  <div className="aspect-[16/10] rounded-xl overflow-hidden bg-[#E9E0CE]">
                    <img
                      src={rel.imageUrl}
                      alt={rel.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  </div>
                  <p className="text-xs text-[#7A6238] font-medium">
                    {rel.category} · {rel.readTime}
                  </p>
                  <h3 className="font-serif text-2xl font-semibold text-[#163B59] leading-snug">{rel.title}</h3>
                </button>
              ))}
            </div>
          </section>
        )}
      </article>
    );
  }

  // --- BLOG LISTING & CATEGORY PAGES ---
  const isQuestionsCategory = selectedCat === 'Questions';
  const isAudioTab = selectedCat === 'Audio';
  const isVideosTab = selectedCat === 'Videos';
  const answeredQuestions = questions.filter((q) => q.status === 'answered');

  const handleQuestionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qName.trim() || !qText.trim()) {
      setQError('Please provide your name and your question.');
      return;
    }
    setQError('');
    setQSubmitting(true);
    try {
      await submitQuestion({ name: qName, email: qEmail, category: qCategory, question: qText });
      setQSubmitted(true);
      setQName('');
      setQEmail('');
      setQText('');
    } catch {
      setQError('Unable to submit your question right now.');
    } finally {
      setQSubmitting(false);
    }
  };

  return (
    <div className="w-full bg-[#FBF9F4] text-[#163B59] lk-aura-surface min-h-screen pb-24">
      {/* Full-Bleed Split Deep Ocean Blue & Photorealistic Banner */}
      <section className="w-full bg-[#163B59] text-white border-b border-[#B69A62]/60">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 items-stretch min-h-[320px]">
          <div className="lg:col-span-7 flex flex-col justify-center px-6 sm:px-10 lg:px-14 xl:px-20 py-14 space-y-3.5">
            <p className="font-engraved text-[11px] uppercase tracking-[0.22em] text-[#D8C19B] font-semibold flex items-center gap-2.5">
              <span className="inline-block w-6 h-px bg-[#B69A62]" aria-hidden="true" />
              {isAudioTab ? (
                <span>Audio Library</span>
              ) : isVideosTab ? (
                <span>Video Library</span>
              ) : activeCategoryObj ? (
                <span>Editorial Category</span>
              ) : (
                <span>
                  <BrandWordmark className="text-xl text-white normal-case tracking-normal mr-1.5" />
                  Archive
                </span>
              )}
            </p>
            <h1 className="font-serif font-semibold text-4xl sm:text-5xl text-white leading-tight">
              {isAudioTab
                ? 'Audio Essays & Reflections'
                : isVideosTab
                  ? 'Videos & Visual Reflections'
                  : activeCategoryObj
                    ? activeCategoryObj.name === 'Questions'
                      ? 'Questions Worth Exploring'
                      : activeCategoryObj.name
                    : 'Articles & Reflections'}
            </h1>
            <p className="text-sm sm:text-base text-[#DCE7F0] max-w-2xl leading-relaxed font-normal">
              {isAudioTab
                ? 'Listen to every published article read aloud in full—play straight through, adjust speed, or open the text anytime.'
                : isVideosTab
                  ? 'Christian teachings, biblical studies, and inspirational visual reflections.'
                  : activeCategoryObj
                    ? activeCategoryObj.description
                    : 'Discover biblical reflections, Christian essays, spiritual healing notes, and poetic psalms.'}
            </p>
          </div>
          <div className="lg:col-span-5 relative min-h-[220px] bg-[#0F2B42]">
            <img
              src={isVideosTab ? PHOTOS.heroLighthouse : activeCategoryObj?.imageUrl || categories[0]?.imageUrl}
              alt={isVideosTab ? 'Lighthouse overlooking sea and sky' : activeCategoryObj ? activeCategoryObj.name : 'Coastal desert lighthouse archive'}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="pointer-events-none absolute inset-3.5 rounded-2xl border border-[#D8C19B]/40" aria-hidden="true" />
          </div>
        </div>
      </section>

      <div className="w-full px-6 sm:px-10 lg:px-14 xl:px-20 pt-12 space-y-10">
        {/* Clean Interactive Filter Bar */}
        <div className="lk-folio-panel rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Article categories">
            <button
              type="button"
              onClick={() => {
                setSelectedCat('All');
                setPage(1);
                onNavigate('articles');
              }}
              className={`cursor-pointer px-4 py-2 text-xs font-semibold rounded-full transition-colors whitespace-nowrap ${
                selectedCat === 'All'
                  ? 'bg-[#163B59] text-white shadow-xs'
                  : 'bg-white border border-[#D8C19B] text-[#163B59] hover:bg-[#E9E0CE]'
              }`}
            >
              All
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setSelectedCat(cat.name);
                  setPage(1);
                  onNavigate('category', cat.slug);
                }}
                className={`cursor-pointer px-4 py-2 text-xs font-semibold rounded-full transition-colors whitespace-nowrap ${
                  selectedCat === cat.name
                    ? 'bg-[#163B59] text-white shadow-xs'
                    : 'bg-white border border-[#D8C19B] text-[#163B59] hover:bg-[#E9E0CE]'
                }`}
              >
                {cat.name}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setSelectedCat('Audio');
                setPage(1);
              }}
              className={`cursor-pointer inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-full transition-colors whitespace-nowrap ${
                isAudioTab
                  ? 'bg-[#163B59] text-white shadow-xs'
                  : 'bg-white border border-[#D8C19B] text-[#163B59] hover:bg-[#E9E0CE]'
              }`}
            >
              <Headphones className="w-3.5 h-3.5" />
              <span>Audio</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedCat('Videos');
                setPage(1);
              }}
              className={`cursor-pointer inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-full transition-colors whitespace-nowrap ${
                isVideosTab
                  ? 'bg-[#163B59] text-white shadow-xs'
                  : 'bg-white border border-[#D8C19B] text-[#163B59] hover:bg-[#E9E0CE]'
              }`}
            >
              <Play className="w-3 h-3 fill-current" />
              <span>Videos</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedCat('Saved');
                setPage(1);
              }}
              className={`cursor-pointer inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-full transition-colors whitespace-nowrap ${
                selectedCat === 'Saved'
                  ? 'bg-[#163B59] text-white shadow-xs'
                  : 'bg-white border border-[#D8C19B] text-[#163B59] hover:bg-[#E9E0CE]'
              }`}
            >
              <Bookmark className="w-3 h-3" />
              <span>Saved ({savedArticleIds.length})</span>
            </button>
          </div>

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-3 border-t border-[#EDE4D3]">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative sm:w-64">
                <Search className="w-3.5 h-3.5 text-[#5E778B] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search title or author..."
                  aria-label="Search articles"
                  className="w-full pl-10 pr-4 py-2 text-xs bg-white border border-[#D8C19B] rounded-full focus:outline-none focus:border-[#163B59]"
                />
              </div>

              <div className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-[#D8C19B] rounded-full">
                <Calendar className="w-3.5 h-3.5 text-[#7A6238] shrink-0" />
                <select
                  value={dateFilter}
                  onChange={(e) => {
                    setDateFilter(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Filter blogs by date"
                  className="text-xs bg-transparent text-[#163B59] focus:outline-none font-medium cursor-pointer"
                >
                  <option value="all">Date: All Dates</option>
                  <option value="7d">Last 7 Days</option>
                  <option value="30d">Last 30 Days</option>
                  <option value="90d">Last 3 Months</option>
                  <option value="year">This Year ({new Date().getFullYear()})</option>
                  {availableMonths.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                  <option value="exact">Exact Date...</option>
                </select>
              </div>

              {dateFilter === 'exact' && (
                <input
                  type="date"
                  value={exactDate}
                  onChange={(e) => {
                    setExactDate(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Pick exact date"
                  className="px-3.5 py-1.5 text-xs bg-white border border-[#D8C19B] rounded-full text-[#163B59] focus:outline-none focus:border-[#163B59]"
                />
              )}

              {(dateFilter !== 'all' || searchQuery.trim()) && (
                <button
                  type="button"
                  onClick={() => {
                    setDateFilter('all');
                    setExactDate('');
                    setSearchQuery('');
                    setPage(1);
                  }}
                  className="cursor-pointer inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold rounded-full bg-[#E9E0CE]/80 text-[#163B59] hover:bg-[#E9E0CE] transition-colors"
                >
                  <X className="w-3 h-3" />
                  <span>Reset Filters</span>
                </button>
              )}
            </div>

            <div className="flex items-center justify-between md:justify-end gap-3">
              {!isQuestionsCategory && !isVideosTab && (
                <span className="text-[11px] text-[#5E778B] font-medium tabular-nums">
                  {filteredArticles.length} {filteredArticles.length === 1 ? 'essay' : 'essays'}
                </span>
              )}
              <select
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value as 'newest' | 'oldest' | 'popular');
                  setPage(1);
                }}
                aria-label="Sort articles"
                className="cursor-pointer px-4 py-2 text-xs bg-white border border-[#D8C19B] rounded-full text-[#163B59] focus:outline-none font-medium"
              >
                <option value="newest">Sort: Recent Date First</option>
                <option value="oldest">Sort: Oldest Date First</option>
                <option value="popular">Sort: Most Viewed</option>
              </select>
            </div>
          </div>
        </div>

        {/* Questions Worth Exploring View */}
        {isQuestionsCategory && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-7 space-y-6">
              <div className="lk-vintage-card rounded-2xl p-6 space-y-4">
                <h2 className="font-serif font-semibold text-2xl text-[#163B59]">Suggested Topics</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-[#2E4D66]">
                  {SUGGESTED_QUESTIONS.map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setQText(item)}
                      className="text-left p-3.5 rounded-xl bg-[#FBF9F4] border border-[#DFD2BA] hover:border-[#163B59] transition-colors font-medium"
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-4">
                <h2 className="font-serif font-semibold text-3xl text-[#163B59]">Answered Questions</h2>
                {answeredQuestions.map((q) => {
                  const isOpen = Boolean(openQuestionComments[q.id]);
                  return (
                    <div key={q.id} className="lk-vintage-card rounded-2xl p-6 space-y-3">
                      <p className="font-engraved text-[11px] uppercase tracking-[0.14em] text-[#7A6238] font-medium">
                        {q.category} · Submitted by {q.name}
                      </p>
                      <h3 className="font-serif text-2xl font-semibold text-[#163B59]">{q.question}</h3>
                      <p className="text-sm text-[#2E4D66] leading-relaxed">{q.answer}</p>
                      <div className="pt-3 border-t border-[#EDE4D3] flex flex-wrap items-center justify-between gap-2">
                        <EngagementStatsStrip
                          targetType="question"
                          itemId={q.id}
                          compact
                          onCommentClick={() => {
                            void recordEngagementView('question', q.id);
                            setOpenQuestionComments((prev) => ({ ...prev, [q.id]: !prev[q.id] }));
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            void recordEngagementView('question', q.id);
                            setOpenQuestionComments((prev) => ({ ...prev, [q.id]: !prev[q.id] }));
                          }}
                          className="text-xs font-semibold text-[#163B59] hover:text-[#4B84A6] underline underline-offset-4"
                        >
                          {isOpen ? 'Hide Comments' : 'Add / View Comments'}
                        </button>
                      </div>
                      {isOpen && (
                        <div className="pt-3 border-t border-[#EDE4D3]">
                          <ItemCommentsSection
                            targetType="question"
                            itemId={q.id}
                            itemTitle={q.question.slice(0, 120)}
                            compact
                            hideStatsHeader
                            placeholder="Share your reflection on this answer..."
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="bg-[#E9E0CE]/85 lk-vintage-grain border border-[#D8C19B] rounded-2xl p-6 sm:p-7 space-y-4 sticky top-24 shadow-[0_14px_34px_rgba(22,59,89,0.08)]">
                <h2 className="font-serif font-semibold text-2xl text-[#163B59]">Submit Your Question</h2>
                <p className="text-xs text-[#2E4D66] leading-relaxed">
                  Have a biblical or spiritual question? Submit it for editorial reflection and community study.
                </p>

                {qSubmitted ? (
                  <div className="py-6 text-center space-y-2">
                    <CheckCircle2 className="w-8 h-8 text-[#163B59] mx-auto" />
                    <p className="font-serif text-xl text-[#163B59]">Question Received</p>
                    <button
                      type="button"
                      onClick={() => setQSubmitted(false)}
                      className="mt-2 text-xs underline text-[#163B59]"
                    >
                      Ask another question
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleQuestionSubmit} className="space-y-3.5">
                    <input
                      type="text"
                      value={qName}
                      onChange={(e) => setQName(e.target.value)}
                      placeholder="Your Name"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D8C19B] rounded-xl"
                    />
                    <input
                      type="email"
                      value={qEmail}
                      onChange={(e) => setQEmail(e.target.value)}
                      placeholder="Email Address (optional)"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D8C19B] rounded-xl"
                    />
                    <select
                      value={qCategory}
                      onChange={(e) => setQCategory(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D8C19B] rounded-xl"
                    >
                      <option>Faith & Suffering</option>
                      <option>Teachings of Jesus</option>
                      <option>Healing & Forgiveness</option>
                      <option>Biblical History</option>
                      <option>Prayer & Spiritual Growth</option>
                    </select>
                    <textarea
                      rows={4}
                      value={qText}
                      onChange={(e) => setQText(e.target.value)}
                      placeholder="Write your question..."
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D8C19B] rounded-xl"
                    />
                    {qError && (
                      <p className="text-xs text-red-700" role="alert">
                        {qError}
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={qSubmitting}
                      className="w-full py-3 rounded-full bg-[#163B59] text-white text-xs font-semibold uppercase tracking-[0.16em] hover:bg-[#1E4D73] inline-flex items-center justify-center gap-2 disabled:opacity-60"
                    >
                      {qSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>{qSubmitting ? 'Submitting...' : 'Submit Question'}</span>
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Videos Tab Grid Inside Articles */}
        {isVideosTab && (
          filteredVideos.length === 0 ? (
            <div className="py-16 px-6 text-center space-y-4">
              <p className="font-serif text-3xl text-[#163B59]">No videos found.</p>
              <p className="text-sm text-[#45637A]">Try clearing your search filter or exploring articles.</p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCat('All');
                  onNavigate('articles');
                }}
                className="px-6 py-2.5 rounded-full bg-[#163B59] text-white text-xs font-semibold"
              >
                Show All Articles
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {filteredVideos.map((vid) => (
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
                    <div className="relative aspect-[16/10] bg-[#0B1E2E] overflow-hidden">
                      <VideoThumbnail
                        videoUrl={vid.videoUrl}
                        thumbnailUrl={vid.thumbnailUrl}
                        title={vid.title.trim() || 'Video'}
                        showLivePreview
                        className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-[#163B59]/25 flex items-center justify-center pointer-events-none">
                        <span className="w-12 h-12 rounded-full bg-[#D8C19B] text-[#163B59] flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform">
                          <Play className="w-4 h-4 fill-current ml-0.5" />
                        </span>
                      </div>
                      {vid.duration && (
                        <span className="absolute bottom-3 right-3 px-2.5 py-0.5 rounded-full bg-[#163B59]/90 text-white text-[11px] tabular-nums">
                          {vid.duration}
                        </span>
                      )}
                    </div>
                    <div className="p-6 space-y-2">
                      <p className="text-xs text-[#7A6238] font-medium">
                        {vid.category} · {vid.publishedDate}
                      </p>
                      <h2 className="font-serif font-semibold text-2xl text-[#163B59] leading-snug">
                        {vid.title.trim() || 'Video'}
                      </h2>
                      {vid.description.trim() && (
                        <p className="text-xs sm:text-sm text-[#45637A] line-clamp-2 leading-relaxed">{vid.description}</p>
                      )}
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
          )
        )}

        {/* Audio Tab Playlist Inside Articles */}
        {isAudioTab && (
          <ArticleAudioLibrary
            articles={filteredArticles}
            onOpenArticle={(slug) => onNavigate('article', slug)}
            onResetFilters={() => {
              setSearchQuery('');
              setDateFilter('all');
              setExactDate('');
              setPage(1);
            }}
          />
        )}

        {/* Editorial Article Grid */}
        {!isQuestionsCategory && !isAudioTab && !isVideosTab && paginatedArticles.length === 0 ? (
          <div className="py-16 px-6 text-center space-y-4">
            <p className="font-serif text-3xl text-[#163B59]">
              {selectedCat === 'Saved' ? 'No saved essays yet.' : 'No articles found.'}
            </p>
            <p className="text-sm text-[#45637A]">
              {selectedCat === 'Saved'
                ? 'Click Save on any essay to keep it in your personal reading library.'
                : 'Try clearing the date filter, using another keyword, or exploring a different category.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setDateFilter('all');
                setExactDate('');
                setSelectedCat('All');
                onNavigate('articles');
              }}
              className="cursor-pointer px-6 py-2.5 rounded-full bg-[#163B59] text-white text-xs font-semibold hover:bg-[#1E4D73] shadow-sm active:scale-[0.98] transition-all"
            >
              Show All Articles
            </button>
          </div>
        ) : (
          !isQuestionsCategory && !isAudioTab && !isVideosTab && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                {paginatedArticles.map((article) => {
                  const isSavedCard = savedArticleIds.includes(article.id);
                  return (
                    <div
                      key={article.id}
                      className="flex flex-col justify-between lk-vintage-card rounded-2xl overflow-hidden"
                    >
                      <div>
                        <button
                          type="button"
                          onClick={() => onNavigate('article', article.slug)}
                          className="cursor-pointer relative block w-full aspect-[16/10] overflow-hidden bg-[#E9E0CE] group"
                        >
                          <img
                            src={article.imageUrl}
                            alt={article.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
                          />
                          <div className="pointer-events-none absolute inset-2.5 rounded-xl border border-white/25" aria-hidden="true" />
                        </button>
                        <div className="p-6 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs text-[#7A6238] font-medium">
                              {article.category} · <span className="tabular-nums">{article.publishedDate}</span> · {article.readTime}
                            </p>
                            <button
                              type="button"
                              onClick={() => toggleSaveArticle(article.id)}
                              aria-pressed={isSavedCard}
                              title={isSavedCard ? 'Remove from Saved' : 'Save essay'}
                              className={`cursor-pointer inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-all shrink-0 active:scale-95 ${
                                isSavedCard
                                  ? 'bg-[#163B59] text-white border-[#163B59] hover:bg-[#1E4D73]'
                                  : 'bg-[#FBF9F4] text-[#163B59] border-[#D8C19B] hover:border-[#163B59] hover:bg-[#E9E0CE]/70'
                              }`}
                            >
                              {isSavedCard ? <Check className="w-3 h-3" /> : <Bookmark className="w-3 h-3" />}
                              <span>{isSavedCard ? 'Saved' : 'Save'}</span>
                            </button>
                          </div>
                          <h2 className="font-serif text-2xl font-semibold text-[#163B59] leading-snug">
                            <button
                              type="button"
                              onClick={() => onNavigate('article', article.slug)}
                              className="cursor-pointer text-left hover:text-[#4B84A6] transition-colors"
                            >
                              {article.title}
                            </button>
                          </h2>
                          <p className="lk-article-summary line-clamp-3">
                            {article.excerpt}
                          </p>
                        </div>
                      </div>
                      <div className="px-6 pb-6 pt-3.5 border-t border-[#EDE4D3] space-y-3">
                        <EngagementStatsStrip
                          targetType="article"
                          itemId={article.id}
                          baseViews={article.views}
                          compact
                          onCommentClick={() => onNavigate('article', article.slug)}
                        />
                        <div className="flex items-center justify-between pt-1">
                          {article.author.trim() ? (
                            <span className="text-xs text-[#5E778B] font-medium">{article.author}</span>
                          ) : (
                            <span />
                          )}
                          <button
                            type="button"
                            onClick={() => onNavigate('article', article.slug)}
                            className="cursor-pointer text-xs font-semibold text-[#163B59] hover:text-[#4B84A6] underline underline-offset-4"
                          >
                            Read More &rsaquo;
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {totalPages > 1 && (
                <div className="flex items-center justify-center gap-4 pt-8">
                  <button
                    type="button"
                    disabled={page === 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-5 py-2.5 rounded-full border border-[#D8C19B] bg-white text-xs font-semibold text-[#163B59] disabled:opacity-40 hover:border-[#163B59]"
                  >
                    Previous
                  </button>
                  <span className="text-xs text-[#45637A] tabular-nums">
                    Page {page} of {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page === totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="px-5 py-2.5 rounded-full border border-[#D8C19B] bg-white text-xs font-semibold text-[#163B59] disabled:opacity-40 hover:border-[#163B59]"
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )
        )}
      </div>

      {/* Inline Video Modal when watching from Articles -> Videos Tab */}
      {activeVideo && (
        <VideoPlayerModal video={activeVideo} onClose={() => setActiveVideo(null)} />
      )}
    </div>
  );
}
