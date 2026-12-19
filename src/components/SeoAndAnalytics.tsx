import { useEffect, useState } from 'react';
import { AppRoute, PHOTOS } from '../data/lighthouseData';
import { usePlatform } from '../context/PlatformContext';

interface SeoAndAnalyticsProps {
  route: AppRoute;
  param?: string;
}

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    __lkGaLoadedId?: string;
  }
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href: string) {
  let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

function upsertRouteJsonLd(payload: Record<string, unknown> | null) {
  const existing = document.getElementById('lk-dynamic-jsonld');
  if (!payload) {
    existing?.remove();
    return;
  }
  let script = existing as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = 'lk-dynamic-jsonld';
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(payload);
}

export function isValidGaId(id: string): boolean {
  return /^(G|GT)-[A-Z0-9]{4,20}$/i.test(id.trim()) || /^UA-\d{4,10}-\d{1,4}$/i.test(id.trim());
}

export function SeoAndAnalytics({ route, param }: SeoAndAnalyticsProps) {
  const { articles, categories, settings } = usePlatform();
  const [gaId, setGaId] = useState<string>(() => {
    const envId = (import.meta.env.VITE_GA_MEASUREMENT_ID || '').trim();
    if (isValidGaId(envId)) return envId;
    try {
      const saved = localStorage.getItem('lh_ga_measurement_id') || '';
      return isValidGaId(saved) ? saved : '';
    } catch {
      return '';
    }
  });

  // Sync GA4 Measurement ID from server config & admin save events
  useEffect(() => {
    let active = true;
    fetch('/api/public-config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { gaMeasurementId?: string } | null) => {
        if (!active || !data?.gaMeasurementId) return;
        const clean = data.gaMeasurementId.trim();
        if (isValidGaId(clean)) {
          setGaId(clean);
          try {
            localStorage.setItem('lh_ga_measurement_id', clean);
          } catch {
            // Ignore storage limits
          }
        }
      })
      .catch(() => {
        // Keep env / local GA ID if offline
      });

    const onGaUpdated = (evt: Event) => {
      const customEvt = evt as CustomEvent<string>;
      const next = (customEvt.detail || '').trim();
      setGaId(isValidGaId(next) ? next : '');
    };
    window.addEventListener('lk-ga-updated', onGaUpdated);
    return () => {
      active = false;
      window.removeEventListener('lk-ga-updated', onGaUpdated);
    };
  }, []);

  // Load Google Analytics 4 script when Measurement ID is configured
  useEffect(() => {
    if (!gaId || !isValidGaId(gaId)) return;

    if (!window.dataLayer) {
      window.dataLayer = [];
    }
    if (!window.gtag) {
      window.gtag = function gtag(...args: unknown[]) {
        window.dataLayer?.push(args);
      };
    }

    if (window.__lkGaLoadedId !== gaId) {
      const scriptId = 'lk-ga4-gtag-script';
      if (!document.getElementById(scriptId)) {
        const script = document.createElement('script');
        script.id = scriptId;
        script.async = true;
        script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`;
        document.head.appendChild(script);
      }
      window.gtag('js', new Date());
      window.gtag('config', gaId, { send_page_view: false });
      window.__lkGaLoadedId = gaId;
    }
  }, [gaId]);

  // Dynamic Route Metadata, OpenGraph, Schema.org JSON-LD & GA Pageview Tracking
  useEffect(() => {
    const origin = window.location.origin;
    const canonicalUrl = `${origin}${window.location.pathname}${window.location.hash}`;
    const defaultImg = new URL(PHOTOS.heroLighthouse, origin).toString();

    let title = `${settings.siteName} — ${settings.tagline}`;
    let description =
      'Explore Christian essays, Bible study guides, daily Scripture, prayers, and study videos at LighthouseKeyes—where the Word sparks dialogue.';
    let ogType: 'website' | 'article' = 'website';
    let image = defaultImg;
    let robots = 'index, follow';
    let jsonLd: Record<string, unknown> | null = null;

    if (route === 'admin') {
      title = `Admin Studio | ${settings.siteName}`;
      description = 'Editorial publishing workspace for LighthouseKeyes administrators.';
      robots = 'noindex, nofollow';
    } else if (route === 'article' && param) {
      const art = articles.find((a) => a.slug === param);
      if (art) {
        title = `${art.title} | ${settings.siteName}`;
        description = art.excerpt.slice(0, 160);
        ogType = 'article';
        if (art.imageUrl) {
          image = art.imageUrl.startsWith('http') ? art.imageUrl : new URL(art.imageUrl, origin).toString();
        }
        jsonLd = {
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: art.title,
          description: art.excerpt,
          image,
          datePublished: art.publishedDate,
          dateModified: art.updatedAt || art.publishedDate,
          author: art.author.trim()
            ? {
                '@type': 'Person',
                name: art.author.trim(),
              }
            : {
                '@type': 'Organization',
                name: settings.siteName,
              },
          publisher: {
            '@type': 'Organization',
            name: settings.siteName,
            url: origin,
          },
          mainEntityOfPage: canonicalUrl,
        };
      }
    } else if (route === 'category' && param) {
      const cat = categories.find((c) => c.slug === param);
      if (cat) {
        title = `${cat.name} Articles | ${settings.siteName}`;
        description = cat.description.slice(0, 160);
        if (cat.imageUrl) {
          image = cat.imageUrl.startsWith('http') ? cat.imageUrl : new URL(cat.imageUrl, origin).toString();
        }
      }
    } else {
      const routeMeta: Partial<Record<AppRoute, { title: string; desc: string }>> = {
        about: {
          title: `About Us | ${settings.siteName}`,
          desc: 'Discover the mission and vision behind LighthouseKeyes—Scripture, wisdom, and thoughtful Christian dialogue.',
        },
        articles: {
          title: `Articles & Essays | ${settings.siteName}`,
          desc: 'Browse Christian reflections, essays, poetry, videos, and questions across seven preserved categories.',
        },
        'bible-study': {
          title: `Bible Study Library | ${settings.siteName}`,
          desc: 'Explore structured Old and New Testament Bible study guides with historical context and reflection questions.',
        },
        'daily-verse': {
          title: `Daily Word & Scripture | ${settings.siteName}`,
          desc: 'Read today’s featured Bible verse, short devotional reflection, and daily Scripture archive.',
        },
        prayers: {
          title: `Prayers Archive | ${settings.siteName}`,
          desc: 'Written Christian prayers anchored in Scripture for morning stillness, healing, strength, and peace.',
        },
        videos: {
          title: `Study Videos | ${settings.siteName}`,
          desc: 'Watch Christian teachings, biblical reflections, and spiritual study videos on LighthouseKeyes.',
        },
        gallery: {
          title: `Gallery | ${settings.siteName}`,
          desc: 'Browse photography and visual reflections paired with titles in the LighthouseKeyes Gallery.',
        },
        communities: {
          title: `Fellowship Communities | ${settings.siteName}`,
          desc: 'Join Bible study groups, prayer circles, and respectful Christian Q&A discussions.',
        },
        contact: {
          title: `Contact Us | ${settings.siteName}`,
          desc: 'Send inquiries, reflections, or Christian writing submissions to the LighthouseKeyes editorial team.',
        },
        privacy: {
          title: `Privacy Policy | ${settings.siteName}`,
          desc: 'Read the LighthouseKeyes Privacy Policy regarding reader submissions and stewardship of data.',
        },
        accessibility: {
          title: `Accessibility | ${settings.siteName}`,
          desc: 'Learn about LighthouseKeyes’ commitment to clear typography and accessible digital reading.',
        },
      };
      const matched = routeMeta[route];
      if (matched) {
        title = matched.title;
        description = matched.desc;
      }
    }

    document.title = title;
    upsertCanonical(canonicalUrl);
    upsertMeta('name', 'description', description);
    upsertMeta('name', 'robots', robots);
    upsertMeta('property', 'og:type', ogType);
    upsertMeta('property', 'og:title', title);
    upsertMeta('property', 'og:description', description);
    upsertMeta('property', 'og:url', canonicalUrl);
    upsertMeta('property', 'og:image', image);
    upsertMeta('name', 'twitter:title', title);
    upsertMeta('name', 'twitter:description', description);
    upsertMeta('name', 'twitter:image', image);
    upsertRouteJsonLd(jsonLd);

    // Send GA4 page_view on public navigation
    if (gaId && isValidGaId(gaId) && window.gtag && route !== 'admin') {
      window.gtag('event', 'page_view', {
        page_title: title,
        page_location: window.location.href,
        page_path: `${window.location.pathname}${window.location.hash}`,
      });
    }
  }, [route, param, articles, categories, settings, gaId]);

  return null;
}
