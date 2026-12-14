import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { navigateTo } from '../utils/navigation';

const input = 'w-full rounded-xl border border-black/15 bg-white px-4 py-3.5 outline-none focus:border-[#8faf10] focus:ring-4 focus:ring-[#C6E63C]/20';

export default function AccountPage({ mode = 'sign-in', onBack }) {
  const [sent, setSent] = useState(false);
  const isProjects = mode === 'projects';
  const isForgot = mode === 'forgot';
  const title = isProjects ? 'YOUR PROJECTS.' : isForgot ? 'RESET PASSWORD.' : 'SIGN IN.';
  return <main className="min-h-screen bg-[#F9F7EB] px-6 py-10 text-[#07090e] sm:px-10"><div className="mx-auto max-w-xl"><button type="button" onClick={onBack} className="inline-flex items-center gap-2 text-sm font-bold"><ArrowLeft className="h-4 w-4" /> Back to home</button><div className="mt-16 rounded-[2rem] border border-black/10 bg-[#FDF9EC] p-7 shadow-xl sm:p-10"><p className="text-xs font-bold uppercase tracking-[.18em] text-black/50">AXOLOTL Game Jam</p><h1 className="mt-3 font-malevice text-5xl font-black leading-[.86]">{title}</h1>{isProjects ? <ProjectReview /> : sent ? <p className="mt-8 leading-relaxed">If an account matches that email, you&apos;ll receive the next step shortly.</p> : <form onSubmit={(e) => { e.preventDefault(); setSent(true); }} className="mt-8 space-y-5"><label className="block text-xs font-bold uppercase tracking-widest">Email<input className={`${input} mt-2`} type="email" required placeholder="you@example.com" /></label>{!isForgot && <label className="block text-xs font-bold uppercase tracking-widest">Password<input className={`${input} mt-2`} type="password" required placeholder="••••••••" /></label>}<button className="w-full rounded-xl bg-[#07090e] px-5 py-4 font-bold text-[#F9F7EB]">{isForgot ? 'Send reset link' : 'Sign in'}</button>{!isForgot && <button type="button" onClick={() => navigateTo('#forgot-password')} className="w-full text-sm underline">Forgot password?</button>}</form>} {!isProjects && !isForgot && <button type="button" onClick={() => navigateTo('#projects')} className="mt-5 text-sm underline">Project submission & review area</button>}</div></div></main>;
}

function ProjectReview() {
  return <div className="mt-8 space-y-5"><p className="leading-relaxed text-black/65">Sign in to submit a game, manage your team, or review projects assigned to you. This workspace is ready for the authentication and submission backend you&apos;ll design.</p><div className="rounded-xl border border-dashed border-black/20 p-5 text-sm text-black/55">No projects yet. Sign in to create a submission.</div></div>;
}
