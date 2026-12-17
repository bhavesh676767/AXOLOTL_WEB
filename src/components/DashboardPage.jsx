import { useState } from 'react';
import { ArrowRight, Home, LogOut, Save, UserRound } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { navigateTo } from '../utils/navigation';

export default function DashboardPage({ user, onSignOut }) {
  const [name, setName] = useState(user?.user_metadata?.full_name || user?.user_metadata?.name || '');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const email = user?.email || '';
  const provider = user?.app_metadata?.provider === 'google' ? 'Google' : 'Email';

  const saveProfile = async (event) => {
    event.preventDefault();
    const fullName = name.trim();
    if (fullName.length < 2 || fullName.length > 80) return setMessage('Use a name between 2 and 80 characters.');
    setBusy(true);
    setMessage('');
    const { error } = await supabase.auth.updateUser({ data: { full_name: fullName } });
    setBusy(false);
    setMessage(error ? 'Could not save your name. Please try again.' : 'Name saved.');
  };

  const leave = async () => {
    setBusy(true);
    setMessage('');
    const result = await onSignOut();
    setBusy(false);
    if (result.error) setMessage(result.error);
  };

  return (
    <main className="min-h-screen bg-[#f9f7eb] px-4 py-6 text-[#07090e] sm:px-8 sm:py-10">
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#07090e]/15 pb-6">
          <button type="button" onClick={() => navigateTo('')} className="font-chello text-3xl leading-none hover:text-[#087d7d]">AXOLOTL</button>
          <nav className="flex items-center gap-2">
            <button type="button" onClick={() => navigateTo('')} className="inline-flex items-center gap-2 rounded-full border border-[#07090e]/15 px-4 py-2 text-sm font-bold hover:bg-white"><Home className="h-4 w-4" /> Site</button>
            <button type="button" onClick={leave} disabled={busy} className="inline-flex items-center gap-2 rounded-full border border-[#07090e]/15 px-4 py-2 text-sm font-bold hover:bg-white disabled:opacity-50"><LogOut className="h-4 w-4" /> Log out</button>
          </nav>
        </header>

        <div className="grid gap-6 py-10 lg:grid-cols-[1.15fr_.85fr] lg:gap-8 lg:py-16">
          <section className="rounded-[2rem] bg-[#0b5e62] p-7 text-[#fffdf7] sm:p-10">
            <span className="inline-flex rounded-full border border-white/50 px-4 py-1.5 text-xs font-bold uppercase tracking-[.16em]">Your game jam home</span>
            <h1 className="mt-8 font-malevice text-[clamp(3.25rem,7vw,6.5rem)] leading-[.85]">WELCOME<br />BACK.</h1>
            <p className="mt-6 max-w-md text-base leading-7 text-white/85">{name.trim() ? `Glad you're here, ${name.trim()}.` : 'Glad you are here.'} Your AXOLOTL account is ready for the 48-hour Game Jam.</p>
            <button type="button" onClick={() => navigateTo('')} className="mt-9 inline-flex items-center gap-2 rounded-full bg-[#fffdf7] px-5 py-3 text-sm font-bold text-[#0b5e62] transition hover:scale-[1.02]">Explore the jam <ArrowRight className="h-4 w-4" /></button>
          </section>

          <section className="rounded-[2rem] border border-[#07090e]/10 bg-white p-7 sm:p-10">
            <div className="flex items-center gap-3"><span className="rounded-2xl bg-[#e4f0ed] p-3 text-[#0b5e62]"><UserRound className="h-6 w-6" /></span><div><p className="text-xs font-bold uppercase tracking-[.14em] text-[#63716d]">Account</p><h2 className="text-xl font-bold">Your details</h2></div></div>
            <dl className="mt-8 grid grid-cols-2 gap-4 border-y border-[#07090e]/10 py-5 text-sm"><div><dt className="text-[#63716d]">Event</dt><dd className="mt-1 font-bold">Game Jam</dd></div><div><dt className="text-[#63716d]">Sign-in method</dt><dd className="mt-1 font-bold">{provider}</dd></div></dl>
            <div className="mt-6"><p className="text-xs font-bold uppercase tracking-[.12em] text-[#63716d]">Email</p><p className="mt-2 break-all font-semibold">{email}</p></div>
            <form onSubmit={saveProfile} className="mt-7"><label htmlFor="dashboard-name" className="text-xs font-bold uppercase tracking-[.12em] text-[#63716d]">Display name</label><input id="dashboard-name" type="text" minLength="2" maxLength="80" value={name} onChange={(event) => setName(event.target.value)} className="mt-2 w-full rounded-xl border border-[#cdd7d3] bg-[#f7f8f6] px-4 py-3.5 text-base font-semibold outline-none focus:border-[#0b807b] focus:ring-2 focus:ring-[#0b807b]/15" /><button type="submit" disabled={busy} className="mt-3 inline-flex items-center gap-2 rounded-xl bg-[#0b5e62] px-4 py-3 text-sm font-bold text-white hover:bg-[#087d7d] disabled:opacity-50"><Save className="h-4 w-4" /> Save name</button></form>
            {message && <p role="status" className="mt-4 text-sm font-semibold text-[#0b5e62]">{message}</p>}
          </section>
        </div>
      </div>
    </main>
  );
}
