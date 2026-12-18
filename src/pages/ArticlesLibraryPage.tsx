import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  Check,
  CheckCircle2,
  Search,
} from 'lucide-react';
import {
  AppRoute,
  ArticleRecord,
  CategoryName,
  SUGGESTED_QUESTIONS,
} from '../data/lighthouseData';
import { usePlatform } from '../context/PlatformContext';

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
    questions,
    comments,
    savedArticleIds,
    recordArticleView,
    toggleSaveArticle,
    submitComment,
    submitQuestion,
  } = usePlatform();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCat, setSelectedCat] = useState<'All' | CategoryName>('All');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'popular'>('newest');
  const [page, setPage] = useState(1);

  // Guest Dialogue & Question composer state
  const [commentAuthor, setCommentAuthor] = useState('');
  const [commentBody, setCommentBody] = useState('');
  const [commentStatus, setCommentStatus] = useState<'idle' | 'submitting' | 'sent' | 'error'>('idle');
  const [qName, setQName] = useState('');
  const [qEmail, setQEmail] = useState('');
  const [qCategory, setQCategory] = useState('Faith & Suffering');
  const [qText, setQText] = useState('');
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
      setCommentStatus('idle');
      setCommentBody('');
    }
  }, [currentArticle, recordArticleView]);

  const filteredArticles = useMemo(() => {
    const published = articles.filter((a) => a.status === 'published');
    const q = searchQuery.trim().toLowerCase();
    const list = published.filter((a) => {
      const catMatch = selectedCat === 'All' || a.category === selectedCat;
      const searchMatch =
        !q ||
        a.title.toLowerCase().includes(q) ||
        a.excerpt.toLowerCase().includes(q) ||
        a.author.toLowerCase().includes(q);
      return catMatch && searchMatch;
    });
    const sorted = [...list];
    if (sortBy === 'newest') sorted.sort((a, b) => b.publishedDate.localeCompare(a.publishedDate));
    if (sortBy === 'oldest') sorted.sort((a, b) => a.publishedDate.localeCompare(b.publishedDate));
    if (sortBy === 'popular') sorted.sort((a, b) => b.views - a.views);
    return sorted;
  }, [articles, selectedCat, searchQuery, sortBy]);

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
    const articleComments = comments.filter(
      (c) => c.articleId === currentArticle.id && c.status === 'approved'
    );

    const handleCommentSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!commentAuthor.trim() || !commentBody.trim()) return;
      setCommentStatus('submitting');
      try {
        await submitComment(currentArticle.id, currentArticle.title, commentAuthor, commentBody);
        setCommentAuthor('');
        setCommentBody('');
        setCommentStatus('sent');
      } catch {
        setCommentStatus('error');
      }
    };

    const blocks = currentArticle.content.split('\n\n');

    return (
      <article className="bg-[#FBF9F4] text-[#163B59] pb-24">
        {/* Limestone Editorial Article Masthead */}
        <div className="bg-[#E9E0CE]/75 border-b border-[#D8C19B] py-14 px-6 sm:px-10 mb-12">
          <div className="max-w-4xl mx-auto space-y-5">
            <button
              type="button"
              onClick={() => onNavigate('articles')}
              className="inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.16em] text-[#45637A] hover:text-[#163B59] font-medium"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>All Articles</span>
            </button>

            <div className="text-xs uppercase tracking-[0.14em] text-[#7A6238] font-medium flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onNavigate(
                    'category',
                    categories.find((c) => c.name === currentArticle.category)?.slug || 'inspirational'
                  )
                }
                className="font-semibold text-[#163B59] hover:underline"
              >
                {currentArticle.category}
              </button>
              <span aria-hidden="true">·</span>
              <span>By {currentArticle.author}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{currentArticle.publishedDate}</span>
              <span aria-hidden="true">·</span>
              <span>{currentArticle.readTime}</span>
            </div>

            <h1 className="font-serif font-medium text-[clamp(2.35rem,4.5vw,3.75rem)] leading-[1.08] text-[#163B59] text-balance">
              {currentArticle.title}
            </h1>

            <p className="text-base sm:text-lg text-[#2E4D66] leading-relaxed max-w-2xl">
              {currentArticle.excerpt}
            </p>

            {/* Scripture Reference Strip & Bookmark */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[#D8C19B]">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#2E4D66] font-medium">
                <BookOpen className="w-4 h-4 text-[#7A6238]" />
                <span>Scripture References: {currentArticle.scriptureRefs.join(' · ')}</span>
              </div>
              <button
                type="button"
                onClick={() => toggleSaveArticle(currentArticle.id)}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-semibold uppercase tracking-[0.14em] border transition-colors ${
                  isSaved
                    ? 'bg-[#163B59] text-white border-[#163B59]'
                    : 'bg-[#FBF9F4] border-[#D8C19B] text-[#163B59] hover:border-[#163B59]'
                }`}
              >
                {isSaved ? <Check className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
                <span>{isSaved ? 'Bookmarked' : 'Bookmark'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Photographic Featured Plate with Scholarly Caption */}
        <div className="max-w-4xl mx-auto px-6 sm:px-10 mb-14 space-y-2.5">
          <div className="aspect-[16/9] rounded-lg overflow-hidden border border-[#D8C19B] bg-[#E9E0CE]">
            <img
              src={currentArticle.imageUrl}
              alt={currentArticle.title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <p className="text-xs font-serif italic text-[#4E677B]">
            {currentArticle.category} Study — {currentArticle.title} ({currentArticle.scriptureRefs.join(', ')})
          </p>
        </div>

        {/* Clean 65-75ch Long-Form Reading Column */}
        <div className="max-w-2xl mx-auto px-6 space-y-6 text-[17.5px] leading-[1.85] text-[#1C384E]">
          {blocks.map((block, idx) => {
            if (block.startsWith('## ')) {
              return (
                <h2
                  key={idx}
                  className="font-serif font-medium text-3xl text-[#163B59] pt-6 pb-1 border-b border-[#EDE4D3]"
                >
                  {block.replace(/^##\s+/, '')}
                </h2>
              );
            }
            return (
              <p
                key={idx}
                className={
                  idx === 1
                    ? 'first-letter:text-5xl first-letter:font-serif first-letter:font-semibold first-letter:float-left first-letter:mr-3 first-letter:leading-none first-letter:text-[#163B59]'
                    : ''
                }
              >
                {block}
              </p>
            );
          })}
        </div>

        {/* Scripture Study Summary Callout */}
        {currentArticle.scriptureRefs.length > 0 && (
          <div className="max-w-2xl mx-auto px-6 mt-12">
            <div className="bg-[#E9E0CE]/60 border-y border-[#D8C19B] py-6 px-6 space-y-2 text-center">
              <p className="text-[10px] uppercase tracking-[0.22em] text-[#7A6238] font-semibold">
                Scripture Anchors for Further Study
              </p>
              <p className="font-serif italic text-xl text-[#163B59]">
                {currentArticle.scriptureRefs.join('  ·  ')}
              </p>
            </div>
          </div>
        )}

        {/* Guest Reader Dialogue */}
        <section className="max-w-2xl mx-auto px-6 mt-14 pt-12 border-t border-[#DFD2BA] space-y-6">
          <h2 className="font-serif font-medium text-3xl text-[#163B59]">Reader Dialogue</h2>

          <form
            onSubmit={handleCommentSubmit}
            className="space-y-4 bg-white border border-[#DFD2BA] rounded-lg p-6"
          >
            <input
              type="text"
              required
              value={commentAuthor}
              onChange={(e) => setCommentAuthor(e.target.value)}
              placeholder="Your Name"
              aria-label="Your Name"
              className="w-full px-3.5 py-2.5 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md focus:outline-none focus:border-[#163B59]"
            />
            <textarea
              id="article-comment"
              rows={3}
              required
              value={commentBody}
              onChange={(e) => setCommentBody(e.target.value)}
              placeholder="Share a thoughtful reflection on this passage..."
              className="w-full px-3.5 py-2.5 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-md focus:outline-none focus:border-[#163B59]"
            />
            <div className="flex flex-wrap items-center justify-between gap-4">
              <span className="text-xs text-[#4E677B]">
                Reflections appear publicly after editorial review.
              </span>
              <button
                type="submit"
                disabled={commentStatus === 'submitting'}
                className="px-6 py-2.5 rounded-md bg-[#163B59] text-white text-xs font-semibold uppercase tracking-[0.16em] hover:bg-[#1E4D73]"
              >
                {commentStatus === 'submitting' ? 'Submitting...' : 'Submit Reflection'}
              </button>
            </div>
            {commentStatus === 'sent' && (
              <p className="text-xs text-[#163B59] font-semibold">
                Thank you — your reflection was sent for moderation.
              </p>
            )}
            {commentStatus === 'error' && (
              <p className="text-xs text-red-700 font-medium">
                Unable to submit right now. Please try again.
              </p>
            )}
          </form>

          {articleComments.length > 0 && (
            <div className="space-y-4">
              {articleComments.map((c) => (
                <div key={c.id} className="bg-white border border-[#DFD2BA] rounded-lg p-5 space-y-1.5">
                  <div className="text-xs text-[#5E778B] flex items-center justify-between">
                    <span className="font-semibold text-[#163B59]">{c.authorName}</span>
                    <span className="tabular-nums">{c.createdAt.slice(0, 10)}</span>
                  </div>
                  <p className="text-sm text-[#2E4D66] leading-relaxed">{c.body}</p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Related Reading */}
        {related.length > 0 && (
          <section className="max-w-6xl mx-auto px-6 sm:px-10 mt-16 pt-14 border-t border-[#DFD2BA]">
            <h2 className="font-serif font-medium text-3xl text-[#163B59] mb-8 text-center">
              Continue Reading
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
              {related.map((rel) => (
                <button
                  key={rel.id}
                  type="button"
                  onClick={() => onNavigate('article', rel.slug)}
                  className="text-left group space-y-3 bg-white border border-[#E5DAC5] rounded-lg overflow-hidden p-4 hover:border-[#163B59]/50 transition-colors"
                >
                  <div className="aspect-[4/3] rounded-md overflow-hidden bg-[#E9E0CE]">
                    <img
                      src={rel.imageUrl}
                      alt={rel.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  </div>
                  <p className="text-[11px] uppercase tracking-[0.14em] text-[#7A6238]">
                    {rel.category} · {rel.readTime}
                  </p>
                  <h3 className="font-serif text-2xl font-medium text-[#163B59] leading-snug">{rel.title}</h3>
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
  const answeredQuestions = questions.filter((q) => q.status === 'answered');

  const handleQuestionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qName.trim() || !qText.trim()) {
      setQError('Please provide your name and your question.');
      return;
    }
    setQError('');
    try {
      await submitQuestion({ name: qName, email: qEmail, category: qCategory, question: qText });
      setQSubmitted(true);
      setQName('');
      setQEmail('');
      setQText('');
    } catch {
      setQError('Unable to submit your question right now.');
    }
  };

  return (
    <div className="bg-[#FBF9F4] text-[#163B59] min-h-screen pb-24">
      {/* Split Deep Ocean Blue & Photorealistic Banner */}
      <section className="bg-[#163B59] text-white border-b border-[#B69A62]/40">
        <div className="max-w-[1440px] mx-auto grid grid-cols-1 lg:grid-cols-12 items-stretch min-h-[290px]">
          <div className="lg:col-span-7 flex flex-col justify-center px-6 sm:px-12 lg:px-16 py-12 space-y-3">
            <p className="text-[11px] uppercase tracking-[0.22em] text-[#D8C19B] font-semibold">
              {activeCategoryObj ? 'Editorial Category' : 'Lighthouse Keyes Archive'}
            </p>
            <h1 className="font-serif font-medium text-4xl sm:text-5xl text-white">
              {activeCategoryObj
                ? activeCategoryObj.name === 'Questions'
                  ? 'Questions Worth Exploring'
                  : activeCategoryObj.name
                : 'Articles & Reflections'}
            </h1>
            <p className="text-sm sm:text-base text-[#DCE7F0] max-w-xl leading-relaxed font-normal">
              {activeCategoryObj
                ? activeCategoryObj.description
                : 'Discover biblical reflections, Christian essays, spiritual healing notes, and poetic psalms.'}
            </p>
          </div>
          <div className="lg:col-span-5 relative min-h-[210px] bg-[#0F2B42]">
            <img
              src={activeCategoryObj?.imageUrl || categories[0]?.imageUrl}
              alt={activeCategoryObj ? activeCategoryObj.name : 'Coastal desert lighthouse archive'}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-6 sm:px-10 pt-12 space-y-10">
        {/* Clean Interactive Filter Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-[#DFD2BA]">
          <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Article categories">
            <button
              type="button"
              onClick={() => {
                setSelectedCat('All');
                setPage(1);
                onNavigate('articles');
              }}
              className={`px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.14em] rounded-md transition-colors whitespace-nowrap ${
                selectedCat === 'All'
                  ? 'bg-[#163B59] text-white'
                  : 'bg-[#E9E0CE]/60 border border-[#D8C19B] text-[#163B59] hover:bg-[#E9E0CE]'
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
                className={`px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.14em] rounded-md transition-colors whitespace-nowrap ${
                  selectedCat === cat.name
                    ? 'bg-[#163B59] text-white'
                    : 'bg-[#E9E0CE]/60 border border-[#D8C19B] text-[#163B59] hover:bg-[#E9E0CE]'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative sm:w-60">
              <Search className="w-3.5 h-3.5 text-[#5E778B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search title or author..."
                aria-label="Search articles"
                className="w-full pl-9 pr-3.5 py-2 text-xs bg-white border border-[#D8C19B] rounded-md focus:outline-none focus:border-[#163B59]"
              />
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'newest' | 'oldest' | 'popular')}
              aria-label="Sort articles"
              className="px-4 py-2 text-xs bg-white border border-[#D8C19B] rounded-md text-[#163B59] focus:outline-none font-medium"
            >
              <option value="newest">Sort: Newest</option>
              <option value="oldest">Sort: Oldest</option>
              <option value="popular">Sort: Most Popular</option>
            </select>
          </div>
        </div>

        {/* Questions Worth Exploring View */}
        {isQuestionsCategory && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-7 space-y-6">
              <div className="bg-[#E9E0CE]/55 border border-[#D8C19B] rounded-lg p-6 space-y-4">
                <h2 className="font-serif font-medium text-2xl text-[#163B59]">Suggested Topics</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-[#2E4D66]">
                  {SUGGESTED_QUESTIONS.map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setQText(item)}
                      className="text-left p-3 rounded-md bg-white border border-[#DFD2BA] hover:border-[#163B59] transition-colors font-medium"
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-4">
                <h2 className="font-serif font-medium text-3xl text-[#163B59]">Answered Questions</h2>
                {answeredQuestions.map((q) => (
                  <div key={q.id} className="bg-white border border-[#DFD2BA] rounded-lg p-6 space-y-2.5">
                    <p className="text-[11px] uppercase tracking-[0.14em] text-[#7A6238] font-medium">
                      {q.category} · Submitted by {q.name}
                    </p>
                    <h3 className="font-serif text-2xl font-medium text-[#163B59]">{q.question}</h3>
                    <p className="text-sm text-[#2E4D66] leading-relaxed">{q.answer}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="bg-[#E9E0CE]/80 border border-[#D8C19B] rounded-lg p-6 sm:p-7 space-y-4 sticky top-24">
                <h2 className="font-serif font-medium text-2xl text-[#163B59]">Submit Your Question</h2>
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
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D8C19B] rounded-md"
                    />
                    <input
                      type="email"
                      value={qEmail}
                      onChange={(e) => setQEmail(e.target.value)}
                      placeholder="Email Address (optional)"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D8C19B] rounded-md"
                    />
                    <select
                      value={qCategory}
                      onChange={(e) => setQCategory(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D8C19B] rounded-md"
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
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D8C19B] rounded-md"
                    />
                    {qError && (
                      <p className="text-xs text-red-700" role="alert">
                        {qError}
                      </p>
                    )}
                    <button
                      type="submit"
                      className="w-full py-3 rounded-md bg-[#163B59] text-white text-xs font-semibold uppercase tracking-[0.16em] hover:bg-[#1E4D73]"
                    >
                      Submit Question
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Editorial Article Grid */}
        {!isQuestionsCategory && paginatedArticles.length === 0 ? (
          <div className="py-16 px-6 text-center space-y-4">
            <p className="font-serif text-3xl text-[#163B59]">No articles found.</p>
            <p className="text-sm text-[#45637A]">Try another keyword or explore a different category.</p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCat('All');
                onNavigate('articles');
              }}
              className="px-6 py-2.5 rounded-md bg-[#163B59] text-white text-xs uppercase tracking-[0.16em] font-semibold"
            >
              Show All Articles
            </button>
          </div>
        ) : (
          !isQuestionsCategory && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                {paginatedArticles.map((article) => (
                  <div
                    key={article.id}
                    className="flex flex-col justify-between bg-white border border-[#E5DAC5] rounded-lg overflow-hidden"
                  >
                    <div>
                      <button
                        type="button"
                        onClick={() => onNavigate('article', article.slug)}
                        className="block w-full aspect-[4/3] overflow-hidden bg-[#E9E0CE] group"
                      >
                        <img
                          src={article.imageUrl}
                          alt={article.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                        />
                      </button>
                      <div className="p-6 space-y-2.5">
                        <p className="text-[11px] uppercase tracking-[0.12em] text-[#7A6238] font-medium">
                          {article.category} · {article.publishedDate} · {article.readTime}
                        </p>
                        <h2 className="font-serif text-2xl font-medium text-[#163B59] leading-snug">
                          {article.title}
                        </h2>
                        <p className="text-xs text-[#45637A] line-clamp-3 leading-relaxed">
                          {article.excerpt}
                        </p>
                      </div>
                    </div>
                    <div className="px-6 pb-6 pt-3 border-t border-[#EDE4D3] flex items-center justify-between">
                      <span className="text-[11px] text-[#5E778B]">{article.author}</span>
                      <button
                        type="button"
                        onClick={() => onNavigate('article', article.slug)}
                        className="text-xs font-semibold text-[#163B59] hover:text-[#7A6238] underline underline-offset-4"
                      >
                        Read More &rsaquo;
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {totalPages > 1 && (
                <div className="flex items-center justify-center gap-4 pt-8">
                  <button
                    type="button"
                    disabled={page === 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-5 py-2 rounded-md border border-[#D8C19B] bg-white text-xs font-semibold text-[#163B59] disabled:opacity-40"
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
                    className="px-5 py-2 rounded-md border border-[#D8C19B] bg-white text-xs font-semibold text-[#163B59] disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )
        )}
      </div>
    </div>
  );
}
