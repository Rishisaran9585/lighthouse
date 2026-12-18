import React from 'react';
import { AppRoute } from '../data/lighthouseData';
import { usePlatform } from '../context/PlatformContext';

interface SiteFooterProps {
  onNavigate: (route: AppRoute, param?: string) => void;
}

export function SiteFooter({ onNavigate }: SiteFooterProps) {
  const { settings, categories } = usePlatform();

  return (
    <footer className="bg-[#E9E0CE] text-[#163B59] border-t border-[#D8C19B]">
      {/* Subtle architectural limestone rule */}
      <div className="h-1.5 w-full limestone-fluted-rule border-b border-[#D8C19B]/70" aria-hidden="true" />

      <div className="max-w-6xl mx-auto px-6 sm:px-10 py-16 grid grid-cols-1 md:grid-cols-12 gap-10 items-start">
        {/* Column 1: Navigation & Resources */}
        <div className="md:col-span-4 grid grid-cols-2 gap-8 text-xs text-[#2E4D66]">
          <div className="space-y-2.5">
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#7A6238] font-semibold pb-1">
              Publications
            </p>
            <ul className="space-y-2">
              <li>
                <button type="button" onClick={() => onNavigate('articles')} className="hover:text-[#163B59] hover:underline underline-offset-4 transition-colors">
                  All Articles
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('bible-study')} className="hover:text-[#163B59] hover:underline underline-offset-4 transition-colors">
                  Bible Study
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('daily-verse')} className="hover:text-[#163B59] hover:underline underline-offset-4 transition-colors">
                  Daily Word
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('prayers')} className="hover:text-[#163B59] hover:underline underline-offset-4 transition-colors">
                  Prayers
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('videos')} className="hover:text-[#163B59] hover:underline underline-offset-4 transition-colors">
                  Videos
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('communities')} className="hover:text-[#163B59] hover:underline underline-offset-4 transition-colors">
                  Communities
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#7A6238] font-semibold pb-1">
              Categories
            </p>
            <ul className="space-y-2">
              {categories.map((cat) => (
                <li key={cat.id}>
                  <button
                    type="button"
                    onClick={() => onNavigate('category', cat.slug)}
                    className="hover:text-[#163B59] hover:underline underline-offset-4 transition-colors"
                  >
                    {cat.name}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Column 2: Centered Wordmark & Philosophy */}
        <div className="md:col-span-4 text-center space-y-2.5 py-1 border-y md:border-y-0 md:border-x border-[#D8C19B]/70 px-6">
          <p className="text-[10px] uppercase tracking-[0.24em] text-[#7A6238] font-semibold">
            {settings.tagline}
          </p>
          <h2 className="font-serif text-3xl font-medium tracking-wide text-[#163B59]">
            {settings.siteName}
          </h2>
          <p className="font-serif italic text-sm text-[#35556E] max-w-xs mx-auto leading-relaxed">
            Scripture, wisdom, and reflective dialogue—a light standing steady between desert search and open sea.
          </p>
        </div>

        {/* Column 3: Contact & Stewardship */}
        <div className="md:col-span-4 md:text-right space-y-2.5 text-xs text-[#2E4D66]">
          <p className="text-[10px] uppercase tracking-[0.2em] text-[#7A6238] font-semibold pb-1">
            Correspondence
          </p>
          <p className="text-[#163B59] font-semibold">{settings.contactEmail}</p>
          <p>{settings.submissionsEmail}</p>
          <div className="pt-3 flex md:justify-end flex-wrap gap-4">
            <button type="button" onClick={() => onNavigate('about')} className="hover:text-[#163B59] underline underline-offset-4">
              About Us
            </button>
            <button type="button" onClick={() => onNavigate('contact')} className="hover:text-[#163B59] underline underline-offset-4">
              Contact
            </button>
            <button type="button" onClick={() => onNavigate('privacy')} className="hover:text-[#163B59] underline underline-offset-4">
              Privacy Policy
            </button>
            <button type="button" onClick={() => onNavigate('accessibility')} className="hover:text-[#163B59] underline underline-offset-4">
              Accessibility
            </button>
          </div>
        </div>
      </div>

      {/* Deep Ocean Blue Copyright Strip */}
      <div className="bg-[#163B59] text-[#DCE7F0] py-4 px-6 sm:px-10 border-t border-[#B69A62]/30">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px]">
          <p>Copyright © {new Date().getFullYear()} {settings.siteName}. All Rights Reserved.</p>
          <p className="text-[#A8C6DA]">{settings.bibleTranslation}</p>
        </div>
      </div>
    </footer>
  );
}
