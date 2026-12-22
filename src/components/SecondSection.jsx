import { useEffect, useRef, useState } from 'react';
import { navigateTo } from '../utils/navigation';

const gameJamClips = [
  '/assets/game-jam-clips/clip-01.mp4',
  '/assets/game-jam-clips/clip-02.mp4',
  '/assets/game-jam-clips/clip-03.mp4',
  '/assets/game-jam-clips/clip-04.mp4',
];

function GameJamShowcase() {
  const panelRef = useRef(null);
  const videoRefs = [useRef(null), useRef(null)];
  const [activeSlot, setActiveSlot] = useState(0);
  const [activeClip, setActiveClip] = useState(0);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [isInView, setIsInView] = useState(false);

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return undefined;

    const visibilityObserver = new IntersectionObserver(([entry]) => {
      setIsInView(entry.isIntersecting);
    }, { threshold: 0.2 });

    visibilityObserver.observe(panel);
    return () => visibilityObserver.disconnect();
  }, []);

  useEffect(() => {
    const activeVideo = videoRefs[activeSlot].current;
    const preparedVideo = videoRefs[activeSlot === 0 ? 1 : 0].current;
    if (!activeVideo || !preparedVideo) return undefined;

    if (!isInView) {
      activeVideo.pause();
      preparedVideo.pause();
      return undefined;
    }

    activeVideo.play().catch(() => {});
    let transitionTimer;
    let finishTimer;
    const startTransition = () => {
      preparedVideo.currentTime = 0;
      preparedVideo.play()
        .then(() => {
          setIsTransitioning(true);
          finishTimer = window.setTimeout(() => {
            activeVideo.pause();
            setActiveSlot(activeSlot === 0 ? 1 : 0);
            setActiveClip((clip) => (clip + 1) % gameJamClips.length);
            setIsTransitioning(false);
          }, 520);
        })
        .catch(() => {});
    };

    transitionTimer = window.setTimeout(startTransition, 4700);

    return () => {
      window.clearTimeout(transitionTimer);
      window.clearTimeout(finishTimer);
      setIsTransitioning(false);
    };
  }, [activeClip, activeSlot, isInView]);

  const nextClip = (activeClip + 1) % gameJamClips.length;
  const videoStyle = (slot) => {
    const isActive = slot === activeSlot;
    const isIncoming = isTransitioning && !isActive;
    return {
      opacity: isActive || isIncoming ? 1 : 0,
      zIndex: isIncoming ? 2 : isActive ? 1 : 0,
    };
  };

  return (
    <article ref={panelRef} aria-label="Game Jam video highlights" className="relative aspect-video overflow-hidden rounded-[2.25rem] bg-[#10244d] shadow-2xl">
      <video ref={videoRefs[0]} src={gameJamClips[activeSlot === 0 ? activeClip : nextClip]} aria-label="Game Jam highlight" muted loop playsInline preload="metadata" className="absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ease-in-out" style={videoStyle(0)} />
      <video ref={videoRefs[1]} src={gameJamClips[activeSlot === 1 ? activeClip : nextClip]} aria-hidden="true" muted loop playsInline preload="metadata" className="absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ease-in-out" style={videoStyle(1)} />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-[#061638]/20 via-transparent to-white/10" />
    </article>
  );
}

export default function SecondSection() {
  return (
    <section id="tracks" className="bg-[#F9F7EB] py-24 sm:py-32">
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-6 sm:px-10 lg:grid-cols-[.9fr_1.1fr] lg:gap-20">
        <div>
          <span className="inline-flex rounded-full bg-[#07090e] px-4 py-1.5 text-xs font-medium tracking-wide text-[#F9F7EB]">one focused track</span>
          <h2 className="mt-7 font-malevice text-[clamp(3.2rem,7vw,6rem)] font-black leading-[.88] text-[#07090e]">GAME<br />JAM.</h2>
          <p className="mt-6 max-w-md text-base leading-relaxed text-[#07090e]/65 sm:text-lg">Make something playable, surprising, and unmistakably yours. Bring the mechanics, world, art, audio, or whatever makes your game unforgettable.</p>
          <button type="button" onClick={() => navigateTo('#register')} className="register-pill-glare mt-8 inline-flex min-h-[3.25rem] items-center justify-center rounded-full bg-[#07090e] px-7 py-3 text-center text-sm font-bold leading-none text-[#F9F7EB] transition hover:scale-105 hover:bg-[#C6E63C] hover:text-[#07090e]">Register for Game Jam +</button>
        </div>

        <GameJamShowcase />
      </div>
    </section>
  );
}
