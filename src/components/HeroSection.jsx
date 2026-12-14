import React, { useState, useRef, useEffect } from 'react';
import { navigateTo } from '../utils/navigation';


export const HeroSection = () => {
  const heroRef = useRef(null);
  const video0Ref = useRef(null);
  const video1Ref = useRef(null);

  // Transition state: which video is currently active and whether a mix crossfade is occurring
  const [activeSlot, setActiveSlot] = useState(0); // 0 or 1
  const [isCrossfading, setIsCrossfading] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isPastHero, setIsPastHero] = useState(false);
  const [isInLoot, setIsInLoot] = useState(false);

  const videoSrc = '/assets/videos/bg_video_AXOLOTL.mp4';
  const MIX_DURATION_SEC = 1.4; // Duration of mix transition in seconds

  const toggleMenu = () => {
    setIsMenuOpen((prev) => !prev);
  };

  const closeMenu = () => {
    setIsMenuOpen(false);
  };

  // Scroll detection:
  // - past hero into light sections -> nav icons turn black
  // - reaching dark loot section -> nav icons turn white again
  useEffect(() => {
    const handleScroll = () => {
      if (!heroRef.current) return;
      const heroRect = heroRef.current.getBoundingClientRect();
      // When the bottom edge of the hero section reaches the header zone (~80px from top)
      setIsPastHero(heroRect.bottom <= 80);

      // Check if viewport reached the Loot section
      const lootEl = document.getElementById('loot');
      if (lootEl) {
        const lootRect = lootEl.getBoundingClientRect();
        setIsInLoot(lootRect.top <= 80 && lootRect.bottom > 80);
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleScroll, { passive: true });
    handleScroll();

    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleScroll);
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isMenuOpen) {
        setIsMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMenuOpen]);

  useEffect(() => {
    const v0 = video0Ref.current;
    const v1 = video1Ref.current;
    if (!v0 || !v1) return;

    v0.muted = true;
    v1.muted = true;

    // Start initial playback on slot 0
    v0.play().catch((err) => console.warn("Video 0 autoplay:", err));

    let currentSlot = 0;
    let transitioning = false;
    let animationFrameId;

    const monitorLoop = () => {
      const activeVideo = currentSlot === 0 ? v0 : v1;
      const incomingVideo = currentSlot === 0 ? v1 : v0;

      if (activeVideo && activeVideo.duration && !transitioning) {
        const timeRemaining = activeVideo.duration - activeVideo.currentTime;

        // When approaching end of current play, initiate mix transition
        if (timeRemaining <= MIX_DURATION_SEC && timeRemaining > 0) {
          transitioning = true;
          setIsCrossfading(true);

          // Start incoming video from the beginning
          incomingVideo.currentTime = 0;
          incomingVideo.play().catch((err) => console.warn("Incoming video play:", err));

          // When mix transition finishes
          setTimeout(() => {
            activeVideo.pause();
            activeVideo.currentTime = 0;
            currentSlot = currentSlot === 0 ? 1 : 0;
            setActiveSlot(currentSlot);
            setIsCrossfading(false);
            transitioning = false;
          }, MIX_DURATION_SEC * 1000);
        }
      }

      animationFrameId = requestAnimationFrame(monitorLoop);
    };

    animationFrameId = requestAnimationFrame(monitorLoop);

    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, []);

  /*
    Dual-buffer crossfade logic:
    Maintains 100% total luminosity without fading to black.
  */
  const v0Style = activeSlot === 0
    ? {
        zIndex: 1,
        opacity: 1,
        transition: 'none',
      }
    : {
        zIndex: 2,
        opacity: isCrossfading ? 1 : 0,
        transition: isCrossfading ? `opacity ${MIX_DURATION_SEC}s ease-in-out` : 'none',
      };

  const v1Style = activeSlot === 1
    ? {
        zIndex: 1,
        opacity: 1,
        transition: 'none',
      }
    : {
        zIndex: 2,
        opacity: isCrossfading ? 1 : 0,
        transition: isCrossfading ? `opacity ${MIX_DURATION_SEC}s ease-in-out` : 'none',
      };

  const isDarkNav = isPastHero && !isInLoot && !isMenuOpen;

  return (
    <section
      id="hero"
      ref={heroRef}
      style={{ height: '105vh' }}
      className="relative w-full h-[105vh] min-h-[105vh] overflow-hidden bg-black select-none flex items-center justify-center"
    >
      {/* Video Buffer 0 */}
      <video
        ref={video0Ref}
        src={videoSrc}
        playsInline
        autoPlay
        muted
        className="absolute inset-0 w-full h-full object-cover brightness-[0.8] contrast-[1.05]"
        style={v0Style}
      />

      {/* Video Buffer 1 */}
      <video
        ref={video1Ref}
        src={videoSrc}
        playsInline
        muted
        className="absolute inset-0 w-full h-full object-cover brightness-[0.8] contrast-[1.05]"
        style={v1Style}
      />

      {/* Dark tint overlay to enhance contrast */}
      <div className="absolute inset-0 bg-black/25 pointer-events-none z-[3]" />

      {/* Sticky Top Navigation Bar */}
      <header className="fixed top-0 left-0 w-full z-40 pointer-events-none" style={{ willChange: 'transform', transform: 'translateZ(0)' }}>
        {/* Top Left Logo with Screen Blend Mode (turns black in second section) */}
        <div className="absolute top-6 left-6 sm:top-8 sm:left-8 pointer-events-auto">
          <img
            src="/assets/logo.png?v=2"
            alt="Axolotl Mascot Logo"
            className="w-16 sm:w-20 md:w-24 lg:w-28 h-auto select-none transition-all duration-300 hover:scale-105"
            style={{
              mixBlendMode: isDarkNav ? 'normal' : 'screen',
              filter: isDarkNav ? 'brightness(0)' : 'brightness(1)',
              transition: 'filter 0.3s ease, transform 0.3s ease',
            }}
          />
        </div>

        {/* Lifebuoy — top-right on mobile, top-center on sm+ */}
        <button
          type="button"
          onClick={toggleMenu}
          aria-expanded={isMenuOpen}
          aria-label="Toggle navigation sheet"
          className="absolute top-0 right-2 -translate-y-[38%] sm:right-auto sm:left-1/2 sm:-translate-x-1/2 sm:-translate-y-[48%] pointer-events-auto select-none focus:outline-none cursor-pointer group z-50"
        >
          <img
            src="/assets/lifebuoy.png?v=3"
            alt="Lifebuoy Menu"
            className={`w-28 sm:w-44 md:w-52 lg:w-60 max-w-none h-auto posterize-rotate ${
              isMenuOpen ? 'rotate-[360deg]' : 'rotate-0'
            }`}
          />
        </button>

        {/* Top Right Register SVG Button — desktop only (on mobile it appears below heading) */}
        <div className="absolute top-6 right-6 flex items-center gap-3 sm:top-8 sm:right-8 pointer-events-auto">
          <button type="button" onClick={() => navigateTo('#sign-in')} className="rounded-full border border-[#FDF9EC]/70 px-3 py-2 text-[10px] font-bold uppercase tracking-widest text-[#FDF9EC] transition hover:bg-[#FDF9EC] hover:text-[#07090e] sm:px-4 sm:text-xs">Sign in</button>
        <div className="hidden sm:block">
          <button
            type="button"
            aria-label="Register"
            onClick={() => navigateTo('#register')}
            className="group relative block focus:outline-none cursor-pointer transition-transform duration-200 hover:scale-105 active:scale-95"
          >
            <img
              src="/assets/reguster_button.svg"
              alt="Register"
              className="w-36 sm:w-44 md:w-52 lg:w-56 h-auto select-none"
              style={{
                filter: isDarkNav ? 'brightness(0)' : 'brightness(1)',
                transition: 'filter 0.3s ease',
              }}
            />
          </button>
        </div></div>
      </header>

      {/* Top to Bottom Sheet Panel for 4 Bold Navlinks with Posterized Stepped Slide */}
      <div
        className={`fixed inset-x-0 top-0 z-30 posterize-slide bg-[#07090e]/95 backdrop-blur-2xl border-b border-[#FDF9EC]/15 ${
          isMenuOpen ? 'translate-y-0 shadow-2xl pointer-events-auto' : '-translate-y-full pointer-events-none'
        }`}
      >
        <div className="max-w-4xl mx-auto px-6 pt-32 sm:pt-40 pb-14 flex flex-col items-center text-center">
          <nav className="flex flex-col gap-6 sm:gap-8 w-full font-malevice">
            {[
              { id: '01', title: 'Tracks', href: '#tracks' },
              { id: '02', title: 'How to Win', href: '#how-to-win' },
              { id: '03', title: 'Loot', href: '#loot' },
              { id: '04', title: 'Sponsors', href: '#sponsors' },
            ].map((item) => (
              <a
                key={item.id}
                href={item.href}
                onClick={closeMenu}
                className="group flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-4 transition-transform duration-200 hover:scale-105 active:scale-95"
              >
                <span className="font-mono text-xs sm:text-sm text-pink-400 tracking-widest font-semibold opacity-70 group-hover:opacity-100">
                  [{item.id}]
                </span>
                <span className="font-malevice font-black text-3xl sm:text-5xl md:text-6xl tracking-wider text-[#FDF9EC] group-hover:text-pink-300 transition-colors uppercase">
                  {item.title}
                </span>
              </a>
            ))}
          </nav>

          <p className="mt-10 text-[11px] font-mono uppercase tracking-widest text-[#FDF9EC]/50">
            Click lifebuoy or press ESC to close
          </p>
        </div>
      </div>

      {/* Bug-free backdrop overlay */}
      <div
        onClick={closeMenu}
        aria-hidden="true"
        className={`fixed inset-0 bg-black/60 z-20 transition-opacity duration-300 ${
          isMenuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Centered Brand Content */}
      <div className="relative z-10 flex flex-col items-center justify-center text-center px-6 pointer-events-none">
        {/* Main Heading SVG */}
        <img
          src="/assets/AXOLOTL.svg"
          alt="AXOLOTL"
          className="w-[360px] sm:w-[560px] md:w-[720px] lg:w-[860px] xl:w-[980px] max-w-[92vw] h-auto"
        />

        {/* Subtext under the main heading SVG */}
        <p
          className="font-chello text-xl sm:text-2xl md:text-3xl lg:text-4xl mt-3 sm:mt-5 tracking-wide text-[#FDF9EC]"
          style={{
            fontFamily: '"The Chello", serif',
            color: '#FDF9EC',
          }}
        >
          Build the Unbuildable
        </p>

        {/* Mobile-only: Register Fish button below subtext */}
        <div className="flex sm:hidden pointer-events-auto mt-8">
          <button
            type="button"
            aria-label="Register"
            onClick={() => navigateTo('#register')}
            className="group relative block focus:outline-none cursor-pointer transition-transform duration-200 hover:scale-105 active:scale-95"
          >
            <img
              src="/assets/reguster_button.svg"
              alt="Register"
              className="w-52 h-auto select-none"
              style={{ filter: 'brightness(1)' }}
            />
          </button>
        </div>

        {/* CTA Buttons */}
        <div className="flex flex-col sm:flex-row items-center gap-4 mt-6 sm:mt-10 pointer-events-auto">
          {/* Primary — solid (desktop only) */}
          <button
            type="button"
            onClick={() => navigateTo('#register')}
            className="hidden sm:block font-malevice font-bold tracking-widest uppercase text-sm sm:text-base px-7 py-3 bg-[#FDF9EC] text-[#07090e] hover:bg-white transition-colors duration-200 cursor-pointer select-none"
          >
            ENTER THE VOID
          </button>

          {/* Secondary — ghost outline */}
          <button
            type="button"
            onClick={() => document.getElementById('tracks')?.scrollIntoView({ behavior: 'smooth' })}
            className="font-malevice font-bold tracking-widest uppercase text-sm sm:text-base px-7 py-3 border border-[#FDF9EC]/60 text-[#FDF9EC] hover:border-[#FDF9EC] hover:text-white transition-colors duration-200 cursor-pointer select-none"
          >
            VIEW THE TRACKS
          </button>
        </div>
      </div>

      <button type="button" onClick={() => document.getElementById('tracks')?.scrollIntoView({ behavior: 'smooth' })} className="absolute bottom-8 right-6 z-20 flex flex-col items-center gap-1 text-[10px] font-bold uppercase tracking-[.18em] text-[#FDF9EC] sm:hidden"><span>Scroll</span><span className="animate-bounce text-lg">↓</span></button>
    </section>
  );
};

export default HeroSection;
