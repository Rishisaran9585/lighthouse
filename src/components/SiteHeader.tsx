import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { AppRoute } from '../data/lighthouseData';

interface SiteHeaderProps {
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute, param?: string) => void;
}

export function SiteHeader({ currentRoute, onNavigate }: SiteHeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: { route: AppRoute; label: string }[] = [
    { route: 'articles', label: 'Articles' },
    { route: 'bible-study', label: 'Bible Study' },
    { route: 'daily-verse', label: 'Daily Word' },
    { route: 'prayers', label: 'Prayers' },
    { route: 'about', label: 'About' },
  ];

  const handleNav = (route: AppRoute) => {
    onNavigate(route);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#163B59] text-white border-b border-[#B69A62]/30 shadow-xs">
      <div className="max-w-[1440px] mx-auto px-6 sm:px-10 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="font-serif text-2xl font-medium tracking-wide text-white whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D8C19B] rounded-sm"
        >
          Lighthouse Keyes
        </button>

        {/* Zone 2: Concise single-line scholarly navigation links */}
        <nav className="hidden md:flex items-center gap-7" aria-label="Primary navigation">
          {navItems.map((item) => {
            const active =
              currentRoute === item.route ||
              (item.route === 'articles' && (currentRoute === 'article' || currentRoute === 'category'));
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => handleNav(item.route)}
                className={`relative py-1 text-xs tracking-wider uppercase font-medium whitespace-nowrap shrink-0 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D8C19B] rounded-sm ${
                  active ? 'text-[#E9E0CE]' : 'text-[#D8E5EE] hover:text-white'
                }`}
              >
                {item.label}
                {active && <span className="absolute left-0 right-0 -bottom-0.5 h-px bg-[#B69A62]" />}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Primary Contact action (no public Sign In button) */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => handleNav('contact')}
            className="hidden sm:inline-flex items-center justify-center px-5 py-2 text-[11px] font-semibold uppercase tracking-[0.16em] rounded-md bg-[#D8C19B] text-[#163B59] hover:bg-[#E9E0CE] transition-colors whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            Contact Us
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden p-2 rounded-md text-white hover:bg-white/10"
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="md:hidden bg-[#12314A] border-t border-white/10 px-6 py-5 space-y-1.5">
          {[
            { route: 'home' as AppRoute, label: 'Home' },
            ...navItems,
            { route: 'videos' as AppRoute, label: 'Videos' },
            { route: 'communities' as AppRoute, label: 'Communities' },
            { route: 'contact' as AppRoute, label: 'Contact Us' },
          ].map((item) => (
            <button
              key={item.route}
              type="button"
              onClick={() => handleNav(item.route)}
              className={`block w-full text-left px-3 py-2.5 rounded-md text-sm ${
                currentRoute === item.route
                  ? 'bg-[#163B59] text-[#E9E0CE] font-medium border border-[#B69A62]/40'
                  : 'text-[#DCE7F0] hover:bg-white/5 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </header>
  );
}
