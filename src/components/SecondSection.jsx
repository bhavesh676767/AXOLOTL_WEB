import React, { useState, useEffect } from 'react';

/* ── Preloader ── */
const Preloader = () => (
  <section className="w-full min-h-[60vh] flex items-center justify-center bg-[#F9F7EB]">
    <div className="w-8 h-8 border-2 border-[#07090e]/15 border-t-[#07090e] rounded-full animate-spin" />
  </section>
);

/* ── Main section ── */
const SecondSection = () => {
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const t = setTimeout(() => setLoading(false), 250);
    return () => clearTimeout(t);
  }, []);

  if (loading) return <Preloader />;

  return (
  <section
    id="tracks"
    className="relative w-full"
    style={{ backgroundColor: '#F9F7EB' }}
  >
    {/* ══════════ Top Section: Two Columns ══════════ */}
    <div className="max-w-7xl mx-auto px-6 sm:px-10 pt-24 pb-20">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16 items-start">

        {/* ── Left Column: Text Content ── */}
        <div className="flex flex-col">
          {/* Badge pill */}
          <div className="inline-flex items-center w-fit px-4 py-1.5 rounded-full bg-[#07090e] border border-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_2px_8px_-2px_rgba(7,9,14,0.15)] mb-8 select-none">
            <span className="font-space font-medium text-xs sm:text-sm tracking-wide text-[#F9F7EB]">
              not another hackathon
            </span>
          </div>

          {/* Heading */}
          <h2 className="font-malevice font-black text-[clamp(2.4rem,5.5vw,4.2rem)] leading-[1.08] text-[#07090e]">
            Two Tracks &amp;&nbsp;Infinite{' '}
            <span className="italic">Possibilities</span>.
          </h2>

          {/* Description */}
          <p className="mt-6 text-[#07090e]/55 text-base sm:text-lg leading-relaxed max-w-md">
            Choose your arena. Build something that matters. Walk away with
            bragging rights, loot, and a project you're proud of.
          </p>

          {/* CTA row — pill container with matching dark pill button */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              window.location.hash = '#register';
            }}
            className="mt-8 flex items-center w-full max-w-md p-1.5 sm:p-2 rounded-full bg-[#ECE8DB] border border-[#07090e]/15 shadow-sm focus-within:border-[#07090e]/40 focus-within:shadow-md transition-all duration-200"
          >
            <input
              type="email"
              placeholder="Enter your email..."
              className="flex-1 bg-transparent px-4 sm:px-5 py-2 font-space text-xs sm:text-sm text-[#07090e] placeholder:text-[#07090e]/40 focus:outline-none"
            />
            <button
              type="submit"
              className="px-6 sm:px-7 py-2.5 sm:py-3 rounded-full bg-[#07090e] text-[#F9F7EB] font-space font-semibold text-xs sm:text-sm tracking-wide hover:bg-[#C6E63C] hover:text-[#07090e] hover:scale-105 active:scale-95 transition-all duration-200 cursor-pointer shadow-md select-none whitespace-nowrap"
            >
              Register +
            </button>
          </form>
        </div>

        {/* ── Right Column: Card Grid ── */}
        <div className="grid grid-cols-5 grid-rows-2 gap-3.5 min-h-[400px]">

          {/* Card 1: Game Jam — top-left (3 cols) */}
          <div className="col-span-3 row-span-1 bg-[#07090e] text-[#F9F7EB] rounded-[1.4rem] p-7 flex flex-col justify-between relative overflow-hidden min-h-[190px]">
            <span className="text-xs sm:text-[10px] font-mono opacity-60 sm:opacity-40 uppercase tracking-widest font-bold">Track 01</span>
            <div className="mt-auto">
              <h3 className="font-malevice font-black text-[clamp(3rem,5.2vw,3.8rem)] leading-[0.92]">
                GAME<br />JAM
              </h3>
            </div>
            {/* Background watermark */}
            <span
              className="absolute -right-2 -bottom-4 font-malevice font-black text-[8rem] sm:text-[7rem] leading-none select-none pointer-events-none"
              style={{ color: 'rgba(249,247,235,0.10)' }}
            >
              01
            </span>
          </div>

          {/* Card 2: Media box next to Game Jam — top-right (2 cols) */}
          <div className="col-span-2 row-span-1 bg-[#07090e] rounded-[1.4rem] overflow-hidden relative min-h-[190px] border border-[#07090e]/10 group">
            <img
              src="/assets/From%20Klickpin.com-%20Neat%20small%20sewing%20projects%20with%20charm%20and%20ideas%20for%20thoughtful%20sharing%20for%20stylish%20handmade%20days-pin-id-17873729766904984.gif"
              alt="Game Jam Animation"
              className="w-full h-full object-cover select-none transition-transform duration-500 group-hover:scale-105"
            />
          </div>

          {/* Card 3: Media box beside Web Dev — bottom-left (2 cols) */}
          <div className="col-span-2 row-span-1 bg-[#07090e] rounded-[1.4rem] overflow-hidden relative min-h-[190px] border border-[#07090e]/10 group">
            <video
              src="/assets/From%20Klickpin.com-%20Elegant%20curly%20hair%20care%20ideas%20that%20instantly%20upgrade%20your%20space%20style%20or%20celebration%20without%20much%20effort%20for%20anyone%20who%20loves%20b.mp4"
              autoPlay
              loop
              muted
              playsInline
              className="w-full h-full object-cover select-none transition-transform duration-500 group-hover:scale-105"
            />
          </div>

          {/* Card 4: Web Dev — bottom-right (3 cols) */}
          <div className="col-span-3 row-span-1 bg-[#07090e] text-[#F9F7EB] rounded-[1.4rem] p-7 flex flex-col justify-between relative overflow-hidden min-h-[190px]">
            <span className="text-xs sm:text-[10px] font-mono opacity-60 sm:opacity-40 uppercase tracking-widest font-bold">Track 02</span>
            <div className="mt-auto">
              <h3 className="font-malevice font-black text-[clamp(3rem,5.2vw,3.8rem)] leading-[0.92] text-[#F9F7EB]">
                WEB<br />DEV
              </h3>
            </div>
            {/* Background watermark */}
            <span
              className="absolute -right-2 -bottom-4 font-malevice font-black text-[8rem] sm:text-[7rem] leading-none select-none pointer-events-none"
              style={{ color: 'rgba(249,247,235,0.10)' }}
            >
              02
            </span>
          </div>
        </div>
      </div>
    </div>
  </section>
  );
};

export default SecondSection;
