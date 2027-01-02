import React, { useState, useRef, useEffect } from 'react';
import { navigateTo } from '../utils/navigation';
import { House, LogOut } from 'lucide-react';


export const HeroSection = ({ user, onSignOut }) => {
  const heroRef = useRef(null);
  const heroVideoRef = useRef(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isPastHero, setIsPastHero] = useState(false);
  const [isInLoot, setIsInLoot] = useState(false);
  const [scrollCueOpacity, setScrollCueOpacity] = useState(1);
  const [signInFill, setSignInFill] = useState(0);
  const [isMemberMenuOpen, setIsMemberMenuOpen] = useState(false);
  const [memberMenuError, setMemberMenuError] = useState('');

  const videoSrc = '/assets/videos/bg_video_AXOLOTL.mp4';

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
    let frame = 0;
    const updateScroll = () => {
      if (!heroRef.current) return;
      const nextCueOpacity = Math.max(0, 1 - window.scrollY / 150);
      setScrollCueOpacity((currentOpacity) => (
        nextCueOpacity === 0 || Math.abs(currentOpacity - nextCueOpacity) > 0.015
          ? nextCueOpacity
          : currentOpacity
      ));
      const nextSignInFill = Math.min(1, window.scrollY / Math.max(1, window.innerHeight * 0.18));
      setSignInFill((currentFill) => (
        nextSignInFill === 1 || Math.abs(currentFill - nextSignInFill) > 0.015
          ? nextSignInFill
          : currentFill
      ));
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

    const handleScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => { frame = 0; updateScroll(); });
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleScroll, { passive: true });
    updateScroll();

    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleScroll);
      if (frame) window.cancelAnimationFrame(frame);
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
    const video = heroVideoRef.current;
    if (!video) return;

    const resumeVideo = () => {
      if (document.hidden) video.pause();
      else video.play().catch(() => {});
    };

    video.muted = true;
    video.play().catch(() => {});
    document.addEventListener('visibilitychange', resumeVideo);
    window.addEventListener('focus', resumeVideo);

    return () => {
      document.removeEventListener('visibilitychange', resumeVideo);
      window.removeEventListener('focus', resumeVideo);
    };
  }, []);

  const isDarkNav = isPastHero && !isInLoot && !isMenuOpen;
  const signInSurface = isDarkNav ? '#07090e' : '#FDF9EC';
  const signInForeground = isDarkNav ? '#FDF9EC' : '#07090e';
  const signInOutline = isDarkNav ? '#07090e' : '#FDF9EC';

  const leaveAccount = async () => {
    setMemberMenuError('');
    const result = await onSignOut();
    if (result.error) setMemberMenuError(result.error);
  };

  return (
    <section
      id="hero"
      ref={heroRef}
      style={{ height: '105vh' }}
      className="relative w-full h-[105vh] min-h-[105vh] overflow-hidden bg-[#061d47] select-none flex items-center justify-center"
    >
      {/* Native looping avoids the black-frame race from manual video swapping. */}
      <video
        ref={heroVideoRef}
        src={videoSrc}
        playsInline
        autoPlay
        muted
        loop
        preload="auto"
        className="absolute inset-0 w-full h-full object-cover brightness-[0.8] contrast-[1.05]"
      />

      {/* Dark tint overlay to enhance contrast */}
      <div className="absolute inset-0 bg-black/25 pointer-events-none z-[3]" />

      {/* Sticky Top Navigation Bar */}
      <header className="fixed top-0 left-0 w-full z-40 pointer-events-none">
        {/* Top Left Logo with Screen Blend Mode (turns black in second section) */}
        <div className="absolute top-9 left-6 sm:top-8 sm:left-8 lg:top-10 lg:left-11 pointer-events-auto">
          <img
            src="/assets/logo.png?v=2"
            alt="Axolotl Mascot Logo"
            className="w-20 md:w-24 lg:w-36 h-auto select-none transition-all duration-300 hover:scale-105"
            style={{
              mixBlendMode: isDarkNav ? 'normal' : 'screen',
              filter: isDarkNav ? 'brightness(0)' : 'brightness(1)',
              transition: 'filter 0.3s ease, transform 0.3s ease',
            }}
          />
        </div>

        {/* Lifebuoy / menu control */}
        <button
          type="button"
          onClick={toggleMenu}
          aria-expanded={isMenuOpen}
          aria-label="Toggle navigation sheet"
          className={`absolute -top-7 -right-6 pointer-events-auto select-none focus:outline-none cursor-pointer group z-50 sm:-top-10 sm:right-6 lg:-top-[5.5rem] ${user ? 'lg:left-1/2 lg:right-auto lg:-translate-x-1/2' : 'lg:-right-3'}`}
        >
          <img
            src="/assets/lifebuoy.png?v=3"
            alt="Lifebuoy Menu"
            className={`w-[clamp(7.5rem,32vw,9rem)] sm:w-36 md:w-40 lg:w-44 max-w-none h-auto posterize-rotate ${
              isMenuOpen ? 'rotate-[360deg]' : 'rotate-0'
            }`}
          />
        </button>

        <div className={`absolute top-11 left-1/2 -translate-x-1/2 pointer-events-auto sm:top-8 lg:top-[42px] ${user ? 'lg:left-auto lg:right-11 lg:translate-x-0' : ''}`}>
          <button
            type="button"
            onClick={() => navigateTo(user ? '#projects' : '#sign-in')}
            aria-label={user ? 'Open dashboard' : 'Sign in'}
            className="group relative flex min-h-11 min-w-11 items-center justify-center overflow-hidden rounded-full border px-3 py-2.5 text-xs font-bold uppercase tracking-widest transition-[border-color,color,transform] duration-300 hover:scale-105 sm:px-3 sm:py-2 lg:px-4 lg:py-3"
            style={{
              borderColor: signInOutline,
              color: signInFill > 0.45 ? signInForeground : signInOutline,
            }}
          >
            <span
              aria-hidden="true"
              className="absolute inset-0 origin-left transition-[transform,background-color] duration-150 ease-out"
              style={{ backgroundColor: signInSurface, transform: `scaleX(${signInFill})` }}
            />
            <span className="relative">{user ? <House aria-hidden="true" className="h-4 w-4" /> : 'Sign in'}</span>
          </button>
        </div>
      </header>

      {/* Top to Bottom Sheet Panel with Posterized Stepped Slide */}
      <div
        className={`fixed inset-x-0 top-0 z-30 max-h-[100dvh] overflow-y-auto posterize-slide bg-[#07090e]/95 backdrop-blur-2xl border-b border-[#FDF9EC]/15 ${
          isMenuOpen ? 'translate-y-0 shadow-2xl pointer-events-auto' : '-translate-y-full pointer-events-none'
        }`}
      >
        <div className="max-w-4xl mx-auto px-6 pt-32 sm:pt-40 pb-14 flex flex-col items-center text-center">
          <nav className="flex flex-col gap-6 sm:gap-8 w-full font-malevice">
            {[
              { id: '01', title: 'Tracks', href: '#tracks' },
              { id: '02', title: 'Venue', href: '#venue' },
              { id: '03', title: 'How to Win', href: '#how-to-win' },
              { id: '04', title: 'Loot', href: '#loot' },
              { id: '05', title: 'Sponsors', href: '#sponsors' },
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
      <div className="relative z-10 flex w-full -translate-y-[5vh] flex-col items-center justify-center px-6 text-center pointer-events-none lg:translate-y-[1.5vh]">
        <p className="mb-9 rounded-full border border-[#FDF9EC]/70 px-3 py-2.5 font-space text-xs font-bold uppercase leading-none tracking-[.22em] text-[#FDF9EC] sm:px-3 sm:py-2 lg:mb-10 lg:py-3 lg:text-base">
          48-hour game jam
        </p>
        <h1 className="max-w-[94vw] font-chello text-[23vw] leading-[.7] tracking-[-.07em] text-[#FDF9EC] sm:text-[clamp(5.75rem,18vw,14rem)]">
          AXOLOTL
        </h1>

        {/* Subtext under the main heading SVG */}
        <p
          className="mt-1 font-chello text-[clamp(1.3rem,5.4vw,1.65rem)] tracking-wide text-[#FDF9EC] sm:-mt-2 sm:text-[clamp(1.15rem,2.4vw,2.35rem)]"
          style={{
            fontFamily: '"The Chello", serif',
            color: '#FDF9EC',
          }}
        >
          Build the Unbuildable
        </p>

        <div className="mt-5 pointer-events-auto sm:mt-4 lg:mt-5">
          {user ? (
            <div className="group relative inline-block">
              <div className={`absolute bottom-full left-1/2 z-20 flex -translate-x-1/2 gap-2 rounded-2xl border border-white/25 bg-[#fffdf7] p-2 shadow-2xl transition-all duration-200 ${isMemberMenuOpen ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-2 opacity-0'} group-hover:pointer-events-auto group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:translate-y-0 group-focus-within:opacity-100`}>
                <button type="button" onClick={() => navigateTo('#projects')} aria-label="Open dashboard" title="Dashboard" className="rounded-xl bg-[#e7f1ec] p-3 text-[#0b5e62] transition hover:bg-[#cde5dc]"><House className="h-5 w-5" /></button>
                <button type="button" onClick={leaveAccount} aria-label="Log out" title="Log out" className="rounded-xl bg-[#f1eeee] p-3 text-[#493c3c] transition hover:bg-[#e8d8d8]"><LogOut className="h-5 w-5" /></button>
              </div>
              <button type="button" aria-label="Account options" aria-expanded={isMemberMenuOpen} onClick={() => setIsMemberMenuOpen((open) => !open)} className="relative inline-block cursor-pointer rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
                <img src="/assets/reguster_button.svg" alt="" className="h-auto w-[clamp(13rem,60vw,19rem)] select-none grayscale opacity-60 sm:w-[clamp(10rem,22vw,18rem)]" />
              </button>
              {memberMenuError && <p role="alert" className="absolute left-1/2 top-full mt-2 w-max max-w-[18rem] -translate-x-1/2 rounded-lg bg-white px-3 py-2 text-xs font-semibold text-red-700">{memberMenuError}</p>}
            </div>
          ) : (
            <button type="button" aria-label="Register" onClick={() => navigateTo('#register')} className="register-game-glare group relative inline-block cursor-pointer transition-transform duration-200 hover:scale-105 active:scale-95">
              <img src="/assets/reguster_button.svg" alt="Register" className="h-auto w-[clamp(13rem,60vw,19rem)] select-none sm:w-[clamp(10rem,22vw,18rem)]" />
            </button>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={() => document.getElementById('tracks')?.scrollIntoView({ behavior: 'smooth' })}
        aria-label="Scroll to tracks"
        className="hero-scroll-cue absolute bottom-[calc(2rem+3.5vh)] left-1/2 z-20 flex flex-col items-center gap-1 text-xs font-bold uppercase tracking-[.18em] text-[#FDF9EC] transition-[opacity,transform] duration-75 ease-out sm:bottom-10 sm:left-auto sm:right-10 sm:text-sm lg:hidden"
        style={{
          opacity: scrollCueOpacity,
          '--scroll-cue-shift': `${(1 - scrollCueOpacity) * -18}px`,
          pointerEvents: scrollCueOpacity < 0.05 ? 'none' : 'auto',
        }}
      >
        <span>Scroll</span>
        <span className="animate-bounce text-lg">↓</span>
      </button>
    </section>
  );
};

export default HeroSection;
