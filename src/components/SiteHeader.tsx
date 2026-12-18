import React, { useState } from 'react';
import { ArrowRight, Menu, X } from 'lucide-react';
import { AppRoute } from '../data/lighthouseData';
import { BrandWordmark } from './BrandWordmark';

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
    <header className="sticky top-0 z-40 w-full bg-[#163B59]/98 backdrop-blur-md text-white border-b border-[#B69A62]/55 shadow-[0_8px_28px_rgba(12,35,54,0.20)]">
      {/* Subtle gilded brass top hairline */}
      <div className="h-[2px] w-full lk-brass-hairline" aria-hidden="true" />

      <div className="w-full px-4 sm:px-6 md:px-8 lg:px-14 xl:px-20 h-[68px] sm:h-[72px] flex items-center justify-between gap-4 lg:gap-8">
        {/* Zone 1: Single Unbroken Blackletter Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="text-[24px] sm:text-[28px] lg:text-[31px] leading-none text-white whitespace-nowrap shrink-0 hover:text-[#E9E0CE] transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D8C19B] rounded-sm"
        >
          <BrandWordmark />
        </button>

        {/* Zone 2: Concise Single-Line Scholarly Navigation Links (Tablet & Desktop) */}
        <nav className="hidden md:flex items-center gap-5 lg:gap-9 xl:gap-11" aria-label="Primary navigation">
          {navItems.map((item) => {
            const active =
              currentRoute === item.route ||
              (item.route === 'articles' && (currentRoute === 'article' || currentRoute === 'category'));
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => handleNav(item.route)}
                className={`group relative py-1.5 text-[11px] lg:text-xs tracking-[0.13em] lg:tracking-[0.15em] uppercase font-medium whitespace-nowrap shrink-0 transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D8C19B] rounded-sm ${
                  active ? 'text-[#E9E0CE]' : 'text-[#DCE7F0] hover:text-white'
                }`}
              >
                {item.label}
                <span
                  className={`absolute left-0 right-0 -bottom-0.5 h-[1.5px] bg-gradient-to-r from-transparent via-[#D8C19B] to-transparent transition-opacity duration-200 ${
                    active ? 'opacity-100' : 'opacity-0 group-hover:opacity-65'
                  }`}
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Capsule Contact CTA (No public Sign In button) */}
        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={() => handleNav('contact')}
            className="hidden sm:inline-flex items-center justify-center gap-2 px-4 md:px-4 lg:px-5 py-2 lg:py-2.5 text-xs font-semibold tracking-wide rounded-full bg-[#D8C19B] text-[#163B59] hover:bg-[#E9E0CE] ring-1 ring-inset ring-white/40 border border-[#B69A62]/70 transition-all duration-200 whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-white shadow-[0_4px_14px_rgba(12,35,54,0.25)]"
          >
            <span>Contact Us</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden p-2 rounded-full border border-[#B69A62]/40 text-white hover:bg-white/10 transition-colors"
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="md:hidden bg-[#12314A] border-t border-[#B69A62]/30 px-6 py-5 space-y-1.5">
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
              className={`block w-full text-left px-4 py-2.5 rounded-full text-sm transition-colors ${
                currentRoute === item.route
                  ? 'bg-[#163B59] text-[#E9E0CE] font-medium border border-[#B69A62]/50'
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
