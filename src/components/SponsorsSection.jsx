import React from 'react';

/* ── 4 Minimal, Bold & Cute Partner Slots ── */
const SPONSOR_SLOTS = [
  { id: 'slot-1', title: 'To Be Announced' },
  { id: 'slot-2', title: 'To Be Announced' },
  { id: 'slot-3', title: 'To Be Announced' },
  { id: 'slot-4', title: 'To Be Announced' },
];

const SponsorsSection = () => {
  return (
    <section
      id="sponsors"
      className="landing-content-section relative w-full overflow-hidden select-none"
      style={{ backgroundColor: '#F9F7EB' }}
    >
      <div className="max-w-7xl mx-auto px-6 sm:px-10 pt-24 sm:pt-32 pb-24 sm:pb-32">

        {/* ── Header ── */}
        <div className="max-w-3xl mb-12 sm:mb-16">
          {/* Sub-badge pill */}
          <div className="landing-section-eyebrow mb-6">
            <span>
              Powered by our education &amp; up-skilling partners
            </span>
          </div>

          {/* Main Title */}
          <h2 className="landing-section-title !mt-0 text-[#07090e]">
            Backed By Builders.
          </h2>

          {/* Description */}
          <p className="landing-section-copy text-[#07090e]/60">
            Connect directly with top-tier engineering bootcamps, global study-abroad tracks, and advanced tech mentors looking to fuel your journey to the stratosphere.
          </p>
        </div>

        {/* ── 4 Minimal Slots with Mario Mystery Block ── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
          {SPONSOR_SLOTS.map((slot) => (
            <div
              key={slot.id}
              className="
                relative
                bg-[#ECE8DB]
                border border-[#07090e]/[0.08]
                rounded-[1.25rem] sm:rounded-[2.25rem]
                p-3 sm:p-10
                flex flex-col items-center text-center justify-center
                min-h-[190px] sm:min-h-[310px]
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
              <h3 className="landing-card-title text-[#07090e] uppercase">
                {slot.title}
              </h3>
            </div>
          ))}
        </div>

      </div>
    </section>
  );
};

export default SponsorsSection;
