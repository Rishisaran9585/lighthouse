import React from 'react';
import { ArrowRight } from 'lucide-react';
import { AppRoute } from '../data/lighthouseData';
import { usePlatform } from '../context/PlatformContext';
import { BrandWordmark } from './BrandWordmark';

interface SiteFooterProps {
  onNavigate: (route: AppRoute, param?: string) => void;
}

export function SiteFooter({ onNavigate }: SiteFooterProps) {
  const { settings, categories } = usePlatform();

  return (
    <footer className="w-full bg-[#E9E0CE] lk-vintage-grain text-[#163B59] border-t border-[#B69A62]/55">
      {/* Classical limestone fluted architectural frieze */}
      <div className="h-2.5 w-full limestone-fluted-rule border-b border-[#B69A62]/45" aria-hidden="true" />

      <div className="w-full px-5 sm:px-8 md:px-10 lg:px-14 xl:px-20 py-14 lg:py-16 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
        {/* Column 1: Navigation & Resources */}
        <div className="lg:col-span-4 grid grid-cols-2 gap-8 text-xs text-[#2E4D66]">
          <div className="space-y-3">
            <p className="font-engraved text-[11px] uppercase tracking-[0.2em] text-[#7A6238] font-semibold pb-1.5 border-b border-[#B69A62]/45">
              Publications
            </p>
            <ul className="space-y-2.5">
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
                <button type="button" onClick={() => onNavigate('gallery')} className="hover:text-[#163B59] hover:underline underline-offset-4 transition-colors">
                  Gallery
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('communities')} className="hover:text-[#163B59] hover:underline underline-offset-4 transition-colors">
                  Communities
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <p className="font-engraved text-[11px] uppercase tracking-[0.2em] text-[#7A6238] font-semibold pb-1.5 border-b border-[#B69A62]/45">
              Categories
            </p>
            <ul className="space-y-2.5">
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

        {/* Column 2: Centered Heritage Colophon Folio Box */}
        <div className="md:col-span-2 lg:col-span-5 lg:order-2 order-first md:order-last">
          <div className="relative bg-[#FBF9F4]/85 border border-[#B69A62]/65 ring-1 ring-inset ring-[#B69A62]/25 rounded-2xl px-6 sm:px-8 py-8 text-center space-y-3.5 shadow-[0_14px_38px_rgba(22,59,89,0.07)]">
            <div className="pointer-events-none absolute inset-2 rounded-xl border border-[#D8C19B]/40" aria-hidden="true" />
            <p className="font-engraved text-[10px] sm:text-[11px] uppercase tracking-[0.22em] text-[#7A6238] font-semibold">
              {settings.tagline}
            </p>
            <h2 className="text-[clamp(1.65rem,2.6vw,2.35rem)] leading-none text-[#163B59] py-0.5 max-w-full overflow-hidden">
              <BrandWordmark />
            </h2>
            <div className="flex items-center justify-center gap-3 text-[#B69A62]" aria-hidden="true">
              <span className="w-12 h-px bg-[#B69A62]/75" />
              <span className="text-[10px]">◆</span>
              <span className="w-12 h-px bg-[#B69A62]/75" />
            </div>
            <p className="font-serif italic text-sm sm:text-[15px] text-[#35556E] max-w-sm mx-auto leading-relaxed">
              Scripture, wisdom, and reflective dialogue—a light standing steady between desert search and open sea.
            </p>
          </div>
        </div>

        {/* Column 3: Contact & Stewardship */}
        <div className="lg:col-span-3 lg:order-3 md:text-right space-y-3 text-xs text-[#2E4D66]">
          <p className="font-engraved text-[11px] uppercase tracking-[0.2em] text-[#7A6238] font-semibold pb-1.5 border-b border-[#B69A62]/45 md:inline-block">
            Correspondence
          </p>
          <p className="text-[#163B59] font-semibold">{settings.contactEmail}</p>
          <p>{settings.submissionsEmail}</p>
          <div className="pt-2 flex md:justify-end">
            <button
              type="button"
              onClick={() => onNavigate('contact')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#163B59] text-white text-xs font-semibold hover:bg-[#1E4D73] ring-1 ring-inset ring-white/15 transition-colors shadow-sm"
            >
              <span>Write to Us</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="pt-2 flex md:justify-end flex-wrap gap-3.5">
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

      {/* Full-Width Deep Ocean Blue Copyright Strip */}
      <div className="w-full bg-[#163B59] text-[#DCE7F0] py-4 px-6 sm:px-10 lg:px-14 xl:px-20 border-t border-[#B69A62]/55">
        <div className="w-full flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px]">
          <p>
            Copyright © {new Date().getFullYear()}{' '}
            <BrandWordmark className="text-sm text-[#E9E0CE]" />. All Rights Reserved.
          </p>
          <p className="text-[#A8C6DA]">{settings.bibleTranslation}</p>
        </div>
      </div>
    </footer>
  );
}
