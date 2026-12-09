import React, { useState, useEffect, useRef } from 'react';
import DitherTransition from './DitherTransition';


/* ── Step Data ── */
const STEPS = [
  {
    index: 0,
    number: '01',
    title: 'Find the Problem',
    description:
      'Identify a real-world problem, understand the people affected, and define an idea worth solving.',
    image: '/assets/steps/identify.jpg',
  },
  {
    index: 1,
    number: '02',
    title: 'Build Your Solution',
    description:
      'Turn your idea into a working prototype. Focus on functionality, creativity, and solving the core problem.',
    image: '/assets/steps/build.jpg',
  },
  {
    index: 2,
    number: '03',
    title: 'Pitch to Win',
    description:
      'Demonstrate your solution, explain its impact, and convince the judges why your project deserves to win.',
    image: '/assets/steps/pitch.jpg',
  },
];

/* ── Preloader ── */
const Preloader = () => (
  <section className="w-full min-h-[60vh] flex items-center justify-center bg-[#F9F7EB]">
    <div className="w-8 h-8 border-2 border-[#07090e]/15 border-t-[#07090e] rounded-full animate-spin" />
  </section>
);

/* ══════════════════════════════════════════════════════
   HowToWinSection
   ══════════════════════════════════════════════════════ */
const HowToWinSection = () => {
  const [loading, setLoading] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(null);

  const containerRef = useRef(null);

  useEffect(() => {
    const t = setTimeout(() => setLoading(false), 350);
    return () => clearTimeout(t);
  }, []);

  // Click outside to unlock
  useEffect(() => {
    const handlePointerDownOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setSelectedIndex(null);
      }
    };
    document.addEventListener('pointerdown', handlePointerDownOutside);
    return () => document.removeEventListener('pointerdown', handlePointerDownOutside);
  }, []);

  // Auto-cycle forward through steps
  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (selectedIndex !== null || isHovered || prefersReducedMotion) return;

    const interval = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % STEPS.length);
    }, 3200);

    return () => clearInterval(interval);
  }, [selectedIndex, isHovered]);

  const handleCardClick = (index) => {
    if (selectedIndex === index) {
      setSelectedIndex(null);
    } else {
      setSelectedIndex(index);
      setActiveIndex(index);
    }
  };

  if (loading) return <Preloader />;

  const currentActive = selectedIndex !== null ? selectedIndex : activeIndex;

  return (
    <section
      id="how-to-win"
      className="relative w-full overflow-hidden select-none"
      style={{ backgroundColor: '#F9F7EB' }}
    >
      {/* ── Header ── */}
      <div className="max-w-7xl mx-auto px-6 sm:px-10 pt-28 sm:pt-36 pb-10">
        <h2 className="font-malevice font-black text-[clamp(3.2rem,8.5vw,7.5rem)] leading-[0.92] tracking-tight text-[#07090e]">
          HOW TO WIN
        </h2>
        <h2 className="font-malevice font-black text-[clamp(3.2rem,8.5vw,7.5rem)] leading-[0.92] tracking-tight text-[#07090e]/15 mt-1">
          THE HACKATHON
        </h2>
      </div>

      {/* ── 3 Expandable Cards Row ── */}
      <div className="max-w-7xl mx-auto px-6 sm:px-10 pb-28 sm:pb-36">
        <div
          ref={containerRef}
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
          className="flex flex-col lg:flex-row gap-4 sm:gap-5 w-full items-stretch"
        >
          {STEPS.map((step) => {
            const isActive = currentActive === step.index;
            const isSelected = selectedIndex === step.index;

            let desktopFlexClass = 'lg:flex-[1]';
            if (isSelected) desktopFlexClass = 'lg:flex-[3.4]';
            else if (isActive) desktopFlexClass = 'lg:flex-[2.7]';

            const mobileHeightClass = isActive ? 'h-[460px] sm:h-[500px]' : 'h-24 sm:h-28';

            return (
              <div
                key={step.number}
                onClick={() => handleCardClick(step.index)}
                role="button"
                tabIndex={0}
                aria-expanded={isActive}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleCardClick(step.index);
                  }
                }}
                className={`
                  relative overflow-hidden cursor-pointer
                  rounded-[1.75rem] sm:rounded-[2rem]
                  border border-black/[0.08] shadow-sm
                  transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]
                  lg:h-[580px] ${mobileHeightClass} ${desktopFlexClass}
                  group focus:outline-none focus:ring-2 focus:ring-[#07090e]/30
                `}
              >
                {/* Background Image */}
                <div className="absolute inset-0 w-full h-full overflow-hidden bg-[#07090e]">
                  <img
                    src={step.image}
                    alt={step.title}
                    className={`
                      w-full h-full object-cover object-center
                      transition-all duration-1000 ease-out
                      ${
                        isActive
                          ? 'scale-105 opacity-100 brightness-[0.88]'
                          : 'scale-100 opacity-40 brightness-[0.5] filter grayscale-[40%]'
                      }
                    `}
                  />
                </div>

                {/* Gradient Overlay */}
                <div
                  className={`
                    absolute inset-0 transition-opacity duration-700 pointer-events-none
                    ${
                      isActive
                        ? 'bg-gradient-to-t from-black/95 via-black/45 to-black/20 opacity-100'
                        : 'bg-black/60 group-hover:bg-black/50 opacity-100'
                    }
                  `}
                />

                {/* Rim highlight */}
                <div className="absolute inset-0 rounded-[1.75rem] sm:rounded-[2rem] border border-white/10 pointer-events-none" />

                {/* ── Active Card Content ── */}
                <div
                  className={`
                    absolute inset-0 p-6 sm:p-8 lg:p-9 flex flex-col justify-between
                    ${
                      isActive
                        ? 'opacity-100 z-10 transition-opacity duration-500 delay-150'
                        : 'opacity-0 pointer-events-none transition-opacity duration-200'
                    }
                  `}
                >
                  {/* Top: Lock icon only when selected */}
                  <div className="flex items-center justify-end w-full">
                    {isSelected && (
                      <svg
                        width="38"
                        height="38"
                        viewBox="0 0 24 24"
                        fill="none"
                        aria-label="Locked"
                        role="img"
                      >
                        {/* Shackle */}
                        <path
                          d="M8 10V7a4 4 0 1 1 8 0v3"
                          stroke="white"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        {/* Body */}
                        <rect
                          x="5"
                          y="10"
                          width="14"
                          height="11"
                          rx="2.5"
                          fill="white"
                          fillOpacity="0.15"
                          stroke="white"
                          strokeWidth="2"
                        />
                        {/* Keyhole dot */}
                        <circle cx="12" cy="15.5" r="1.5" fill="white" />
                      </svg>
                    )}
                  </div>

                  {/* Bottom: Title + Description */}
                  <div className="mt-auto">
                    <h3 className="font-malevice font-black text-[clamp(2.6rem,5vw,3.8rem)] leading-[0.95] tracking-tight text-[#F9F7EB]">
                      {step.title}
                    </h3>

                    <p className="mt-3 text-[14px] sm:text-[15px] text-[#F9F7EB]/80 leading-relaxed font-light max-w-xl">
                      {step.description}
                    </p>
                  </div>
                </div>

                {/* ── Inactive (Collapsed) Card Content ── */}
                <div
                  className={`
                    absolute inset-0 p-5 sm:p-7 flex flex-row lg:flex-col justify-between items-center lg:items-start
                    ${
                      !isActive
                        ? 'opacity-100 z-10 transition-opacity duration-500 delay-150'
                        : 'opacity-0 pointer-events-none transition-opacity duration-200'
                    }
                  `}
                >
                  {/* Desktop: vertical title */}
                  <div className="hidden lg:flex flex-col items-start my-auto gap-2">
                    <span className="font-malevice font-bold text-xl text-white/80 leading-tight">
                      {step.title}
                    </span>
                  </div>

                  {/* Mobile: title + arrow */}
                  <div className="flex items-center gap-3 lg:hidden">
                    <span className="font-malevice font-bold text-base text-white/80">
                      {step.title}
                    </span>
                  </div>

                  {/* Arrow button */}
                  <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white/60 group-hover:bg-white/25 group-hover:text-white transition-colors">
                    <svg
                      width="12"
                      height="12"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M7 17L17 7M17 7H7M17 7V17" />
                    </svg>
                  </div>
                </div>

                {/* Giant watermark number */}
                {!isActive && (
                  <span
                    className="absolute -right-3 -bottom-6 font-malevice font-black text-[7rem] sm:text-[9rem] leading-none select-none pointer-events-none text-white/[0.06]"
                    aria-hidden="true"
                  >
                    {step.number}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {/* ── 3 Minimal Loop Indicator Bars ── */}
        <div className="flex items-center justify-center gap-2.5 sm:gap-3.5 mt-8 sm:mt-12">
          {STEPS.map((step) => {
            const isActive = currentActive === step.index;
            return (
              <button
                key={step.index}
                type="button"
                onClick={() => handleCardClick(step.index)}
                aria-label={`Jump to step ${step.number}: ${step.title}`}
                className="group relative h-1 sm:h-1.5 w-14 sm:w-20 md:w-24 rounded-full overflow-hidden bg-[#07090e]/15 hover:bg-[#07090e]/30 transition-colors cursor-pointer select-none"
              >
                {isActive ? (
                  <div
                    key={`bar-${step.index}-${currentActive}`}
                    className="h-full bg-[#07090e] rounded-full"
                    style={{
                      animation:
                        !isHovered && selectedIndex === null
                          ? 'howToWinLoop 3.2s linear forwards'
                          : 'none',
                      width: !isHovered && selectedIndex === null ? 'auto' : '100%',
                    }}
                  />
                ) : (
                  <div className="h-full w-0 bg-[#07090e] rounded-full" />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default HowToWinSection;
