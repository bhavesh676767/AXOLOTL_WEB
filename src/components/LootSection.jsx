import React, { useState, useEffect } from 'react';
import DitherTransition from './DitherTransition';


/* ── Preloader ── */
const Preloader = () => (
  <section className="w-full min-h-[60vh] flex items-center justify-center bg-[#07090e]">
    <div className="w-8 h-8 border-2 border-white/10 border-t-white/60 rounded-full animate-spin" />
  </section>
);

/*
  Bento grid (desktop, 12-col):

  ┌──────────────────────┬─────────────────┬─────────────────┐
  │                      │  Gaming Gear    │  GPU Credits    │
  │  Mechanical Keys     │  [col-span 4]   │  [col-span 4]   │
  │  [col-span 4]        ├─────────────────┴─────────────────┤
  │  [row-span 2]        │       Dev Tools  [col-span 8]     │
  └──────────────────────┴───────────────────────────────────┘

  On mobile: single column, stacked.
*/

const LOOT = [
  {
    id: 'keyboards',
    label: 'Mechanical\nKeyboards',
    tagline: 'Clicky chaos. Peak typing energy.',
    // Try gif first; browser falls back gracefully if not found
    img: 'https://i.pinimg.com/originals/c7/64/f5/c764f5e6d3727cf477daf27ae244ee6b.gif',
    imgFallback: 'https://i.pinimg.com/736x/c7/64/f5/c764f5e6d3727cf477daf27ae244ee6b.jpg',
    gridClass: 'col-span-1 lg:col-span-4 lg:row-span-2',
    tall: true,
  },
  {
    id: 'gaming',
    label: 'Gaming Gear',
    tagline: 'Mice, headsets, accessories and loot.',
    img: 'https://i.pinimg.com/originals/a4/07/ec/a407ec10210599c7029f15b2b1041816.gif',
    imgFallback: 'https://i.pinimg.com/736x/a4/07/ec/a407ec10210599c7029f15b2b1041816.jpg',
    gridClass: 'col-span-1 lg:col-span-4',
    tall: false,
  },
  {
    id: 'gpu',
    label: 'GPU Credits',
    tagline: 'Train models. Burn VRAM. Summon intelligence.',
    img: 'https://i.pinimg.com/originals/57/df/d0/57dfd09322724ec8a4bc52b209c8b5b7.gif',
    imgFallback: 'https://i.pinimg.com/736x/57/df/d0/57dfd09322724ec8a4bc52b209c8b5b7.jpg',
    gridClass: 'col-span-1 lg:col-span-4',
    tall: false,
  },
  {
    id: 'devtools',
    label: 'Dev Tools',
    tagline: 'Cloud resources, APIs and premium software.',
    img: 'https://i.pinimg.com/originals/9f/25/7f/9f257fc68898e34cb19bde0505b9d092.gif',
    imgFallback: 'https://i.pinimg.com/736x/9f/25/7f/9f257fc68898e34cb19bde0505b9d092.jpg',
    gridClass: 'col-span-1 lg:col-span-8',
    tall: false,
    wide: true,
  },
];

/* ── Individual Loot Card ── */
const LootCard = ({ item }) => {
  const [imgSrc, setImgSrc] = useState(item.img);

  return (
    <div
      className={`
        relative overflow-hidden rounded-[1.75rem] sm:rounded-[2rem]
        bg-[#111318] border border-white/[0.07]
        flex flex-col
        ${item.tall ? 'min-h-[480px] lg:min-h-0' : 'min-h-[260px]'}
        ${item.wide ? 'lg:min-h-[200px]' : ''}
        ${item.gridClass}
        group
      `}
    >
      {/* Full-bleed animated image */}
      <div className="absolute inset-0 w-full h-full overflow-hidden">
        <img
          src={imgSrc}
          alt={item.label}
          onError={() => setImgSrc(item.imgFallback)}
          className="w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-105"
          loading="lazy"
        />
        {/* Dark gradient for text legibility - softens on hover to show image clearly */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-black/10 transition-opacity duration-500 ease-out group-hover:opacity-40" />
      </div>

      {/* Text overlay — pinned to bottom-left */}
      <div className="relative z-10 mt-auto p-6 sm:p-8 pointer-events-none">
        <h3
          className="font-malevice font-black leading-[0.92] text-[#F9F7EB] whitespace-pre-line transition-all duration-500 ease-out group-hover:translate-y-5 sm:group-hover:translate-y-6 group-hover:opacity-40"
          style={{ fontSize: 'clamp(1.8rem, 3.5vw, 2.8rem)' }}
        >
          {item.label}
        </h3>
        <p className="font-space text-sm sm:text-base text-[#F9F7EB]/70 mt-2 font-light transition-all duration-400 ease-out group-hover:opacity-0 group-hover:translate-y-3">
          {item.tagline}
        </p>
      </div>
    </div>
  );
};

/* ══════════════════════════════════════════════════════
   LootSection
   ══════════════════════════════════════════════════════ */
const LootSection = () => {
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const t = setTimeout(() => setLoading(false), 300);
    return () => clearTimeout(t);
  }, []);

  if (loading) return <Preloader />;

  return (
    <section
      id="loot"
      className="relative w-full overflow-hidden select-none"
      style={{ backgroundColor: '#07090e' }}
    >
      {/* Dither dissolve on top edge of Loot section (from white/cream to black) */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100%',
          pointerEvents: 'none',
          zIndex: 10,
        }}
      >
        <DitherTransition fromColor="#F9F7EB" height={120} cellSize={5} invert={false} />
      </div>

      <div className="max-w-7xl mx-auto px-6 sm:px-10 pt-44 sm:pt-52 lg:pt-60 pb-28 sm:pb-36">

        {/* ── Heading ── */}
        <div className="mb-12 sm:mb-16">
          <h2 className="font-malevice font-black text-[clamp(3.6rem,10vw,9rem)] leading-[0.88] tracking-tight text-[#F9F7EB]">
            THE LOOT<br />DROP
          </h2>
          <p className="mt-5 text-[#F9F7EB]/50 text-sm sm:text-base leading-relaxed max-w-xl font-light">
            No boring corporate checks. Real gear to fuel your setup — clicky keyboards, high-performance tech, and legendary survival loot.
          </p>
        </div>

        {/* ── Bento Grid ── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 lg:grid-rows-2">
          {LOOT.map((item) => (
            <LootCard key={item.id} item={item} />
          ))}
        </div>
      </div>

      {/* Dither dissolve into the cream Sponsors section below */}
      <div
        style={{
          position: 'relative',
          width: '100%',
          marginTop: '-2px',
          pointerEvents: 'none',
        }}
      >
        <DitherTransition fromColor="#F9F7EB" height={120} cellSize={5} invert={true} />
      </div>
    </section>
  );
};

export default LootSection;
