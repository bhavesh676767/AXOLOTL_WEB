import { useEffect, useState } from 'react';
import { ArrowRight, CircleHelp, Crown, Flame, Home, LogOut, Pencil, Sparkles, Target, UsersRound } from 'lucide-react';
import { avatarUrl, loadAssembly, skillLevels } from '../lib/profile';
import { navigateTo } from '../utils/navigation';

function Portrait({ member, size = 'h-12 w-12' }) {
  return <span className={`flex ${size} shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-[#d6ece6] text-xl font-black text-[#0b6a6d]`}>
    {member.avatar_path ? <img src={avatarUrl(member.avatar_path)} alt="" className="h-full w-full object-cover" loading="lazy" /> : member.full_name?.[0]?.toUpperCase()}
  </span>;
}

function Skill({ value }) {
  const skill = skillLevels.find((item) => item.value === value);
  const Icon = { circle: CircleHelp, sparkles: Sparkles, target: Target, flame: Flame, crown: Crown }[skill?.icon] || CircleHelp;
  const tone = { slate: 'bg-[#eef1f5] text-[#526477]', blue: 'bg-[#edf2ff] text-[#315bc3]', teal: 'bg-[#e7f7f2] text-[#087a70]', orange: 'bg-[#fff1e5] text-[#b45418]', purple: 'bg-[#f4ebff] text-[#733dab]' }[skill?.tone] || 'bg-[#e5f3ee] text-[#0b6a6d]';
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold ${tone}`}><Icon className="h-3.5 w-3.5" />{skill?.label || 'Builder'}</span>;
}

export default function DashboardPage({ user, profile, route, onSignOut }) {
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const assembly = route === '#assembly';
  useEffect(() => {
    if (!assembly) return;
    let active = true;
    setLoading(true);
    loadAssembly().then((data) => { if (active) { setMembers(data); setError(''); } })
      .catch((failure) => { if (active) setError(failure.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [assembly]);
  const leave = async () => {
    setBusy(true);
    const result = await onSignOut();
    if (result.error) { setError(result.error); setBusy(false); }
  };
  return <main className="min-h-screen bg-[#f7f7ef] text-[#0a171a]">
    <div className="mx-auto flex min-h-screen max-w-[1500px] flex-col md:flex-row">
      <aside className="flex w-full shrink-0 flex-col border-b border-[#dbe4df] bg-white px-5 py-5 md:min-h-screen md:w-[244px] md:border-b-0 md:border-r md:px-5 md:py-8">
        <button type="button" onClick={() => navigateTo('')} className="w-fit font-chello text-3xl leading-none text-[#0b676b]">AXOLOTL</button>
        <p className="mt-2 text-[10px] font-extrabold uppercase tracking-[.2em] text-[#8a9991]">Game jam HQ</p>
        <nav aria-label="Dashboard" className="mt-5 flex gap-2 md:mt-12 md:flex-col">
          <button type="button" onClick={() => navigateTo('#projects')} aria-current={!assembly ? 'page' : undefined} className={`flex min-h-11 flex-1 items-center gap-3 rounded-xl px-4 text-sm font-bold transition md:flex-none ${!assembly ? 'bg-[#0b6a6d] text-white' : 'text-[#51605b] hover:bg-[#eff5f1]'}`}><Home className="h-5 w-5" /> Home</button>
          <button type="button" onClick={() => navigateTo('#assembly')} aria-current={assembly ? 'page' : undefined} className={`flex min-h-11 flex-1 items-center gap-3 rounded-xl px-4 text-sm font-bold transition md:flex-none ${assembly ? 'bg-[#0b6a6d] text-white' : 'text-[#51605b] hover:bg-[#eff5f1]'}`}><UsersRound className="h-5 w-5" /> Assembly</button>
        </nav>
        <div className="mt-5 border-t border-[#e5ebe7] pt-5 md:mt-auto">
          <button type="button" onClick={() => navigateTo('#setup')} className="flex w-full items-center gap-3 rounded-xl p-2 text-left transition hover:bg-[#f1f7f3]"><Portrait member={profile} size="h-10 w-10" /><span className="min-w-0 flex-1"><span className="block truncate text-xs font-bold">{profile.full_name}</span><span className="block truncate text-[11px] text-[#74827b]">Edit profile</span></span><Pencil className="h-4 w-4 shrink-0 text-[#708078]" /></button>
          <button type="button" onClick={leave} disabled={busy} className="mt-3 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-[#63726c] hover:bg-[#f2f5f2] disabled:opacity-50"><LogOut className="h-4 w-4" /> Log out</button>
        </div>
      </aside>
      <div className="min-w-0 flex-1 px-5 py-8 sm:px-10 lg:px-14 lg:py-12">
        <header className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-[11px] font-extrabold uppercase tracking-[.18em] text-[#0b807b]">48-hour game jam</p><h1 className="mt-2 font-malevice text-[clamp(2.8rem,5vw,4.8rem)] leading-none">{assembly ? 'ASSEMBLY.' : 'YOUR HOME.'}</h1></div><button type="button" onClick={() => navigateTo('')} className="inline-flex items-center gap-2 rounded-full border border-[#cddad3] bg-white px-4 py-2 text-xs font-bold hover:border-[#0b807b]">Visit site <ArrowRight className="h-4 w-4" /></button></header>
        {assembly ? <section className="mt-9"><p className="max-w-xl text-sm leading-6 text-[#64736d]">Meet the builders making something unforgettable.</p>{loading ? <p className="mt-8 text-sm text-[#64736d]">Loading Assembly…</p> : error ? <p role="alert" className="mt-8 text-sm text-[#a43d3d]">{error}</p> : members.length ? <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{members.map((member) => <article key={member.id} className="rounded-[1.5rem] border border-[#e0e8e2] bg-white p-5 shadow-sm"><div className="flex items-center gap-4"><Portrait member={member} size="h-16 w-16" /><div className="min-w-0"><h2 className="truncate text-base font-extrabold">{member.full_name}</h2><Skill value={member.skill_level} /></div></div>{member.bio && <p className="mt-5 text-sm leading-6 text-[#5d6d66]">{member.bio}</p>}</article>)}</div> : <div className="mt-8 rounded-[1.5rem] border border-dashed border-[#cadbd2] bg-white p-10 text-center text-sm text-[#64736d]">The Assembly is waiting for its first builders.</div>}</section>
          : <div className="mt-9 grid gap-5 lg:grid-cols-[1.1fr_.9fr]"><section className="rounded-[1.8rem] bg-[#0b6267] p-7 text-white sm:p-9"><span className="inline-flex rounded-full border border-white/40 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.15em]">Ready to build</span><h2 className="mt-8 font-malevice text-[clamp(2.7rem,5vw,4.8rem)] leading-[.9]">HEY, {profile.full_name.split(' ')[0].toUpperCase()}.</h2><p className="mt-5 max-w-md text-sm leading-6 text-white/80">Your spot in the AXOLOTL Game Jam is ready. Meet the people building alongside you.</p><button type="button" onClick={() => navigateTo('#assembly')} className="mt-8 inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-[#0b6267] hover:bg-[#e6f5ed]">Explore Assembly <ArrowRight className="h-4 w-4" /></button></section><section className="rounded-[1.8rem] border border-[#e0e8e2] bg-white p-7 sm:p-9"><div className="flex items-center gap-4"><Portrait member={profile} size="h-16 w-16" /><div><p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#87938d]">Your profile</p><h2 className="mt-1 text-xl font-extrabold">{profile.full_name}</h2></div></div><div className="mt-6"><Skill value={profile.skill_level} /></div>{profile.bio && <p className="mt-5 text-sm leading-6 text-[#64736d]">{profile.bio}</p>}<p className="mt-7 break-all border-t border-[#e8ece9] pt-5 text-xs text-[#6d7b74]">{user.email}</p><button type="button" onClick={() => navigateTo('#setup')} className="mt-5 inline-flex items-center gap-2 text-sm font-bold text-[#0b6a6d] hover:underline"><Pencil className="h-4 w-4" /> Edit profile</button></section></div>}
      </div>
    </div>
  </main>;
}
