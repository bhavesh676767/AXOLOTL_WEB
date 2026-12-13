import { useState } from 'react';
import { ArrowLeft, CheckCircle2, Sparkles } from 'lucide-react';

const eligibility = [
  ['Open Source Forever', 'Your project must remain open source.'],
  ['Functional & Complete', 'Build what you describe in your project submission.'],
  ['Includes a README', 'Clear documentation is required.'],
  ['Accessible to All', 'No prior experience or setup should be needed to use it.'],
  ['Time Recorded Faithfully', 'Use Hackatime or Lapse to track your build time.'],
];

const buildIdeas = [
  'Games, AI tools, and websites',
  'Robots, experiments, and hardware projects',
  'Something nobody has seen before',
  'Any idea from either track',
];

const inputClass = 'w-full rounded-xl border border-black/15 bg-[#fffef9] px-4 py-3.5 text-base outline-none transition focus:border-[#8faf10] focus:ring-4 focus:ring-[#C6E63C]/20';

function Field({ label, htmlFor, children }) {
  return <label htmlFor={htmlFor} className="block text-xs font-bold uppercase tracking-[.1em] text-black/70"><span className="mb-2 block">{label}</span>{children}</label>;
}

function CheckBox({ name, checked, onChange, required, children }) {
  return <label className="flex cursor-pointer items-start gap-3 leading-5 text-black/75"><input type="checkbox" name={name} checked={checked} onChange={onChange} required={required} className="mt-0.5 h-4 w-4 accent-[#8faf10]" />{children}</label>;
}

function InfoCard({ title, items }) {
  return <div className="mt-7 rounded-2xl border border-black/10 bg-[#FDF9EC]/75 p-5 sm:p-7"><h3 className="font-chello text-3xl">{title}</h3><ul className="mt-4 divide-y divide-black/10">{items.map((item, index) => <li key={index} className="relative py-3 pl-5 leading-6 text-black/70 before:absolute before:left-0 before:text-[#8faf10] before:content-['◆']">{item}</li>)}</ul></div>;
}

