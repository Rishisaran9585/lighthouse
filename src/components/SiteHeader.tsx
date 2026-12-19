import React, { useState } from 'react';
import { ArrowRight, Menu, X } from 'lucide-react';
import { AppRoute, PHOTOS } from '../data/lighthouseData';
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
    { route: 'gallery', label: 'Gallery' },
    { route: 'about', label: 'About' },
  ];

  const handleNav = (route: AppRoute) => {
    onNavigate(route);
    setMobileOpen(false);
  };

  return (
    <>
      {/* Scenic Starry Milky Way & Glowing Lighthouse Header Masthead */}
      <header className="relative w-full bg-[#071529] text-white overflow-hidden border-b border-[#B69A62]/45">
        {/* Subtle gilded brass top hairline */}
        <div className="relative z-20 h-[2px] w-full lk-brass-hairline" aria-hidden="true" />

        {/* Crisp left and right starry Milky Way sky wings (zero blur, zero stretched lantern haze) */}
        <div
          className="pointer-events-none absolute inset-y-0 left-0 w-1/2 overflow-hidden select-none"
          aria-hidden="true"
        >
          <img
            src={PHOTOS.headerLighthouseSky}
            alt=""
            referrerPolicy="no-referrer"
            className="absolute left-0 top-1/2 -translate-y-1/2 w-[260%] max-w-none h-auto min-h-full object-cover object-left"
          />
        </div>
        <div
          className="pointer-events-none absolute inset-y-0 right-0 w-1/2 overflow-hidden select-none"
          aria-hidden="true"
        >
          <img
            src={PHOTOS.headerLighthouseSky}
            alt=""
            referrerPolicy="no-referrer"
            className="absolute right-0 top-1/2 -translate-y-1/2 w-[260%] max-w-none h-auto min-h-full object-cover object-right"
          />
        </div>
        {/* Full uncropped razor-sharp lighthouse (spire to base) blended cleanly into the starry sky */}
        <div
          className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
          aria-hidden="true"
        >
          <img
            src={PHOTOS.headerLighthouseSky}
            alt=""
            referrerPolicy="no-referrer"
            className="h-full w-auto max-w-none [mask-image:linear-gradient(to_right,transparent_0%,black_24%,black_76%,transparent_100%)] select-none"
          />
        </div>
        {/* Subtle outer-edge contrast gradient for wordmark/CTA legibility only (center stays 100% clear) */}
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0B1724]/30 via-transparent to-[#0B1724]/30"
          aria-hidden="true"
        />

        <div className="relative z-10 w-full px-4 sm:px-6 md:px-8 lg:px-14 xl:px-20 h-[92px] sm:h-[118px] lg:h-[144px] flex items-center justify-between gap-4">
          {/* Left: Single Unbroken Brand Wordmark */}
          <button
            type="button"
            onClick={() => handleNav('home')}
            className="cursor-pointer text-[24px] sm:text-[30px] lg:text-[36px] leading-none text-white whitespace-nowrap shrink-0 drop-shadow-[0_2px_12px_rgba(6,14,24,0.85)] hover:text-[#E9E0CE] transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D8C19B] rounded-sm"
          >
            <BrandWordmark />
          </button>

          {/* Right: Capsule Contact CTA & Mobile Menu Toggle */}
          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => handleNav('contact')}
              className="cursor-pointer hidden sm:inline-flex items-center justify-center gap-2 px-4 lg:px-5 py-2 lg:py-2.5 text-xs font-semibold tracking-wide rounded-full bg-[#D8C19B] text-[#163B59] hover:bg-[#E9E0CE] ring-1 ring-inset ring-white/40 border border-[#B69A62]/70 transition-all duration-200 whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-white shadow-[0_4px_16px_rgba(6,14,24,0.45)]"
            >
              <span>Contact Us</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              className="cursor-pointer md:hidden p-2.5 rounded-full bg-[#0E1E2E]/65 backdrop-blur-xs border border-[#D8C19B]/55 text-white hover:bg-[#0E1E2E]/90 transition-colors shadow-sm"
              aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileOpen}
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileOpen && (
          <div className="relative z-20 md:hidden bg-[#102438]/95 backdrop-blur-md border-t border-[#B69A62]/35 px-6 py-5 space-y-1.5">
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
                className={`cursor-pointer block w-full text-left px-4 py-2.5 rounded-full text-sm transition-colors ${
                  currentRoute === item.route
                    ? 'bg-[#163B59] text-[#E9E0CE] font-medium border border-[#B69A62]/50'
                    : 'text-[#DCE7F0] hover:bg-white/10 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </header>

      {/* Slim Sticky Primary Navigation Strip (keeps lighthouse masthead completely unobstructed) */}
      <nav
        className="hidden md:block sticky top-0 z-40 w-full bg-[#0F2438]/95 backdrop-blur-md border-b border-[#B69A62]/50 shadow-[0_6px_22px_rgba(12,35,54,0.18)]"
        aria-label="Primary navigation"
      >
        <div className="w-full px-6 lg:px-14 xl:px-20 h-[44px] flex items-center justify-center gap-8 lg:gap-12">
          <button
            type="button"
            onClick={() => handleNav('home')}
            className={`cursor-pointer group relative py-1 text-[11px] lg:text-xs tracking-[0.15em] uppercase font-medium whitespace-nowrap shrink-0 transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D8C19B] rounded-sm ${
              currentRoute === 'home' ? 'text-[#E9E0CE]' : 'text-[#DCE7F0] hover:text-white'
            }`}
          >
            Home
            <span
              className={`absolute left-0 right-0 -bottom-0.5 h-[1.5px] bg-gradient-to-r from-transparent via-[#D8C19B] to-transparent transition-opacity duration-200 ${
                currentRoute === 'home' ? 'opacity-100' : 'opacity-0 group-hover:opacity-65'
              }`}
              aria-hidden="true"
            />
          </button>
          {navItems.map((item) => {
            const active =
              currentRoute === item.route ||
              (item.route === 'articles' && (currentRoute === 'article' || currentRoute === 'category'));
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => handleNav(item.route)}
                className={`cursor-pointer group relative py-1 text-[11px] lg:text-xs tracking-[0.15em] uppercase font-medium whitespace-nowrap shrink-0 transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D8C19B] rounded-sm ${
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
        </div>
      </nav>
    </>
  );
}
