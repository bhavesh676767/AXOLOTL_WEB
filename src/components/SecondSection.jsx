import { navigateTo } from '../utils/navigation';

export default function SecondSection() {
  return (
    <section id="tracks" className="bg-[#F9F7EB] px-6 py-24 sm:px-10 sm:py-32">
      <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-[.9fr_1.1fr] lg:gap-20">
        <div>
          <span className="inline-flex rounded-full bg-[#07090e] px-4 py-1.5 text-xs font-medium tracking-wide text-[#F9F7EB]">one focused track</span>
          <h2 className="mt-7 font-malevice text-[clamp(3.2rem,7vw,6rem)] font-black leading-[.88] text-[#07090e]">GAME<br />JAM.</h2>
          <p className="mt-6 max-w-md text-base leading-relaxed text-[#07090e]/65 sm:text-lg">Make something playable, surprising, and unmistakably yours. Bring the mechanics, world, art, audio, or whatever makes your game unforgettable.</p>
          <button type="button" onClick={() => navigateTo('#register')} className="mt-8 inline-flex items-center justify-center rounded-full bg-[#07090e] px-7 py-3.5 text-sm font-bold leading-none text-[#F9F7EB] transition hover:scale-105 hover:bg-[#C6E63C] hover:text-[#07090e]"><span className="relative top-px">Register for Game Jam +</span></button>
        </div>
        <article className="relative min-h-[410px] overflow-hidden rounded-[2.25rem] bg-[#07090e] p-8 text-[#F9F7EB] shadow-2xl sm:p-12">
          <img src="/assets/steps/build.jpg" alt="Game development in progress" className="absolute inset-0 h-full w-full object-cover opacity-45" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#07090e] via-[#07090e]/35 to-transparent" />
          <div className="relative flex h-full min-h-[340px] flex-col justify-between"><span className="font-mono text-xs uppercase tracking-[.25em] text-[#F9F7EB]/70">Track 01</span><div><p className="font-space text-sm text-[#F9F7EB]/75">48 hours. One playable world.</p><h3 className="mt-2 font-malevice text-6xl font-black leading-[.82] sm:text-8xl">GAME<br />JAM</h3></div></div>
        </article>
      </div>
    </section>
  );
}
