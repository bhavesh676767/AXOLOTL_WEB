import React, { useState, useEffect } from 'react';

/* ── Preloader ── */
const Preloader = () => (
  <section className="w-full min-h-[60vh] flex items-center justify-center bg-[#F9F7EB]">
    <div className="w-8 h-8 border-2 border-[#07090e]/15 border-t-[#07090e] rounded-full animate-spin" />
  </section>
);

/* ── 4 Minimal, Bold & Cute Partner Slots ── */
const SPONSOR_SLOTS = [
  { id: 'slot-1', title: 'To Be Announced' },
  { id: 'slot-2', title: 'To Be Announced' },
  { id: 'slot-3', title: 'To Be Announced' },
  { id: 'slot-4', title: 'To Be Announced' },
];

const SponsorsSection = () => {
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const t = setTimeout(() => setLoading(false), 250);
    return () => clearTimeout(t);
  }, []);

  if (loading) return <Preloader />;

  return (
    <section
      id="sponsors"
      className="relative w-full overflow-hidden select-none"
      style={{ backgroundColor: '#F9F7EB' }}
    >
      <div className="max-w-7xl mx-auto px-6 sm:px-10 pt-24 sm:pt-32 pb-24 sm:pb-32">

        {/* ── Header ── */}
        <div className="max-w-3xl mb-12 sm:mb-16">
          {/* Sub-badge pill */}
          <div className="inline-flex items-center w-fit px-4 py-1.5 rounded-full bg-[#07090e] border border-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_2px_8px_-2px_rgba(7,9,14,0.15)] mb-6 select-none">
            <span className="font-space font-medium text-xs sm:text-sm tracking-wide text-[#F9F7EB]">
              Powered by our education &amp; up-skilling partners
            </span>
          </div>

          {/* Main Title */}
          <h2 className="font-malevice font-black text-[clamp(2.8rem,7vw,5.5rem)] leading-[0.94] tracking-tight text-[#07090e]">
            Backed By Builders.
          </h2>

          {/* Description */}
          <p className="mt-5 text-[#07090e]/60 text-base sm:text-lg leading-relaxed font-light">
            Connect directly with top-tier engineering bootcamps, global study-abroad tracks, and advanced tech mentors looking to fuel your journey to the stratosphere.
          </p>
        </div>

        {/* ── 4 Minimal Slots with Mario Mystery Block ── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6">
          {SPONSOR_SLOTS.map((slot) => (
            <div
              key={slot.id}
              className="
                relative
                bg-[#ECE8DB]
                border border-[#07090e]/[0.08]
                rounded-[2rem] sm:rounded-[2.25rem]
                p-8 sm:p-10
                flex flex-col items-center text-center justify-center
                min-h-[280px] sm:min-h-[310px]
              "
            >
              {/* Center: Mario Mystery Question Box */}
              <div className="mb-5 flex items-center justify-center">
                <div className="mario-question-box">
                  <button name="checkbox" type="button" aria-label="Mystery Block"></button>
                  <span></span>
                  <span></span>
                  <span></span>
                  <span></span>
                </div>
              </div>

              {/* Title */}
              <h3 className="font-malevice font-black text-2xl sm:text-[1.75rem] text-[#07090e] tracking-tight uppercase leading-tight">
                {slot.title}
              </h3>
            </div>
          ))}
        </div>

        {/* ── Bottom CTA ── */}
        <div className="mt-14 sm:mt-18 flex justify-center">
          <button
            type="button"
            className="px-8 py-3.5 rounded-full bg-[#07090e] text-[#F9F7EB] font-space font-semibold text-xs sm:text-sm tracking-wide hover:bg-[#C6E63C] hover:text-[#07090e] hover:scale-105 active:scale-95 transition-all duration-200 cursor-pointer shadow-md select-none"
          >
            Become a Partner +
          </button>
        </div>

      </div>
    </section>
  );
};

export default SponsorsSection;
