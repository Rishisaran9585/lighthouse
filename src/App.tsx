/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from 'react';
import { PlatformProvider } from './context/PlatformContext';
import { AppRoute } from './data/lighthouseData';
import { SiteHeader } from './components/SiteHeader';
import { SiteFooter } from './components/SiteFooter';
import { HomePage } from './pages/HomePage';
import { ArticlesLibraryPage } from './pages/ArticlesLibraryPage';
import { ChristianResourcesPages } from './pages/ChristianResourcesPages';
import { GalleryPage } from './pages/GalleryPage';
import { AdminPortalPage } from './pages/AdminPortalPage';
import { SeoAndAnalytics } from './components/SeoAndAnalytics';

interface RouteState {
  route: AppRoute;
  param?: string;
}

function parseRouteFromLocation(): RouteState {
  const hash = window.location.hash.replace(/^#\/?/, '');
  const path = window.location.pathname.replace(/^\/+/, '');
  const raw = hash || path;
  if (!raw) return { route: 'home' };

  const segments = raw.split('/').filter(Boolean);
  const head = segments[0]?.toLowerCase() || '';
  const tail = segments.slice(1).join('/');

  switch (head) {
    case '':
      return { route: 'home' };
    case 'about':
      return { route: 'about' };
    case 'articles':
    case 'blog':
      return { route: 'articles' };
    case 'article':
      return tail ? { route: 'article', param: tail } : { route: 'articles' };
    case 'category':
      return tail ? { route: 'category', param: tail } : { route: 'articles' };
    case 'bible-study':
      return { route: 'bible-study' };
    case 'daily-verse':
      return { route: 'daily-verse' };
    case 'prayers':
      return { route: 'prayers' };
    case 'videos':
      return { route: 'videos' };
    case 'gallery':
      return { route: 'gallery' };
    case 'communities':
      return { route: 'communities' };
    case 'contact':
      return { route: 'contact' };
    case 'privacy':
      return { route: 'privacy' };
    case 'accessibility':
      return { route: 'accessibility' };
    case 'admin':
    case 'admin-login':
      return { route: 'admin' };
    default:
      return { route: 'home' };
  }
}

function formatUrlForRoute(route: AppRoute, param?: string): string {
  if (route === 'home') return '/';
  if (route === 'admin') return '/admin';
  if (param) return `/#/${route}/${param}`;
  return `/#/${route}`;
}

function AppShell() {
  const [state, setState] = useState<RouteState>(() => parseRouteFromLocation());

  const handleNavigate = useCallback((route: AppRoute, param?: string) => {
    const nextUrl = formatUrlForRoute(route, param);
    if (`${window.location.pathname}${window.location.hash}` !== nextUrl) {
      window.history.pushState(null, '', nextUrl);
    }
    setState({ route, param });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPopOrHash = () => {
      setState(parseRouteFromLocation());
    };
    window.addEventListener('popstate', onPopOrHash);
    window.addEventListener('hashchange', onPopOrHash);
    return () => {
      window.removeEventListener('popstate', onPopOrHash);
      window.removeEventListener('hashchange', onPopOrHash);
    };
  }, []);

  const isAdminView = state.route === 'admin';

  return (
    <div className="min-h-screen w-full flex flex-col bg-[#FBF9F4] text-[#163B59] overflow-x-clip">
      <SeoAndAnalytics route={state.route} param={state.param} />
      {!isAdminView && (
        <SiteHeader currentRoute={state.route} onNavigate={handleNavigate} />
      )}

      <main className="flex-1 w-full">
        {state.route === 'home' && <HomePage onNavigate={handleNavigate} />}

        {(state.route === 'articles' ||
          state.route === 'category' ||
          state.route === 'article') && (
          <ArticlesLibraryPage
            mode={state.route}
            categorySlug={state.route === 'category' ? state.param : undefined}
            articleSlug={state.route === 'article' ? state.param : undefined}
            onNavigate={handleNavigate}
          />
        )}

        {(state.route === 'about' ||
          state.route === 'bible-study' ||
          state.route === 'daily-verse' ||
          state.route === 'prayers' ||
          state.route === 'videos' ||
          state.route === 'communities' ||
          state.route === 'contact' ||
          state.route === 'privacy' ||
          state.route === 'accessibility') && (
          <ChristianResourcesPages route={state.route} onNavigate={handleNavigate} />
        )}

        {state.route === 'gallery' && <GalleryPage onNavigate={handleNavigate} />}

        {state.route === 'admin' && <AdminPortalPage onNavigate={handleNavigate} />}
      </main>

      {!isAdminView && <SiteFooter onNavigate={handleNavigate} />}
    </div>
  );
}

export default function App() {
  return (
    <PlatformProvider>
      <AppShell />
    </PlatformProvider>
  );
}
