import React, { useState } from 'react';
import { ArrowRight, Bookmark, Check, ChevronLeft, ChevronRight, Loader2, Search } from 'lucide-react';
import { AppRoute, PHOTOS } from '../data/lighthouseData';
import { usePlatform } from '../context/PlatformContext';
import { BrandWordmark } from '../components/BrandWordmark';
import { EngagementStatsStrip } from '../components/EngagementBar';

interface HomePageProps {
  onNavigate: (route: AppRoute, param?: string) => void;
}

export function HomePage({ onNavigate }: HomePageProps) {
  const { articles, categories, dailyVerses, settings, savedArticleIds, toggleSaveArticle, subscribeNewsletter } =
    usePlatform();

  // Floating Hero Finder State
  const [finderMode, setFinderMode] = useState<'articles' | 'daily-word'>('articles');
  const [finderCategory, setFinderCategory] = useState<string>('all');

  // Featured Essay Carousel
  const [carouselPage, setCarouselPage] = useState(0);

  // Newsletter state
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterState, setNewsletterState] = useState<'idle' | 'submitting' | 'done' | 'error'>('idle');
  const [newsletterError, setNewsletterError] = useState('');

  const publishedArticles = [...articles]
    .filter((a) => a.status === 'published')
    .sort((a, b) => {
      const dateCmp = b.publishedDate.localeCompare(a.publishedDate);
      if (dateCmp !== 0) return dateCmp;
      return (b.updatedAt || '').localeCompare(a.updatedAt || '');
    });
  const todayVerse = dailyVerses.find((v) => v.isToday) || dailyVerses[0];

  const totalSlides = Math.max(1, Math.ceil(publishedArticles.length / 3));
  const safePage = carouselPage % totalSlides;
  const visibleEssayTrio = publishedArticles.slice(safePage * 3, safePage * 3 + 3);

  const romanCategories = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

  const handleFinderSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (finderMode === 'daily-word') {
      onNavigate('daily-verse');
      return;
    }
    if (finderCategory !== 'all') {
      onNavigate('category', finderCategory);
      return;
    }
    onNavigate('articles');
  };

  const handleNewsletterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newsletterEmail)) {
      setNewsletterError('Please enter a valid email address.');
      setNewsletterState('error');
      return;
    }
    setNewsletterState('submitting');
    setNewsletterError('');
    try {
      await subscribeNewsletter(newsletterEmail);
      setNewsletterState('done');
      setNewsletterEmail('');
    } catch {
      setNewsletterError('Unable to subscribe right now.');
      setNewsletterState('error');
    }
  };

  const philosophyPillars: { index: string; title: string; meaning: string; route: AppRoute; param?: string }[] = [
    {
      index: 'I',
      title: 'The Lighthouse',
      meaning: 'Light in darkness — the Word of God pointing seekers steadily toward truth and salvation.',
      route: 'articles',
    },
    {
      index: 'II',
      title: 'The Desert',
      meaning: 'The human journey — arid seasons of uncertainty, honest struggle, and spiritual searching.',
      route: 'category',
      param: 'healing',
    },
    {
      index: 'III',
      title: 'Sea & Open Sky',
      meaning: 'Openness & hope — vast possibilities, spiritual renewal, and horizons widened by grace.',
      route: 'daily-verse',
    },
    {
      index: 'IV',
      title: 'Greek Pillars',
      meaning: 'Scholarship & dialogue — thoughtful study, biblical reasoning, and respectful debate.',
      route: 'category',
      param: 'questions',
    },
  ];

  const galleryItems: { img: string; alt: string; label: string; route: AppRoute; param?: string }[] = [
    { img: PHOTOS.heroLighthouse, alt: 'Desert lighthouse and Greek columns by the sea', label: 'Our Vision', route: 'about' },
    { img: PHOTOS.aboutSunrise, alt: 'Classical Greek limestone colonnade facing open sea', label: 'Society & Culture', route: 'category', param: 'society' },
    { img: PHOTOS.wisdom, alt: 'Open study Bible beside fluted Greek column', label: 'Bible Study', route: 'bible-study' },
    { img: PHOTOS.healing, alt: 'Ancient olive trees in desert limestone courtyard', label: 'Prayers', route: 'prayers' },
    { img: PHOTOS.faithPsalms, alt: 'Open Book of Psalms overlooking the deep blue ocean', label: 'Poetic Psalms', route: 'category', param: 'poetic-psalms' },
  ];

  return (
    <div className="w-full bg-[#FBF9F4] text-[#163B59] lk-aura-surface">
      {/* 1. FULL-BLEED MASTER HERO — Lighthouse in Desert Earth, Sea, Open Sky & Greek Pillars */}
      <section className="relative w-full bg-[#163B59] text-white overflow-hidden">
        <div className="relative w-full min-h-[540px] sm:min-h-[600px] lg:min-h-[680px] flex items-center">
          {/* Full-bleed Master Landscape Photograph */}
          <img
            src={PHOTOS.heroLighthouse}
            alt="Classical limestone lighthouse in dry desert earth beside weathered Greek pillars overlooking the deep blue sea and open sky"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-center"
          />

          {/* Measured Left-to-Right Editorial Scrim + Warm Sunset Vignette */}
          <div
            className="absolute inset-0 bg-gradient-to-r from-[#0E283E]/95 via-[#163B59]/75 to-[#163B59]/20"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute inset-3 sm:inset-6 border border-[#D8C19B]/25 rounded-2xl"
            aria-hidden="true"
          />

          <div className="relative z-10 w-full px-5 sm:px-10 lg:px-14 xl:px-20 py-16 sm:py-20 lg:py-24">
            <div className="max-w-3xl space-y-5 sm:space-y-6">
              <div className="flex flex-wrap items-center gap-3 text-xs text-[#E9E0CE]">
                <span className="inline-block w-8 h-px bg-[#D8C19B]" aria-hidden="true" />
                <span className="text-2xl sm:text-[28px] leading-none text-white">
                  <BrandWordmark />
                </span>
                <span className="text-[#B69A62]" aria-hidden="true">◆</span>
                <span className="font-engraved uppercase tracking-[0.22em] text-[11px] text-[#D8C19B]">
                  Christian Editorial Archive
                </span>
              </div>

              <h1 className="font-serif font-medium text-[clamp(2.35rem,5.2vw,4.75rem)] leading-[1.04] tracking-[-0.015em] text-white text-balance drop-shadow-[0_2px_18px_rgba(12,35,54,0.35)]">
                Where the Word Sparks{' '}
                <span className="italic text-[#D8C19B]">Dialogue</span>
              </h1>

              <p className="text-sm sm:text-base lg:text-lg text-[#F4EFE5] leading-relaxed font-normal max-w-xl">
                A journey of faith, wisdom, reflection and spiritual discovery. Explore the Word of God,
                discover deeper meanings in Scripture, and find light for your journey through life.
              </p>

              <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3.5 sm:gap-4 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('articles')}
                  className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-full bg-[#D8C19B] text-[#163B59] text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#E9E0CE] ring-1 ring-inset ring-white/40 border border-[#B69A62]/70 transition-all duration-200 whitespace-nowrap shadow-[0_10px_26px_rgba(12,35,54,0.3)]"
                >
                  <span>Explore Articles</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('about')}
                  className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full border border-[#E9E0CE]/65 bg-[#163B59]/55 backdrop-blur-sm text-white text-xs font-semibold uppercase tracking-[0.14em] hover:bg-white/15 hover:border-[#D8C19B] transition-colors duration-200 whitespace-nowrap"
                >
                  <span>Discover Our Mission</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Full-View Overlapping Vintage Brass-Framed Discovery Dock */}
      <div className="relative z-20 w-full px-6 sm:px-10 lg:px-14 xl:px-20 -mt-10 mb-12">
        <div className="w-full lk-folio-panel backdrop-blur-md rounded-2xl shadow-[0_22px_54px_rgba(22,59,89,0.13)]">
          <div className="flex border-b border-[#EDE4D3] px-6 sm:px-8 pt-3.5 gap-8 text-xs font-semibold tracking-wide">
            <button
              type="button"
              onClick={() => setFinderMode('articles')}
              className={`pb-3 border-b-2 transition-colors ${
                finderMode === 'articles'
                  ? 'border-[#163B59] text-[#163B59]'
                  : 'border-transparent text-[#5E778B] hover:text-[#163B59]'
              }`}
            >
              Explore Archive
            </button>
            <button
              type="button"
              onClick={() => setFinderMode('daily-word')}
              className={`pb-3 border-b-2 transition-colors ${
                finderMode === 'daily-word'
                  ? 'border-[#163B59] text-[#163B59]'
                  : 'border-transparent text-[#5E778B] hover:text-[#163B59]'
              }`}
            >
              Today’s Scripture
            </button>
          </div>

          <form
            onSubmit={handleFinderSubmit}
            className="p-5 sm:px-8 grid grid-cols-1 sm:grid-cols-12 gap-5 items-center"
          >
            {finderMode === 'articles' ? (
              <>
                <div className="sm:col-span-5 space-y-1">
                  <label className="block font-engraved text-[10px] uppercase tracking-[0.2em] text-[#7A6238] font-semibold">
                    Category Exploration
                  </label>
                  <select
                    value={finderCategory}
                    onChange={(e) => setFinderCategory(e.target.value)}
                    aria-label="Select editorial category"
                    className="w-full text-sm text-[#163B59] bg-transparent focus:outline-none font-medium"
                  >
                    <option value="all">All Preserved Categories ({categories.length})</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.slug}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-4 sm:border-l sm:border-[#DFD2BA] sm:pl-6 space-y-1">
                  <p className="font-engraved text-[10px] uppercase tracking-[0.2em] text-[#7A6238] font-semibold">
                    Study Pathways
                  </p>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-[#2E4D66] font-medium">
                    <button type="button" onClick={() => onNavigate('bible-study')} className="hover:text-[#163B59] hover:underline underline-offset-4">
                      Bible Study
                    </button>
                    <span className="text-[#B69A62]" aria-hidden="true">◆</span>
                    <button type="button" onClick={() => onNavigate('prayers')} className="hover:text-[#163B59] hover:underline underline-offset-4">
                      Prayers
                    </button>
                    <span className="text-[#B69A62]" aria-hidden="true">◆</span>
                    <button type="button" onClick={() => onNavigate('category', 'questions')} className="hover:text-[#163B59] hover:underline underline-offset-4">
                      Questions
                    </button>
                  </div>
                </div>
                <div className="sm:col-span-3 flex sm:justify-end">
                  <button
                    type="submit"
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3 rounded-full bg-[#163B59] text-white text-xs font-semibold tracking-wide hover:bg-[#1E4D73] ring-1 ring-inset ring-white/15 transition-colors whitespace-nowrap shadow-sm"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>Open Archive</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="sm:col-span-9 space-y-1">
                  <p className="font-engraved text-[10px] uppercase tracking-[0.2em] text-[#7A6238] font-semibold">
                    Daily Word · {todayVerse?.reference || 'Psalm 23:1'}
                  </p>
                  <p className="font-serif italic text-xl text-[#163B59] truncate">
                    “{todayVerse?.text}”
                  </p>
                </div>
                <div className="sm:col-span-3 flex sm:justify-end">
                  <button
                    type="submit"
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3 rounded-full bg-[#163B59] text-white text-xs font-semibold hover:bg-[#1E4D73] transition-colors whitespace-nowrap"
                  >
                    <span>Read Devotional</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </>
            )}
          </form>
        </div>
      </div>

      {/* 2. CENTRAL PHILOSOPHY — Desert, Lighthouse, Sea & Sky, Greek Pillars */}
      <section className="w-full bg-[#E9E0CE]/65 lk-vintage-grain border-y border-[#B69A62]/45 py-20">
        <div className="w-full px-6 sm:px-10 lg:px-14 xl:px-20 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <div className="space-y-2.5">
              <p className="font-engraved text-[11px] uppercase tracking-[0.22em] text-[#7A6238] font-semibold flex items-center gap-2.5">
                <span className="inline-block w-7 h-px bg-[#B69A62]" aria-hidden="true" />
                <span>The Visual &amp; Spiritual Vision</span>
              </p>
              <h2 className="font-serif font-semibold text-4xl sm:text-5xl leading-[1.08] text-[#163B59] text-balance">
                A Beacon Between Desert Search and{' '}
                <span className="italic text-[#4B84A6]">Open Sea</span>
              </h2>
            </div>

            <p className="text-sm sm:text-base text-[#2E4D66] leading-relaxed">
              Every reflection published on{' '}
              <BrandWordmark className="text-xl text-[#163B59] px-0.5" />{' '}
              stands where quiet contemplation meets honest intellectual inquiry. Four enduring symbols
              anchor our dialogue around Scripture:
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2">
              {philosophyPillars.map((pillar) => (
                <button
                  key={pillar.index}
                  type="button"
                  onClick={() => onNavigate(pillar.route, pillar.param)}
                  className="group text-left lk-vintage-card rounded-2xl p-5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#EDE4D3]">
                    <p className="font-engraved text-xs font-semibold tracking-[0.18em] text-[#7A6238]">
                      {pillar.index}. {pillar.title}
                    </p>
                    <span className="w-7 h-7 rounded-full border border-[#DFD2BA] flex items-center justify-center text-[#163B59] group-hover:bg-[#163B59] group-hover:text-white group-hover:border-[#163B59] transition-colors">
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                  <p className="text-xs text-[#2E4D66] leading-relaxed">{pillar.meaning}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6 space-y-3.5">
            <div className="relative aspect-[16/11] rounded-3xl overflow-hidden border border-[#B69A62]/70 shadow-[0_26px_64px_rgba(22,59,89,0.16)] bg-[#E9E0CE]">
              <img
                src={PHOTOS.aboutSunrise}
                alt="Weathered Greek limestone colonnade standing on dry earth overlooking the deep blue sea and clear blue sky"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="pointer-events-none absolute inset-3.5 rounded-2xl border border-[#FBF9F4]/45" aria-hidden="true" />
            </div>
            <p className="text-xs font-serif italic text-[#4E677B] px-1">
              Fig. I — Classical limestone colonnade meeting the open horizon: a symbol of scholarship,
              learning, and dialogue in the light of the Word.
            </p>
          </div>
        </div>
      </section>

      {/* 3. ALL 7 PRESERVED CATEGORIES (Full-View Editorial Showcase) */}
      <section className="w-full px-6 sm:px-10 lg:px-14 xl:px-20 py-24 space-y-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#D8C19B] pb-6">
          <div className="space-y-2">
            <p className="font-engraved text-[11px] uppercase tracking-[0.22em] text-[#7A6238] font-semibold flex items-center gap-2.5">
              <span className="inline-block w-7 h-px bg-[#B69A62]" aria-hidden="true" />
              <span>Editorial Sections</span>
            </p>
            <h2 className="font-serif font-semibold text-4xl sm:text-5xl text-[#163B59]">
              Explore by <span className="italic text-[#4B84A6]">Theme</span>
            </h2>
          </div>
          <p className="text-sm text-[#45637A] max-w-lg leading-relaxed">
            Seven enduring themes preserved from our archive—guiding readers through Scripture, healing,
            poetry, and honest debate.
          </p>
        </div>

        {/* Lead 3 Photographic Categories */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
          {categories.slice(0, 3).map((cat, idx) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onNavigate('category', cat.slug)}
              className="group text-left lk-vintage-card rounded-2xl overflow-hidden focus:outline-none"
            >
              <div className="relative aspect-[16/10] overflow-hidden bg-[#E9E0CE]">
                <img
                  src={cat.imageUrl}
                  alt={cat.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
                />
                <div className="pointer-events-none absolute inset-2.5 rounded-xl border border-white/35" aria-hidden="true" />
              </div>
              <div className="p-6 space-y-2.5">
                <p className="font-engraved text-[10px] uppercase tracking-[0.2em] text-[#7A6238] font-semibold">
                  Section {romanCategories[idx]}
                </p>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-serif text-2xl font-semibold text-[#163B59] group-hover:text-[#4B84A6] transition-colors">
                    {cat.name}
                  </h3>
                  <span className="w-8 h-8 rounded-full border border-[#DFD2BA] flex items-center justify-center text-[#163B59] group-hover:bg-[#163B59] group-hover:text-white group-hover:border-[#163B59] transition-colors">
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-[#45637A] leading-relaxed">{cat.description}</p>
              </div>
            </button>
          ))}
        </div>

        {/* Remaining 4 Original Categories (Society, Faith, Poetic Psalms, Questions) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {categories.slice(3).map((cat, idx) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onNavigate('category', cat.slug)}
              className="group text-left lk-vintage-card rounded-2xl p-6 space-y-3"
            >
              <div className="flex items-center justify-between pb-2 border-b border-[#EDE4D3]">
                <p className="font-engraved text-[10px] uppercase tracking-[0.2em] text-[#7A6238] font-semibold">
                  Section {romanCategories[idx + 3]}
                </p>
                <span className="text-[#B69A62] text-xs group-hover:translate-x-0.5 transition-transform">
                  →
                </span>
              </div>
              <h3 className="font-serif text-2xl font-semibold text-[#163B59] group-hover:text-[#4B84A6] transition-colors">
                {cat.name}
              </h3>
              <p className="text-xs text-[#45637A] leading-relaxed line-clamp-3">{cat.description}</p>
            </button>
          ))}
        </div>
      </section>

      {/* 4. FEATURED & ORIGINAL ESSAYS ARCHIVE CAROUSEL */}
      <section className="w-full bg-white/95 border-y border-[#D8C19B] py-24">
        <div className="w-full px-6 sm:px-10 lg:px-14 xl:px-20 space-y-12">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#EDE4D3] pb-6">
            <div className="space-y-2">
              <p className="font-engraved text-[11px] uppercase tracking-[0.22em] text-[#7A6238] font-semibold flex items-center gap-2.5">
                <span className="inline-block w-7 h-px bg-[#B69A62]" aria-hidden="true" />
                <span>Published Archive</span>
              </p>
              <h2 className="font-serif font-semibold text-4xl sm:text-5xl leading-tight text-[#163B59]">
                Featured Essays &amp; <span className="italic text-[#4B84A6]">Reflections</span>
              </h2>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('articles')}
              className="cursor-pointer inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-[#D8C19B] bg-[#FBF9F4] text-xs font-semibold text-[#163B59] hover:border-[#163B59] hover:bg-[#E9E0CE]/60 active:scale-[0.98] transition-all self-start sm:self-auto"
            >
              <span>View All Articles</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
            {visibleEssayTrio.map((article) => {
              const isSaved = savedArticleIds.includes(article.id);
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
                      <div className="pointer-events-none absolute inset-2.5 rounded-xl border border-white/35" aria-hidden="true" />
                    </button>
                    <div className="p-6 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#7A6238] font-medium">
                          <span>{article.category}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{article.publishedDate}</span>
                          <span aria-hidden="true">·</span>
                          <span>{article.readTime}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleSaveArticle(article.id)}
                          aria-pressed={isSaved}
                          title={isSaved ? 'Saved' : 'Save essay'}
                          className={`cursor-pointer inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-all shrink-0 active:scale-95 ${
                            isSaved
                              ? 'bg-[#163B59] text-white border-[#163B59] hover:bg-[#1E4D73]'
                              : 'bg-[#FBF9F4] text-[#163B59] border-[#D8C19B] hover:border-[#163B59] hover:bg-[#E9E0CE]/70'
                          }`}
                        >
                          {isSaved ? <Check className="w-3 h-3" /> : <Bookmark className="w-3 h-3" />}
                          <span>{isSaved ? 'Saved' : 'Save'}</span>
                        </button>
                      </div>
                      <h3 className="font-serif text-2xl font-semibold text-[#163B59] leading-snug">
                        <button
                          type="button"
                          onClick={() => onNavigate('article', article.slug)}
                          className="cursor-pointer text-left hover:text-[#4B84A6] transition-colors"
                        >
                          {article.title}
                        </button>
                      </h3>
                      <p className="text-xs sm:text-sm text-[#45637A] leading-relaxed line-clamp-3">
                        {article.excerpt}
                      </p>
                    </div>
                  </div>
                <div className="px-6 pb-6 pt-3.5 space-y-3 border-t border-[#EDE4D3]">
                  <EngagementStatsStrip
                    targetType="article"
                    itemId={article.id}
                    baseViews={article.views}
                    compact
                    onCommentClick={() => onNavigate('article', article.slug)}
                  />
                  <div className="flex items-center justify-between pt-1">
                    {article.author.trim() ? (
                      <span className="text-xs text-[#5E778B] font-medium">By {article.author}</span>
                    ) : (
                      <span />
                    )}
                    <button
                      type="button"
                      onClick={() => onNavigate('article', article.slug)}
                      className="cursor-pointer inline-flex items-center gap-1.5 text-xs font-semibold text-[#163B59] hover:text-[#4B84A6] transition-colors"
                    >
                      <span>Read Essay</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
              );
            })}
          </div>

          {/* Refined Carousel Pagination Controls */}
          {totalSlides > 1 && (
            <div className="flex items-center justify-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => setCarouselPage((p) => (p - 1 + totalSlides) % totalSlides)}
                aria-label="Previous articles"
                className="w-10 h-10 rounded-full border border-[#D8C19B] bg-[#FBF9F4] flex items-center justify-center text-[#163B59] hover:bg-[#E9E0CE] transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-2.5">
                {Array.from({ length: totalSlides }).map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setCarouselPage(idx)}
                    aria-label={`Show article set ${idx + 1}`}
                    className={`h-2.5 rounded-full transition-all ${
                      safePage === idx ? 'w-7 bg-[#163B59]' : 'w-2.5 border border-[#78A9C5] bg-transparent'
                    }`}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={() => setCarouselPage((p) => (p + 1) % totalSlides)}
                aria-label="Next articles"
                className="w-10 h-10 rounded-full border border-[#D8C19B] bg-[#FBF9F4] flex items-center justify-center text-[#163B59] hover:bg-[#E9E0CE] transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 5. FULL-BLEED DEEP OCEAN BLUE SPLIT SHOWCASE (Daily Word & Scholarly Study) */}
      {todayVerse && (
        <section className="w-full bg-[#163B59] text-white border-b border-[#B69A62]/45">
          <div className="w-full grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-5 min-h-[360px] lg:min-h-[540px] bg-[#0F2B42] relative">
              <img
                src={PHOTOS.wisdom}
                alt="Open Bible resting on limestone beside a fluted Greek pillar facing the blue sea"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="pointer-events-none absolute inset-4 rounded-2xl border border-[#D8C19B]/35" aria-hidden="true" />
            </div>

            <div className="lg:col-span-7 flex flex-col justify-center px-8 sm:px-14 lg:px-16 xl:px-24 py-16 space-y-6">
              <p className="font-engraved text-[11px] uppercase tracking-[0.22em] text-[#D8C19B] font-semibold flex items-center gap-2.5">
                <span className="inline-block w-7 h-px bg-[#B69A62]" aria-hidden="true" />
                <span>Daily Word · {todayVerse.reference}</span>
              </p>
              <h2 className="font-serif font-medium text-4xl sm:text-5xl leading-[1.08] text-white">
                Slow Down,
                <br />
                <span className="italic text-[#D8C19B]">Dwell in Scripture</span>
              </h2>
              <p className="font-serif italic text-2xl sm:text-3xl text-[#E9E0CE] leading-relaxed max-w-2xl border-y border-[#B69A62]/40 py-6">
                “{todayVerse.text}”
              </p>
              <p className="text-sm sm:text-base text-[#DCE7F0] leading-relaxed max-w-xl font-normal">
                {todayVerse.reflection}
              </p>
              <EngagementStatsStrip
                targetType="dailyVerse"
                itemId={todayVerse.id}
                tone="dark"
                onCommentClick={() => onNavigate('daily-verse')}
              />
              <div className="flex flex-wrap gap-3.5 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('daily-verse')}
                  className="px-6 py-3 rounded-full border border-[#D8C19B]/70 text-[#E9E0CE] text-xs font-semibold uppercase tracking-[0.14em] hover:bg-white/10 transition-colors"
                >
                  Daily Verse
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('bible-study')}
                  className="inline-flex items-center gap-2 px-7 py-3 rounded-full bg-[#D8C19B] text-[#163B59] text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#E9E0CE] ring-1 ring-inset ring-white/40 transition-colors"
                >
                  <span>Open Bible Study</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 6. HERITAGE COLOPHON QUOTE & WEEKLY DISCOURSE INVITATION */}
      <section className="w-full px-6 sm:px-10 lg:px-14 xl:px-20 py-24 text-center space-y-8">
        <div className="max-w-4xl mx-auto border-y border-[#B69A62]/65 py-12 px-4 sm:px-10 space-y-5 relative">
          <div className="flex items-center justify-center gap-3 text-[#B69A62]" aria-hidden="true">
            <span className="w-14 h-px bg-[#B69A62]/70" />
            <span className="text-xs">❖</span>
            <span className="w-14 h-px bg-[#B69A62]/70" />
          </div>
          <blockquote className="font-serif font-medium text-3xl sm:text-4xl lg:text-[42px] leading-snug text-[#163B59] text-balance">
            “Our purpose is simple: to explore the light of the Word and share its meaning with the world.”
          </blockquote>
          <p className="text-xs text-[#7A6238] font-medium flex flex-wrap items-center justify-center gap-2.5">
            <BrandWordmark className="text-xl text-[#163B59]" />
            <span aria-hidden="true">·</span>
            <span className="font-engraved uppercase tracking-[0.18em] text-[11px]">{settings.tagline}</span>
          </p>
        </div>

        <div className="pt-2">
          {newsletterState === 'done' ? (
            <p className="text-sm text-[#163B59] font-medium">
              Thank you for subscribing to weekly Scripture reflections.
            </p>
          ) : (
            <form
              onSubmit={handleNewsletterSubmit}
              className="flex flex-col sm:flex-row gap-3 max-w-lg mx-auto"
            >
              <input
                type="email"
                value={newsletterEmail}
                onChange={(e) => setNewsletterEmail(e.target.value)}
                placeholder="Email for weekly reflections"
                aria-label="Email address for weekly reflections"
                className="flex-1 px-5 py-3 text-sm bg-white border border-[#D8C19B] rounded-full shadow-inner focus:outline-none focus:border-[#163B59]"
              />
              <button
                type="submit"
                disabled={newsletterState === 'submitting'}
                className="cursor-pointer inline-flex items-center justify-center gap-2 px-7 py-3 rounded-full bg-[#163B59] text-white text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[#1E4D73] hover:shadow-md active:scale-[0.98] whitespace-nowrap transition-all shadow-sm disabled:opacity-60"
              >
                {newsletterState === 'submitting' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{newsletterState === 'submitting' ? 'Saving...' : 'Subscribe'}</span>
              </button>
            </form>
          )}
          {newsletterError && (
            <p className="text-xs text-red-700 mt-2" role="alert">
              {newsletterError}
            </p>
          )}
        </div>

        <div className="flex flex-wrap justify-center gap-7 text-xs text-[#163B59] font-semibold">
          <button
            type="button"
            onClick={() => onNavigate('category', 'questions')}
            className="inline-flex items-center gap-1.5 underline underline-offset-4 hover:text-[#4B84A6]"
          >
            <span>Questions Worth Exploring</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('videos')}
            className="inline-flex items-center gap-1.5 underline underline-offset-4 hover:text-[#4B84A6]"
          >
            <span>Watch Study Videos</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      {/* 7. FULL-BLEED COASTAL-DESERT-PILLARS HORIZON STRIP */}
      <section className="w-full grid grid-cols-2 md:grid-cols-5 border-t border-[#B69A62]/60">
        {galleryItems.map((item, idx) => (
          <button
            key={item.label}
            type="button"
            onClick={() => onNavigate(item.route, item.param)}
            className={`relative aspect-[4/3] overflow-hidden bg-[#E9E0CE] group text-left border-r border-b md:border-b-0 border-[#B69A62]/30 last:border-r-0 ${
              idx === 4 ? 'col-span-2 md:col-span-1 aspect-[16/7] md:aspect-[4/3]' : ''
            }`}
          >
            <img
              src={item.img}
              alt={item.alt}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
            />
            <div className="pointer-events-none absolute inset-2 border border-white/25" aria-hidden="true" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#163B59]/85 via-transparent to-transparent flex items-end justify-between p-4">
              <span className="font-engraved text-[11px] uppercase tracking-[0.16em] text-white font-semibold">
                {item.label}
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-[#D8C19B] opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>
          </button>
        ))}
      </section>
    </div>
  );
}
