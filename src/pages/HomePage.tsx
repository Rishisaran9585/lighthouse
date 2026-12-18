import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { AppRoute, PHOTOS } from '../data/lighthouseData';
import { usePlatform } from '../context/PlatformContext';

interface HomePageProps {
  onNavigate: (route: AppRoute, param?: string) => void;
}

export function HomePage({ onNavigate }: HomePageProps) {
  const { articles, categories, dailyVerses, settings, subscribeNewsletter } = usePlatform();

  // Floating Hero Finder State
  const [finderMode, setFinderMode] = useState<'articles' | 'daily-word'>('articles');
  const [finderCategory, setFinderCategory] = useState<string>('all');

  // Featured Essay Carousel
  const [carouselPage, setCarouselPage] = useState(0);

  // Newsletter state
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterState, setNewsletterState] = useState<'idle' | 'submitting' | 'done' | 'error'>('idle');
  const [newsletterError, setNewsletterError] = useState('');

  const publishedArticles = articles.filter((a) => a.status === 'published');
  const todayVerse = dailyVerses.find((v) => v.isToday) || dailyVerses[0];

  const totalSlides = Math.max(1, Math.ceil(publishedArticles.length / 3));
  const safePage = carouselPage % totalSlides;
  const visibleEssayTrio = publishedArticles.slice(safePage * 3, safePage * 3 + 3);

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

  const philosophyPillars = [
    {
      index: '01',
      title: 'The Lighthouse',
      meaning: 'Light in darkness — the Word of God pointing seekers steadily toward truth and salvation.',
    },
    {
      index: '02',
      title: 'The Desert',
      meaning: 'The human journey — arid seasons of uncertainty, honest struggle, and spiritual searching.',
    },
    {
      index: '03',
      title: 'Sea & Open Sky',
      meaning: 'Openness & hope — vast possibilities, spiritual renewal, and horizons widened by grace.',
    },
    {
      index: '04',
      title: 'Greek Pillars',
      meaning: 'Scholarship & dialogue — thoughtful study, biblical reasoning, and respectful debate.',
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
    <div className="bg-[#FBF9F4] text-[#163B59]">
      {/* 1. MASTER HERO — Lighthouse in Desert Earth, Sea, Open Sky & Greek Pillars */}
      <section className="relative bg-[#163B59] text-white overflow-hidden">
        <div className="relative max-w-[1440px] mx-auto min-h-[580px] lg:min-h-[640px] flex items-center">
          {/* Background Master Photograph */}
          <img
            src={PHOTOS.heroLighthouse}
            alt="Classical limestone lighthouse in dry desert earth beside weathered Greek pillars overlooking the deep blue sea and open sky"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-center"
          />

          {/* Measured Left-to-Right Editorial Scrim preserving crisp daylight landscape on right */}
          <div
            className="absolute inset-0 bg-gradient-to-r from-[#163B59]/92 via-[#163B59]/72 to-[#163B59]/20"
            aria-hidden="true"
          />

          {/* Subtle top & bottom classical hairline rules */}
          <div className="relative z-10 w-full px-6 sm:px-12 lg:px-16 py-20 lg:py-24">
            <div className="max-w-2xl space-y-6">
              <p className="text-[11px] uppercase tracking-[0.24em] text-[#D8C19B] font-semibold">
                Lighthouse Keyes · Christian Editorial Archive
              </p>

              <h1 className="font-serif font-medium text-[clamp(2.65rem,4.8vw,4.35rem)] leading-[1.06] tracking-[-0.01em] text-white text-balance">
                Where the Word Sparks Dialogue
              </h1>

              <p className="text-base sm:text-lg text-[#F4EFE5] leading-relaxed font-normal max-w-xl">
                A journey of faith, wisdom, reflection and spiritual discovery. Explore the Word of God,
                discover deeper meanings in Scripture, and find light for your journey through life.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('articles')}
                  className="px-7 py-3.5 rounded-md bg-[#D8C19B] text-[#163B59] text-xs font-semibold uppercase tracking-[0.16em] hover:bg-[#E9E0CE] transition-colors whitespace-nowrap shadow-sm"
                >
                  Explore Articles
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('about')}
                  className="px-7 py-3.5 rounded-md border border-[#E9E0CE]/60 bg-[#163B59]/45 text-white text-xs font-semibold uppercase tracking-[0.16em] hover:bg-white/15 transition-colors whitespace-nowrap"
                >
                  Discover Our Mission
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Overlapping Scholarly Navigation & Daily Word Dock */}
      <div className="relative z-20 max-w-5xl mx-auto px-6 -mt-10 mb-8">
        <div className="bg-white rounded-lg shadow-[0_14px_38px_rgba(22,59,89,0.10)] border border-[#DFD2BA]">
          <div className="flex border-b border-[#EDE4D3] px-6 pt-3 gap-6 text-xs font-medium tracking-wide">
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
            className="p-5 sm:px-6 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center"
          >
            {finderMode === 'articles' ? (
              <>
                <div className="sm:col-span-5 space-y-1">
                  <label className="block text-[10px] uppercase tracking-[0.18em] text-[#7A6238] font-semibold">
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
                <div className="sm:col-span-4 sm:border-l sm:border-[#EDE4D3] sm:pl-5 space-y-1">
                  <p className="text-[10px] uppercase tracking-[0.18em] text-[#7A6238] font-semibold">
                    Study Pathways
                  </p>
                  <div className="flex items-center gap-3 text-xs text-[#2E4D66]">
                    <button type="button" onClick={() => onNavigate('bible-study')} className="hover:text-[#163B59] hover:underline">
                      Bible Study
                    </button>
                    <span aria-hidden="true">·</span>
                    <button type="button" onClick={() => onNavigate('category', 'questions')} className="hover:text-[#163B59] hover:underline">
                      Questions
                    </button>
                  </div>
                </div>
                <div className="sm:col-span-3 flex sm:justify-end">
                  <button
                    type="submit"
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-md bg-[#163B59] text-white text-[11px] font-semibold uppercase tracking-[0.16em] hover:bg-[#1E4D73] transition-colors whitespace-nowrap"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>Open Archive</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="sm:col-span-9 space-y-1">
                  <p className="text-[10px] uppercase tracking-[0.18em] text-[#7A6238] font-semibold">
                    Daily Word · {todayVerse?.reference || 'Psalm 23:1'}
                  </p>
                  <p className="font-serif italic text-xl text-[#163B59] truncate">
                    “{todayVerse?.text}”
                  </p>
                </div>
                <div className="sm:col-span-3 flex sm:justify-end">
                  <button
                    type="submit"
                    className="w-full sm:w-auto px-6 py-3 rounded-md bg-[#163B59] text-white text-[11px] font-semibold uppercase tracking-[0.16em] hover:bg-[#1E4D73] transition-colors whitespace-nowrap"
                  >
                    Read Devotional
                  </button>
                </div>
              </>
            )}
          </form>
        </div>
      </div>

      {/* 2. CENTRAL PHILOSOPHY — Desert, Lighthouse, Sea & Sky, Greek Pillars (Limestone Surface) */}
      <section className="bg-[#E9E0CE]/65 border-y border-[#D8C19B]/70 py-20">
        <div className="max-w-6xl mx-auto px-6 sm:px-10 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <div className="space-y-2">
              <p className="text-[11px] uppercase tracking-[0.22em] text-[#7A6238] font-semibold">
                The Visual &amp; Spiritual Vision
              </p>
              <h2 className="font-serif font-medium text-3xl sm:text-5xl leading-[1.12] text-[#163B59] text-balance">
                A Beacon Between Desert Search and Open Sea
              </h2>
            </div>

            <p className="text-sm sm:text-base text-[#2E4D66] leading-relaxed">
              Every reflection published on Lighthouse Keyes stands where quiet reflection meets honest intellectual
              inquiry. Four enduring symbols shape our conversation around Scripture:
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2">
              {philosophyPillars.map((pillar) => (
                <div
                  key={pillar.index}
                  className="bg-[#FBF9F4] border border-[#D8C19B] rounded-lg p-5 space-y-1.5"
                >
                  <p className="text-[11px] font-semibold tracking-[0.18em] text-[#B69A62] uppercase">
                    {pillar.index}. {pillar.title}
                  </p>
                  <p className="text-xs text-[#2E4D66] leading-relaxed">{pillar.meaning}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6 space-y-3">
            <div className="aspect-[16/11] rounded-lg overflow-hidden border border-[#D8C19B] shadow-md bg-[#E9E0CE]">
              <img
                src={PHOTOS.aboutSunrise}
                alt="Weathered Greek limestone colonnade standing on dry earth overlooking the deep blue sea and clear blue sky"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <p className="text-xs font-serif italic text-[#4E677B]">
              Fig. 1 — Classical limestone colonnade meeting the open Mediterranean horizon: a symbol of scholarship, learning, and dialogue in the light of the Word.
            </p>
          </div>
        </div>
      </section>

      {/* 3. ALL 7 PRESERVED CATEGORIES (Warm White Canvas) */}
      <section className="max-w-6xl mx-auto px-6 sm:px-10 py-24 space-y-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#DFD2BA] pb-6">
          <div className="space-y-2">
            <p className="text-[11px] uppercase tracking-[0.22em] text-[#7A6238] font-semibold">
              Editorial Sections
            </p>
            <h2 className="font-serif font-medium text-3xl sm:text-5xl text-[#163B59]">
              Explore by Theme
            </h2>
          </div>
          <p className="text-sm text-[#45637A] max-w-md leading-relaxed">
            Seven enduring themes preserved from our original archive—guiding readers through Scripture, healing, poetry, and honest debate.
          </p>
        </div>

        {/* Lead 3 Photographic Categories */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {categories.slice(0, 3).map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onNavigate('category', cat.slug)}
              className="group text-left bg-white border border-[#E5DAC5] rounded-lg overflow-hidden hover:border-[#163B59]/50 transition-colors focus:outline-none"
            >
              <div className="aspect-[4/3] overflow-hidden bg-[#E9E0CE]">
                <img
                  src={cat.imageUrl}
                  alt={cat.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                />
              </div>
              <div className="p-6 space-y-2">
                <h3 className="font-serif text-2xl font-medium text-[#163B59] group-hover:underline underline-offset-4">
                  {cat.name}
                </h3>
                <p className="text-xs text-[#45637A] leading-relaxed">{cat.description}</p>
              </div>
            </button>
          ))}
        </div>

        {/* Remaining 4 Original Categories (Society, Faith, Poetic Psalms, Questions) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {categories.slice(3).map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onNavigate('category', cat.slug)}
              className="group text-left bg-[#F6F1E6] border border-[#DFD2BA] rounded-lg p-5 space-y-2 hover:bg-white hover:border-[#163B59]/50 transition-colors"
            >
              <p className="text-[10px] uppercase tracking-[0.18em] text-[#7A6238] font-semibold">
                Category
              </p>
              <h3 className="font-serif text-2xl font-medium text-[#163B59] group-hover:underline underline-offset-4">
                {cat.name} &rsaquo;
              </h3>
              <p className="text-xs text-[#45637A] leading-relaxed line-clamp-3">{cat.description}</p>
            </button>
          ))}
        </div>
      </section>

      {/* 4. FEATURED & ORIGINAL ESSAYS ARCHIVE CAROUSEL */}
      <section className="bg-white border-y border-[#DFD2BA] py-24">
        <div className="max-w-6xl mx-auto px-6 sm:px-10 space-y-12">
          <div className="text-center space-y-2 max-w-2xl mx-auto">
            <p className="text-[11px] uppercase tracking-[0.22em] text-[#7A6238] font-semibold">
              Published Archive
            </p>
            <h2 className="font-serif font-medium text-3xl sm:text-5xl leading-tight text-[#163B59] text-balance">
              Featured Essays &amp; Reflections
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {visibleEssayTrio.map((article) => (
              <div
                key={article.id}
                className="flex flex-col justify-between bg-[#FBF9F4] border border-[#E5DAC5] rounded-lg overflow-hidden"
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
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] uppercase tracking-[0.12em] text-[#7A6238] font-medium">
                      <span>{article.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{article.publishedDate}</span>
                      <span aria-hidden="true">·</span>
                      <span>{article.readTime}</span>
                    </div>
                    <h3 className="font-serif text-2xl font-medium text-[#163B59] leading-snug">
                      {article.title}
                    </h3>
                    <p className="text-xs text-[#45637A] leading-relaxed line-clamp-3">
                      {article.excerpt}
                    </p>
                  </div>
                </div>
                <div className="px-6 pb-6 pt-2 flex items-center justify-between border-t border-[#EDE4D3]">
                  <span className="text-[11px] text-[#5E778B]">By {article.author}</span>
                  <button
                    type="button"
                    onClick={() => onNavigate('article', article.slug)}
                    className="text-xs font-semibold text-[#163B59] hover:text-[#7A6238] underline underline-offset-4"
                  >
                    Read Essay &rsaquo;
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Minimal Carousel Pagination Controls */}
          {totalSlides > 1 && (
            <div className="flex items-center justify-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => setCarouselPage((p) => (p - 1 + totalSlides) % totalSlides)}
                aria-label="Previous articles"
                className="p-2 rounded-md border border-[#DFD2BA] text-[#163B59] hover:bg-[#E9E0CE]"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-2">
                {Array.from({ length: totalSlides }).map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setCarouselPage(idx)}
                    aria-label={`Show article set ${idx + 1}`}
                    className={`w-2.5 h-2.5 rounded-full transition-colors ${
                      safePage === idx ? 'bg-[#163B59]' : 'border border-[#78A9C5] bg-transparent'
                    }`}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={() => setCarouselPage((p) => (p + 1) % totalSlides)}
                aria-label="Next articles"
                className="p-2 rounded-md border border-[#DFD2BA] text-[#163B59] hover:bg-[#E9E0CE]"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 5. DEEP OCEAN BLUE SPLIT SHOWCASE (Daily Word & Scholarly Study) */}
      {todayVerse && (
        <section className="bg-[#163B59] text-white">
          <div className="max-w-[1440px] mx-auto grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-5 min-h-[340px] lg:min-h-[480px] bg-[#0F2B42]">
              <img
                src={PHOTOS.wisdom}
                alt="Open Bible resting on limestone beside a fluted Greek pillar facing the blue sea"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="lg:col-span-7 flex flex-col justify-center px-8 sm:px-14 lg:px-20 py-16 space-y-5">
              <p className="text-[11px] uppercase tracking-[0.22em] text-[#D8C19B] font-semibold">
                Daily Word · {todayVerse.reference}
              </p>
              <h2 className="font-serif font-medium text-4xl sm:text-5xl leading-tight text-white">
                Slow Down,
                <br />
                Dwell in Scripture
              </h2>
              <p className="font-serif italic text-2xl text-[#E9E0CE] leading-relaxed max-w-xl">
                “{todayVerse.text}”
              </p>
              <p className="text-sm text-[#DCE7F0] leading-relaxed max-w-lg font-normal">
                {todayVerse.reflection}
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('daily-verse')}
                  className="px-6 py-3 rounded-md border border-[#D8C19B]/60 text-[#E9E0CE] text-xs font-semibold uppercase tracking-[0.16em] hover:bg-white/10 transition-colors"
                >
                  Daily Verse
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('bible-study')}
                  className="px-6 py-3 rounded-md bg-[#D8C19B] text-[#163B59] text-xs font-semibold uppercase tracking-[0.16em] hover:bg-[#E9E0CE] transition-colors"
                >
                  Open Bible Study
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 6. QUOTE & WEEKLY DISCOURSE INVITATION */}
      <section className="max-w-3xl mx-auto px-6 sm:px-10 py-24 text-center space-y-6">
        <div className="border-y border-[#D8C19B] py-10 space-y-4">
          <blockquote className="font-serif font-medium text-3xl sm:text-4xl leading-snug text-[#163B59] text-balance">
            “Our purpose is simple: to explore the light of the Word and share its meaning with the world.”
          </blockquote>
          <p className="text-[11px] uppercase tracking-[0.22em] text-[#7A6238] font-semibold">
            {settings.siteName} · {settings.tagline}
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
              className="flex flex-col sm:flex-row gap-2.5 max-w-md mx-auto"
            >
              <input
                type="email"
                value={newsletterEmail}
                onChange={(e) => setNewsletterEmail(e.target.value)}
                placeholder="Email for weekly reflections"
                aria-label="Email address for weekly reflections"
                className="flex-1 px-4 py-2.5 text-sm bg-white border border-[#D8C19B] rounded-md focus:outline-none focus:border-[#163B59]"
              />
              <button
                type="submit"
                disabled={newsletterState === 'submitting'}
                className="px-6 py-2.5 rounded-md bg-[#163B59] text-white text-xs font-semibold uppercase tracking-[0.16em] hover:bg-[#1E4D73] whitespace-nowrap"
              >
                {newsletterState === 'submitting' ? 'Saving...' : 'Subscribe'}
              </button>
            </form>
          )}
          {newsletterError && (
            <p className="text-xs text-red-700 mt-2" role="alert">
              {newsletterError}
            </p>
          )}
        </div>

        <div className="flex flex-wrap justify-center gap-6 text-xs text-[#163B59] font-medium">
          <button
            type="button"
            onClick={() => onNavigate('category', 'questions')}
            className="underline underline-offset-4 hover:text-[#7A6238]"
          >
            Questions Worth Exploring &rsaquo;
          </button>
          <button
            type="button"
            onClick={() => onNavigate('videos')}
            className="underline underline-offset-4 hover:text-[#7A6238]"
          >
            Watch Study Videos &rsaquo;
          </button>
        </div>
      </section>

      {/* 7. MATCHING COASTAL-DESERT-PILLARS PHOTOGRAPHIC HORIZON STRIP */}
      <section className="max-w-[1440px] mx-auto grid grid-cols-2 sm:grid-cols-5 border-t border-[#D8C19B]">
        {galleryItems.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => onNavigate(item.route, item.param)}
            className="relative aspect-[4/3] overflow-hidden bg-[#E9E0CE] group text-left"
          >
            <img
              src={item.img}
              alt={item.alt}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#163B59]/80 via-transparent to-transparent flex items-end p-3.5">
              <span className="text-[11px] uppercase tracking-[0.16em] text-white font-semibold">
                {item.label}
              </span>
            </div>
          </button>
        ))}
      </section>
    </div>
  );
}