export default function RegisterPage({ onBack }) {
  const [submitted, setSubmitted] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', phone: '', track: '', terms: false, updates: false });

  const update = (event) => {
    const { name, value, checked, type } = event.target;
    setForm((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }));
  };

  const submit = (event) => {
    event.preventDefault();
    setSubmitted(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#F9F7EB] text-[#07090e] font-space">
      <header className="sticky top-0 z-20 border-b border-black/10 bg-[#F9F7EB]/90 px-5 py-4 backdrop-blur sm:px-10 lg:px-[7vw]">
        <div className="mx-auto flex max-w-[1320px] items-center justify-between gap-4">
          <button type="button" onClick={onBack} className="flex items-center gap-2 font-chello text-2xl tracking-wide transition-opacity hover:opacity-60" aria-label="Back to AXOLOTL home page">
            <img src="/assets/lifebuoy.png" alt="" className="h-7 w-7" /> AXOLOTL
          </button>
          <button type="button" onClick={onBack} className="inline-flex items-center gap-2 rounded-full border border-black/15 px-3 py-2 text-xs font-bold uppercase tracking-wide transition-colors hover:bg-[#07090e] hover:text-[#F9F7EB] sm:px-4 sm:text-sm">
            <ArrowLeft className="h-4 w-4" /> Back to home
          </button>
        </div>
      </header>

      <main className="relative mx-auto grid max-w-[1320px] gap-10 px-5 py-14 sm:px-10 sm:py-20 lg:grid-cols-[.95fr_1.05fr] lg:gap-16 lg:px-[7vw] lg:py-24">
        <div className="pointer-events-none absolute -left-40 -top-32 h-96 w-96 rounded-full bg-[#C6E63C]/20 blur-3xl" />
        <section className="relative">
          {submitted ? (
            <div className="rounded-[26px] border border-black/15 bg-[#FDF9EC] p-8 text-center shadow-[0_22px_70px_rgba(7,9,14,.07)] sm:p-12">
              <CheckCircle2 className="mx-auto mb-5 h-14 w-14 text-[#8faf10]" />
              <h1 className="font-chello text-5xl leading-none sm:text-6xl">YOU&apos;RE IN.</h1>
              <p className="mx-auto mt-5 max-w-md leading-relaxed text-black/65">Thanks, {form.name}. We&apos;ll send confirmation details to {form.email}.</p>
              <button type="button" onClick={onBack} className="mt-8 rounded-full bg-[#07090e] px-6 py-3 text-sm font-bold text-[#F9F7EB] transition-transform hover:scale-105">Back to AXOLOTL</button>
            </div>
          ) : (
            <div className="rounded-[26px] border border-black/15 bg-[#FDF9EC] p-6 shadow-[0_22px_70px_rgba(7,9,14,.07)] sm:p-10">
              <div className="mb-8 flex items-center gap-3">
                <img src="/assets/axolotl-logo.png" alt="Axolotl mascot" className="h-12 w-12 rounded-xl bg-[#F9F7EB] object-contain p-1" />
                <div><span className="text-[10px] font-bold uppercase tracking-[.16em] text-black/50">AXOLOTL 2026</span><h1 className="font-chello text-4xl leading-none sm:text-5xl">ENTER THE VOID</h1></div>
              </div>
              <form onSubmit={submit} className="space-y-5">
                <Field label="Full Name" htmlFor="name"><input required id="name" name="name" value={form.name} onChange={update} placeholder="Your name" className={inputClass} /></Field>
                <Field label="Email Address" htmlFor="email"><input required type="email" id="email" name="email" value={form.email} onChange={update} placeholder="you@example.com" className={inputClass} /></Field>
                <Field label="Phone Number" htmlFor="phone"><input type="tel" id="phone" name="phone" value={form.phone} onChange={update} placeholder="+91 XXXXX XXXXX" className={inputClass} /></Field>
                <Field label="Select Your Track" htmlFor="track"><select required id="track" name="track" value={form.track} onChange={update} className={inputClass}><option value="">Choose a track…</option><option value="web-ai">Web &amp; AI</option><option value="game-dev">Game Dev</option></select></Field>
                <div className="rounded-xl border-l-4 border-[#C6E63C] bg-[#C6E63C]/15 p-4 text-sm"><strong>Registration Fee:</strong> ₹800 + GST</div>
                <div className="space-y-3 rounded-xl bg-black/[.035] p-4 text-sm"><CheckBox name="terms" checked={form.terms} onChange={update} required>I agree to the terms and conditions</CheckBox><CheckBox name="updates" checked={form.updates} onChange={update}>Send me updates about AXOLOTL</CheckBox></div>
                <button type="submit" className="w-full rounded-xl bg-[#07090e] px-5 py-4 text-sm font-bold uppercase tracking-[.12em] text-[#F9F7EB] transition-all hover:-translate-y-1 hover:bg-[#293100] hover:shadow-xl">Claim Your Pass</button>
              </form>
              <p className="mt-6 rounded-xl bg-black/[.045] p-4 text-sm leading-relaxed text-black/65">We&apos;ll send details to confirm your spot. Use a real address — we&apos;re shipping real stickers!</p>
            </div>
          )}
        </section>

        <section className="relative lg:pt-5">
          <div className="mb-8 inline-flex items-center gap-2 rounded-full border border-black/10 bg-white/50 px-3 py-1.5 text-xs font-bold uppercase tracking-wide"><Sparkles className="h-3.5 w-3.5 text-[#789000]" /> Registrations open</div>
          <h2 className="font-chello text-6xl leading-[.86] tracking-tight sm:text-7xl">WHAT<br />QUALIFIES?</h2>
          <p className="mt-7 max-w-xl text-base leading-8 text-black/65 sm:text-lg">A qualifying project can be anything you want, but it must meet these conditions.</p>
          <InfoCard title="Eligibility Requirements" items={eligibility.map(([title, detail]) => <><strong>{title}</strong> — {detail}</>)} />
          <InfoCard title="What You Can Build" items={buildIdeas} />
          <div className="mt-8 rounded-2xl border-l-4 border-[#C6E63C] bg-[#C6E63C]/10 p-5"><p className="text-xs font-bold uppercase tracking-[.14em] text-black/55">Choose your arena</p><div className="mt-3 flex flex-wrap gap-2"><span className="rounded-full bg-[#07090e] px-3 py-1.5 text-xs font-bold text-white">WEB &amp; AI</span><span className="rounded-full bg-[#07090e] px-3 py-1.5 text-xs font-bold text-white">GAME DEV</span></div></div>
        </section>
      </main>
    </div>
  );
}
