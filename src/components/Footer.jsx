import React, { useState, useEffect } from 'react';

/* ── Preloader ── */
const Preloader = () => (
  <section className="w-full min-h-[40vh] flex items-center justify-center bg-[#F9F7EB]">
    <div className="w-8 h-8 border-2 border-[#07090e]/15 border-t-[#07090e] rounded-full animate-spin" />
  </section>
);

const NAV_LINKS = [
  { label: 'Tracks', href: '#tracks' },
  { label: 'How to Win', href: '#how-to-win' },
  { label: 'Loot', href: '#loot' },
  { label: 'Sponsors', href: '#sponsors' },
];

const TRACK_LINKS = [
  { label: 'Track 01: Game Jam', href: '#tracks' },
  { label: 'Track 02: Web Dev', href: '#tracks' },
  { label: 'Rules & Criteria', href: '#how-to-win' },
  { label: 'Loot & Prizes', href: '#loot' },
];

const SOCIAL_LINKS = [
  { label: 'Discord', href: 'https://discord.gg', external: true },
  { label: 'Twitter / X', href: 'https://twitter.com', external: true },
  { label: 'GitHub', href: 'https://github.com', external: true },
  { label: 'Devpost', href: 'https://devpost.com', external: true },
];

const Footer = () => {
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const t = setTimeout(() => setLoading(false), 200);
    return () => clearTimeout(t);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (loading) return <Preloader />;

  return (
    <footer
      id="footer"
      className="relative w-full overflow-hidden select-none"
      style={{ backgroundColor: '#F9F7EB' }}
    >
      {/* ── Top Border Accent ── */}
      <div className="w-full border-t border-[#07090e]/10" />

      {/* ── Main Content Container ── */}
      <div className="max-w-7xl mx-auto px-6 sm:px-10 pt-16 sm:pt-24 pb-8 sm:pb-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">

          {/* Left Column: Brand & Tagline (5 cols) */}
          <div className="lg:col-span-5 flex flex-col items-start">
            {/* Badge pill */}
            <div className="inline-flex items-center w-fit px-4 py-1.5 rounded-full bg-[#07090e] border border-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_2px_8px_-2px_rgba(7,9,14,0.15)] mb-6 select-none">
              <span className="font-space font-medium text-xs sm:text-sm tracking-wide text-[#F9F7EB]">
                axolotl 2026 • see you in the deep
              </span>
            </div>

            {/* Wordmark */}
            <div className="mb-5">
              <img
                src="/assets/AXOLOTL.svg"
                alt="AXOLOTL"
                className="h-10 sm:h-12 md:h-14 w-auto select-none"
                style={{ filter: 'brightness(0)' }}
              />
            </div>

            {/* Description */}
            <p className="text-[#07090e]/60 font-space text-sm sm:text-base leading-relaxed max-w-sm mb-6">
              The premier hackathon &amp; game jam. Dive into the deep end, build something unforgettable, and claim your loot.
            </p>

            {/* Matching Pill CTA Button */}
            <a
              href="#register"
              className="px-7 py-3 rounded-full bg-[#07090e] text-[#F9F7EB] font-space font-semibold text-xs sm:text-sm tracking-wide hover:bg-[#C6E63C] hover:text-[#07090e] hover:scale-105 active:scale-95 transition-all duration-200 cursor-pointer shadow-md select-none inline-flex items-center gap-2"
            >
              Register for AXOLOTL +
            </a>
          </div>

          {/* Right Column: Navigation Links (7 cols) */}
          <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-8 sm:gap-10">

            {/* Col 1: Explore */}
            <div>
              <h4 className="font-malevice font-black text-xs sm:text-sm tracking-widest uppercase text-[#07090e] mb-4">
                Explore
              </h4>
              <ul className="space-y-2.5 font-space text-xs sm:text-sm text-[#07090e]/65">
                {NAV_LINKS.map((link) => (
                  <li key={link.label}>
                    <a
                      href={link.href}
                      className="hover:text-[#07090e] hover:underline underline-offset-4 transition-colors"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            {/* Col 2: Tracks */}
            <div>
              <h4 className="font-malevice font-black text-xs sm:text-sm tracking-widest uppercase text-[#07090e] mb-4">
                Tracks
              </h4>
              <ul className="space-y-2.5 font-space text-xs sm:text-sm text-[#07090e]/65">
                {TRACK_LINKS.map((link) => (
                  <li key={link.label}>
                    <a
                      href={link.href}
                      className="hover:text-[#07090e] hover:underline underline-offset-4 transition-colors"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            {/* Col 3: Community */}
            <div className="col-span-2 sm:col-span-1">
              <h4 className="font-malevice font-black text-xs sm:text-sm tracking-widest uppercase text-[#07090e] mb-4">
                Community
              </h4>
              <ul className="space-y-2.5 font-space text-xs sm:text-sm text-[#07090e]/65">
                {SOCIAL_LINKS.map((link) => (
                  <li key={link.label}>
                    <a
                      href={link.href}
                      target={link.external ? '_blank' : undefined}
                      rel={link.external ? 'noopener noreferrer' : undefined}
                      className="inline-flex items-center gap-1.5 hover:text-[#07090e] hover:underline underline-offset-4 transition-colors"
                    >
                      <span>{link.label}</span>
                      <span className="text-[10px] opacity-40">↗</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>

          </div>

        </div>

        {/* ── Sub-bar: Copyright & Scroll to Top ── */}
        <div className="mt-14 sm:mt-20 pt-8 border-t border-[#07090e]/10 flex flex-col sm:flex-row items-center justify-between gap-4 font-space text-xs text-[#07090e]/50">
          <p>© {new Date().getFullYear()} AXOLOTL. All rights reserved.</p>

          <button
            type="button"
            onClick={scrollToTop}
            className="group inline-flex items-center gap-2 hover:text-[#07090e] transition-colors cursor-pointer"
          >
            <span>Back to surface</span>
            <span className="group-hover:-translate-y-0.5 transition-transform duration-200">↑</span>
          </button>
        </div>
      </div>

      {/* ── Complete Below: Animated Stylized Layered Ocean Wave Border ── */}
      <div className="relative w-full overflow-hidden leading-none select-none pointer-events-none mt-8 sm:mt-12">
        {/* Layered wave stage */}
        <div className="relative w-full h-[140px] sm:h-[220px] md:h-[280px] lg:h-[340px] overflow-hidden">
          {/* Back wave layer (ambient parallax motion with soft opacity) */}
          <div className="absolute inset-x-[-8%] bottom-0 w-[116%] h-full opacity-50 animate-wave-back">
            <img
              src="/assets/Stylized Layered Ocean Wave Border.png"
              alt="Ocean Wave Border Back"
              className="w-full h-full object-cover object-bottom block"
            />
          </div>

          {/* Front wave layer (main foreground wave) */}
          <div className="absolute inset-x-[-6%] bottom-0 w-[112%] h-full animate-wave-front">
            <img
              src="/assets/Stylized Layered Ocean Wave Border.png"
              alt="Ocean Wave Border"
              className="w-full h-full object-cover object-bottom block"
            />
          </div>
        </div>

        {/* Deep ocean base strip extending flush to the bottom */}
        <div className="w-full h-5 sm:h-8 md:h-12 bg-[#0570A4] -mt-[1px]" />
      </div>
    </footer>
  );
};

export default Footer;
