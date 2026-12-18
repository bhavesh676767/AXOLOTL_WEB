import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, CircleHelp, Construction, Crown, Flame, Home, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Pencil, Sparkles, Target, UserPlus, UsersRound, X } from 'lucide-react';
import AssemblyChat from './AssemblyChat';
import { avatarUrl, loadAssemblyCached, markDashboardIntroSeen, skillLevels } from '../lib/profile';
import { SocialLink } from '../lib/socialLinks';
import { profileColorFor, profileTint } from '../lib/profileColor';
import { loadTeamRequests, respondToTeamRequest, sendTeamRequest } from '../lib/teamRequests';
import { supabase } from '../lib/supabase';
import { navigateTo } from '../utils/navigation';

function Portrait({ member, size = 'h-12 w-12', round = false }) {
  return <span className={`flex ${size} shrink-0 items-center justify-center overflow-hidden ${round ? 'rounded-full' : 'rounded-2xl'} bg-[#d8eee3] text-xl font-black text-[#0b6a6d]`}>
    {member.avatar_path ? <img src={avatarUrl(member.avatar_path)} alt="" className={`h-full w-full ${member.avatar_path.startsWith('preset:') ? 'object-contain' : 'object-cover'}`} loading="lazy" /> : member.full_name?.[0]?.toUpperCase()}
  </span>;
}

function Skill({ value }) {
  const skill = skillLevels.find((item) => item.value === value);
  const Icon = { circle: CircleHelp, sparkles: Sparkles, target: Target, flame: Flame, crown: Crown }[skill?.icon] || CircleHelp;
  const tone = { slate: 'bg-[#e9eef4] text-[#526477]', blue: 'bg-[#e5edff] text-[#315bc3]', teal: 'bg-[#def3eb] text-[#087a70]', orange: 'bg-[#fff0dc] text-[#b45418]', purple: 'bg-[#f1e6fd] text-[#733dab]' }[skill?.tone] || 'bg-[#e5f3ee] text-[#0b6a6d]';
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-extrabold ${tone}`}><Icon className="h-3.5 w-3.5" />{skill?.label || 'Builder'}</span>;
}

function MemberCard({ member, currentUserId, onTeamUp, onView, pendingRequest }) {
  const color = profileColorFor(member);
  return <article className="group relative flex min-h-[90px] min-w-0 items-center gap-2 rounded-full border py-2 pl-2 pr-3 shadow-[inset_0_2px_1px_rgba(255,255,255,.65),inset_0_-3px_8px_rgba(42,58,47,.07),0_6px_20px_rgba(25,40,33,.04)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[inset_0_2px_1px_rgba(255,255,255,.65),0_12px_25px_rgba(25,40,33,.1)] sm:gap-3 sm:pr-4" style={{ backgroundColor: profileTint(color), backgroundImage: 'linear-gradient(150deg,rgba(255,255,255,.45),transparent 65%)', borderColor: `${color}55` }}>
    <button type="button" onClick={() => onView(member)} aria-label={`View ${member.full_name}'s profile`} className="flex min-w-0 flex-1 items-center gap-3 rounded-full text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b807b]"><span className="shrink-0 rounded-full border-[3px] border-white/80 shadow-sm"><Portrait member={member} size="h-14 w-14" round /></span><span className="min-w-0"><span className="block truncate text-sm font-extrabold sm:text-base">{member.full_name}</span><span className="mt-1 block"><Skill value={member.skill_level} /></span></span></button>
    <div className="hidden shrink-0 items-center gap-1.5 sm:flex">{(member.social_links || []).slice(0, 2).map((url) => <SocialLink key={url} url={url} compact />)}{(member.social_links || []).length > 2 && <button type="button" onClick={() => onView(member)} aria-label={`View all ${member.full_name}'s links`} className="rounded-full bg-white/70 px-2 py-1.5 text-[10px] font-bold">+{member.social_links.length - 2}</button>}</div>
    {member.id !== currentUserId && (pendingRequest ? <span className="shrink-0 rounded-full bg-white/75 px-2.5 py-2 text-[10px] font-bold text-[#47564d] sm:px-3">Pending</span> : <button type="button" onClick={() => onTeamUp(member)} aria-label={`Ask ${member.full_name} to team up`} className="profile-team-action flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#111317] text-white transition hover:bg-[#2f3934]" title="Ask to team up"><UserPlus className="h-4 w-4" /></button>)}
  </article>;
}

function MemberProfileDialog({ member, currentUserId, pendingRequest, onClose, onTeamUp }) {
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const close = (event) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', close);
    return () => { document.body.style.overflow = previousOverflow; window.removeEventListener('keydown', close); };
  }, [onClose]);
  return <div className="fixed inset-0 z-[85] grid place-items-center bg-[#0b1212]/60 p-4 backdrop-blur-[3px]" role="dialog" aria-modal="true" aria-label={`${member.full_name}'s profile`} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><div className="w-full max-w-md rounded-[1.75rem] bg-white p-6 shadow-2xl sm:p-8"><div className="flex items-start justify-between gap-4"><div className="flex min-w-0 items-center gap-3"><Portrait member={member} size="h-16 w-16" round /><div className="min-w-0"><h2 className="break-words text-xl font-extrabold">{member.full_name}</h2><div className="mt-1"><Skill value={member.skill_level} /></div></div></div><button type="button" onClick={onClose} aria-label="Close profile" className="rounded-lg p-2 hover:bg-[#f0f4f0]"><X className="h-5 w-5" /></button></div>{member.bio && <p className="mt-6 whitespace-pre-wrap break-words text-sm leading-6 text-[#4c5b52]">{member.bio}</p>}{(member.social_links || []).length > 0 && <div className="mt-6 flex flex-wrap gap-2">{member.social_links.map((url) => <SocialLink key={url} url={url} />)}</div>}{member.id !== currentUserId && <div className="mt-7 border-t border-[#e7ece6] pt-5">{pendingRequest ? <span className="text-xs font-bold text-[#66756d]">Team-up request pending</span> : <button type="button" onClick={() => { onClose(); onTeamUp(member); }} className="inline-flex items-center gap-2 rounded-full bg-[#111317] px-5 py-3 text-xs font-bold text-white hover:bg-[#2f3934]"><UserPlus className="h-4 w-4" /> Ask to team up</button>}</div>}</div></div>;
}

function TeamUpDialog({ member, onClose, onSend }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const close = (event) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', close);
    return () => { document.body.style.overflow = previousOverflow; window.removeEventListener('keydown', close); };
  }, [onClose]);
  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try { await onSend(note); }
    catch (failure) { setError(failure.message); setBusy(false); }
  };
  return <div className="fixed inset-0 z-[90] grid place-items-center bg-[#0b1212]/60 p-4 backdrop-blur-[3px]" role="dialog" aria-modal="true" aria-label={`Ask ${member.full_name} to team up`}><form onSubmit={submit} className="w-full max-w-md rounded-[1.75rem] bg-white p-6 shadow-2xl sm:p-8"><div className="flex items-start justify-between gap-4"><div className="flex items-center gap-3"><Portrait member={member} size="h-12 w-12" round /><div><p className="text-[10px] font-extrabold uppercase tracking-[.15em] text-[#6c7971]">Team up</p><h2 className="text-lg font-extrabold">Ask {member.full_name}</h2></div></div><button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-2 hover:bg-[#f0f4f0]"><X className="h-5 w-5" /></button></div><label className="mt-6 block text-xs font-bold">Add a note<textarea autoFocus required maxLength="300" rows="4" value={note} onChange={(event) => setNote(event.target.value)} className="mt-2 w-full resize-none rounded-xl border border-[#d9e3da] bg-[#f8faf7] p-3 text-sm outline-none focus:border-[#0b807b] focus:ring-2 focus:ring-[#c4e7d8]" placeholder="Tell them what you would love to build together…" /></label><p className="mt-1 text-right text-[10px] text-[#87948b]">{note.length}/300</p>{error && <p role="alert" className="mt-3 text-xs font-semibold text-[#a33e3e]">{error}</p>}<div className="mt-5 flex gap-2"><button type="button" onClick={onClose} className="rounded-xl border border-[#d6e0d8] px-5 py-3 text-xs font-bold hover:bg-[#f4f7f2]">Cancel</button><button type="submit" disabled={busy || !note.trim()} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#111317] px-5 py-3 text-xs font-extrabold text-white hover:bg-[#33403b] disabled:cursor-not-allowed disabled:opacity-45">{busy ? 'Sending…' : 'Send request'} <ArrowRight className="h-4 w-4" /></button></div></form></div>;
}

function TeamRequestsPanel({ user, requests, people, loading, error, onRespond, busyId }) {
  return <section className="mt-5 rounded-[1.5rem] border border-[#e2e8e0] bg-white p-5 sm:p-7"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-extrabold">Team-up requests</h2></div><button type="button" onClick={() => navigateTo('#assembly')} className="inline-flex items-center gap-1 text-xs font-bold text-[#0b6a6d] hover:underline">Find builders <ArrowRight className="h-3.5 w-3.5" /></button></div>
    {loading ? <p className="mt-6 text-sm text-[#718078]">Loading requests…</p> : requests.length === 0 ? <p className="mt-6 rounded-xl bg-[#f6f8f4] p-5 text-sm text-[#718078]">No requests yet.</p> : <div className="mt-5 grid gap-3 lg:grid-cols-2">{requests.map((request) => { const incoming = request.recipient_id === user.id; const other = people[incoming ? request.sender_id : request.recipient_id] || { full_name: 'Builder', avatar_path: null }; return <article key={request.id} className="rounded-[1.2rem] border border-[#e6ebe4] bg-[#fafbf8] p-4"><div className="flex items-center gap-3"><Portrait member={other} size="h-10 w-10" round /><div className="min-w-0 flex-1"><h3 className="truncate text-sm font-extrabold">{other.full_name}</h3><p className="text-[11px] text-[#738078]">{incoming ? 'Wants to team up with you' : 'You sent a request'}</p></div><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${request.status === 'accepted' ? 'bg-[#e4f4e7] text-[#2d7b48]' : request.status === 'pending' ? 'bg-[#fff0ce] text-[#8b6720]' : 'bg-[#eef0ee] text-[#66736b]'}`}>{request.status}</span></div><p className="mt-3 whitespace-pre-wrap break-words text-xs leading-5 text-[#4c5b52]">{request.note}</p>{request.status === 'pending' && <div className="mt-4 flex gap-2">{incoming ? <><button type="button" disabled={busyId === request.id} onClick={() => onRespond(request.id, 'accepted')} className="inline-flex items-center gap-1.5 rounded-lg bg-[#111317] px-3 py-2 text-[11px] font-bold text-white disabled:opacity-50"><Check className="h-3.5 w-3.5" /> Accept</button><button type="button" disabled={busyId === request.id} onClick={() => onRespond(request.id, 'declined')} className="rounded-lg border border-[#dce4dc] px-3 py-2 text-[11px] font-bold disabled:opacity-50">Decline</button></> : <button type="button" disabled={busyId === request.id} onClick={() => onRespond(request.id, 'cancelled')} className="rounded-lg border border-[#dce4dc] px-3 py-2 text-[11px] font-bold disabled:opacity-50">Cancel request</button>}</div>}</article>; })}</div>}{error && <p role="alert" className="mt-4 text-xs font-semibold text-[#a33e3e]">{error}</p>}</section>;
}

export default function DashboardPage({ user, profile, route, onSignOut, introSeen = true, onIntroSeen = () => {} }) {
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [mobileView, setMobileView] = useState('people');
  const [wideScreen, setWideScreen] = useState(() => window.matchMedia('(min-width: 1024px)').matches);
  const [sidebarExpanded, setSidebarExpanded] = useState(() => window.localStorage.getItem('axolotl.sidebar.expanded') !== 'false');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [teamData, setTeamData] = useState({ requests: [], people: {} });
  const [teamLoading, setTeamLoading] = useState(true);
  const [teamError, setTeamError] = useState('');
  const [teamTarget, setTeamTarget] = useState(null);
  const [profileTarget, setProfileTarget] = useState(null);
  const [teamBusyId, setTeamBusyId] = useState('');
  const [showIntro, setShowIntro] = useState(!introSeen);
  const introSaved = useRef(false);
  const assembly = route === '#assembly';
  const submission = route === '#submission';
  const hasPendingRequest = (memberId) => teamData.requests.some((request) => request.status === 'pending' && ((request.sender_id === user.id && request.recipient_id === memberId) || (request.recipient_id === user.id && request.sender_id === memberId)));
  useEffect(() => { window.localStorage.setItem('axolotl.sidebar.expanded', String(sidebarExpanded)); }, [sidebarExpanded]);
  useEffect(() => { setDrawerOpen(false); }, [route]);
  useEffect(() => {
    if (wideScreen) setDrawerOpen(false);
  }, [wideScreen]);
  useEffect(() => {
    if (!drawerOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const close = (event) => { if (event.key === 'Escape') setDrawerOpen(false); };
    window.addEventListener('keydown', close);
    return () => { document.body.style.overflow = previousOverflow; window.removeEventListener('keydown', close); };
  }, [drawerOpen]);
  const dismissIntro = () => {
    if (!showIntro || introSaved.current) return;
    introSaved.current = true;
    setShowIntro(false);
    onIntroSeen();
    markDashboardIntroSeen(user.id).catch(() => { introSaved.current = false; });
  };
  const go = (hash) => { setDrawerOpen(false); dismissIntro(); navigateTo(hash); };
  useEffect(() => {
    if (!showIntro) return undefined;
    const timer = window.setTimeout(dismissIntro, 4800);
    return () => window.clearTimeout(timer);
  }, [showIntro]);
  useEffect(() => {
    const query = window.matchMedia('(min-width: 1024px)');
    const update = () => setWideScreen(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    let active = true;
    setLoading(true);
    const refresh = () => loadAssemblyCached().then((data) => { if (active) { setMembers(data); setError(''); } })
      .catch((failure) => { if (active) setError(failure.message); })
      .finally(() => { if (active) setLoading(false); });
    refresh();
    const polling = window.setInterval(refresh, 60_000);
    return () => { active = false; window.clearInterval(polling); };
  }, [user.id]);
  useEffect(() => {
    let active = true;
    const refresh = () => loadTeamRequests(user.id).then((data) => {
      if (active) { setTeamData(data); setTeamError(''); }
    }).catch((failure) => { if (active) setTeamError(failure.message); }).finally(() => { if (active) setTeamLoading(false); });
    refresh();
    const polling = window.setInterval(refresh, 60_000);
    const channel = supabase.channel(`team-requests-${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'team_requests' }, refresh).subscribe();
    return () => { active = false; window.clearInterval(polling); supabase.removeChannel(channel); };
  }, [user.id]);
  const sendRequest = async (note) => {
    const sent = await sendTeamRequest(user.id, teamTarget.id, note);
    setTeamData((current) => ({ requests: [sent, ...current.requests], people: { ...current.people, [teamTarget.id]: teamTarget } }));
    setTeamTarget(null);
  };
  const respondRequest = async (id, status) => {
    setTeamBusyId(id);
    setTeamError('');
    try {
      const updated = await respondToTeamRequest(id, status);
      setTeamData((current) => ({ ...current, requests: current.requests.map((request) => request.id === id ? updated : request) }));
    } catch (failure) { setTeamError(failure.message); }
    finally { setTeamBusyId(''); }
  };
  const leave = async () => {
    setBusy(true);
    const result = await onSignOut();
    if (result.error) { setError(result.error); setBusy(false); }
  };

  return <main className="min-h-screen bg-[#f7f7f2] text-[#101519]">
    <div className="mx-auto flex min-h-screen max-w-[1600px] flex-col lg:flex-row">
      <div className="relative flex items-center justify-between bg-[#111317] px-4 py-3 text-white lg:hidden"><button type="button" onClick={() => go('')} className="font-chello text-2xl">AXOLOTL</button><button type="button" onClick={() => setDrawerOpen(true)} aria-label="Open dashboard navigation" aria-expanded={drawerOpen} className="rounded-xl p-2 hover:bg-white/10"><Menu className="h-5 w-5" /></button>{showIntro && <div role="status" className="absolute right-3 top-full z-30 mt-2 max-w-56 rounded-xl bg-[#111317] px-3 py-2 text-xs font-medium shadow-lg">Find builders and chat in Assembly.</div>}</div>
      {drawerOpen && !wideScreen && <button type="button" aria-label="Close dashboard navigation" onClick={() => setDrawerOpen(false)} className="fixed inset-0 z-40 bg-[#080b0d]/50 backdrop-blur-[2px] lg:hidden" />}
      <aside aria-label="Dashboard navigation panel" aria-hidden={!wideScreen && !drawerOpen} className={`fixed inset-y-0 left-0 z-50 flex w-[min(84vw,280px)] shrink-0 flex-col bg-[#111317] px-3 py-6 text-white shadow-2xl transition-[transform,width,visibility] duration-300 ease-out lg:sticky lg:top-0 lg:h-screen lg:visible lg:translate-x-0 lg:shadow-none ${drawerOpen ? 'visible translate-x-0' : 'invisible -translate-x-full'} ${sidebarExpanded ? 'lg:w-[250px]' : 'lg:w-[92px]'}`}>
        <div className={`flex items-center justify-between gap-1 ${sidebarExpanded ? '' : 'lg:justify-center'}`}><button type="button" onClick={() => go('')} aria-label="Visit AXOLOTL site" className={`min-w-0 items-center rounded-xl px-1 py-1 text-left focus-visible:outline-2 focus-visible:outline-white ${sidebarExpanded ? 'flex' : 'flex lg:hidden'}`}><span className="truncate font-chello text-[1.7rem] leading-none">AXOLOTL</span></button><button type="button" onClick={() => setDrawerOpen(false)} aria-label="Close navigation" className="rounded-lg p-1.5 hover:bg-white/10 lg:hidden"><X className="h-5 w-5" /></button><button type="button" onClick={() => setSidebarExpanded((expanded) => !expanded)} aria-label={sidebarExpanded ? 'Collapse sidebar' : 'Expand sidebar'} title={sidebarExpanded ? 'Collapse sidebar' : 'Expand sidebar'} className="hidden rounded-lg p-1.5 text-white/55 transition hover:bg-white/10 hover:text-white lg:flex">{sidebarExpanded ? <PanelLeftClose className="h-5 w-5" /> : <PanelLeftOpen className="h-5 w-5" />}</button></div>
        <nav aria-label="Dashboard" className="mt-10 flex flex-col gap-2">
          <button type="button" onClick={() => go('#projects')} title="Home" aria-label="Home" aria-current={!assembly && !submission ? 'page' : undefined} className={`flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-left text-sm font-bold transition ${sidebarExpanded ? '' : 'lg:justify-center'} ${!assembly && !submission ? 'bg-white text-[#111317]' : 'text-white/60 hover:bg-white/10 hover:text-white'}`}><Home className="h-4 w-4 shrink-0" /><span className={sidebarExpanded ? '' : 'lg:hidden'}>Home</span></button>
          <button type="button" onClick={() => go('#assembly')} title="Assembly" aria-label="Assembly" aria-current={assembly ? 'page' : undefined} className={`flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-left text-sm font-bold transition ${sidebarExpanded ? '' : 'lg:justify-center'} ${assembly ? 'bg-white text-[#111317]' : 'text-white/60 hover:bg-white/10 hover:text-white'}`}><UsersRound className="h-4 w-4 shrink-0" /><span className={sidebarExpanded ? '' : 'lg:hidden'}>Assembly</span></button>
          {showIntro && <p role="status" className={`rounded-lg bg-white/10 px-3 py-2 text-[11px] leading-4 text-white/80 ${sidebarExpanded ? 'hidden lg:block' : 'hidden'}`}>Find builders and chat here.</p>}
          <button type="button" onClick={() => go('#submission')} title="Game Submission" aria-label="Game Submission" aria-current={submission ? 'page' : undefined} className={`flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-left text-sm font-bold transition ${sidebarExpanded ? '' : 'lg:justify-center'} ${submission ? 'bg-white text-[#111317]' : 'text-white/60 hover:bg-white/10 hover:text-white'}`}><Construction className="h-4 w-4 shrink-0" /><span className={sidebarExpanded ? '' : 'lg:hidden'}>Game Submission</span></button>
        </nav>
        <div className="mt-auto border-t border-white/10 pt-4"><button type="button" onClick={() => go('#setup')} title="Edit profile" aria-label="Edit profile" className={`flex w-full min-w-0 items-center gap-2.5 rounded-xl p-1.5 text-left hover:bg-white/10 ${sidebarExpanded ? '' : 'lg:justify-center'}`}><Portrait member={profile} size="h-9 w-9" /><span className={`min-w-0 flex-1 ${sidebarExpanded ? '' : 'lg:hidden'}`}><span className="block truncate text-xs font-bold">{profile.full_name}</span><span className="block text-[10px] text-white/40">Edit profile</span></span>{sidebarExpanded && <Pencil className="h-3.5 w-3.5 text-white/50" />}</button><button type="button" onClick={leave} disabled={busy} aria-label="Log out" title="Log out" className={`mt-2 flex h-10 w-full items-center gap-2 rounded-xl px-3 text-white/55 hover:bg-white/10 hover:text-white disabled:opacity-50 ${sidebarExpanded ? '' : 'lg:justify-center'}`}><LogOut className="h-4 w-4" /><span className={`text-xs font-semibold ${sidebarExpanded ? '' : 'lg:hidden'}`}>Log out</span></button></div>
      </aside>

      <div className="min-w-0 flex-1 px-4 py-7 sm:px-7 lg:px-10 lg:py-10">
        <header className="flex flex-wrap items-start justify-between gap-3"><h1 className="font-malevice font-black text-[clamp(2.6rem,5vw,4.5rem)] leading-none">{submission ? 'GAME SUBMISSION.' : assembly ? 'ASSEMBLY.' : `HEY, ${profile.full_name.split(' ')[0].toUpperCase()}.`}</h1><button type="button" onClick={() => navigateTo('')} className="inline-flex min-h-9 items-center gap-1.5 px-1 py-2 text-xs font-bold transition hover:text-[#0b807b]">Visit site <ArrowRight className="h-3.5 w-3.5" /></button></header>

        {submission ? <section className="mt-7 grid min-h-[min(65vh,560px)] place-items-center overflow-hidden rounded-[1.8rem] bg-[#f8df71] p-7 text-center sm:p-12"><div><Construction className="mx-auto h-20 w-20 text-[#58451c]" strokeWidth={1.7} /><h2 className="mt-6 font-malevice text-[clamp(2.5rem,6vw,4.5rem)] font-black leading-none">UNDER CONSTRUCTION.</h2><button type="button" onClick={() => navigateTo('#assembly')} className="mt-7 inline-flex items-center gap-2 rounded-xl bg-[#111317] px-5 py-3 text-xs font-extrabold text-white hover:bg-[#36413b]">Visit Assembly <ArrowRight className="h-4 w-4" /></button></div></section> : assembly ? <div className="mt-7">
          <div className="flex items-end justify-between gap-3"><div><h2 className="text-lg font-extrabold">Meet the builders</h2></div><span className="rounded-full bg-[#e9efd6] px-3 py-1.5 text-[11px] font-extrabold text-[#536d32]">{members.length} members</span></div>
          <div role="tablist" aria-label="Assembly view" className="mt-5 grid grid-cols-2 rounded-xl bg-[#e9ede6] p-1 lg:hidden"><button type="button" role="tab" aria-selected={mobileView === 'people'} onClick={() => setMobileView('people')} className={`rounded-lg py-2.5 text-xs font-bold ${mobileView === 'people' ? 'bg-white shadow-sm' : 'text-[#6c7971]'}`}>People</button><button type="button" role="tab" aria-selected={mobileView === 'chat'} onClick={() => setMobileView('chat')} className={`rounded-lg py-2.5 text-xs font-bold ${mobileView === 'chat' ? 'bg-white shadow-sm' : 'text-[#6c7971]'}`}>Chat</button></div>
          <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(320px,360px)] xl:grid-cols-[minmax(0,1fr)_minmax(340px,390px)]">
            <section aria-label="Registered members" className={`${mobileView === 'chat' ? 'hidden lg:block' : ''}`}>
              {loading ? <div className="rounded-[1.5rem] bg-white p-8 text-sm text-[#68766e]">Loading members…</div> : error ? <div role="alert" className="rounded-[1.5rem] bg-white p-8 text-sm text-[#a33e3e]">{error}</div> : members.length ? <div className="grid gap-3">{members.map((member) => <MemberCard key={member.id} member={member} currentUserId={user.id} onTeamUp={setTeamTarget} onView={setProfileTarget} pendingRequest={hasPendingRequest(member.id)} />)}</div> : <div className="rounded-[1.5rem] border border-dashed border-[#cadbd2] bg-white p-9 text-center text-sm text-[#68766e]">No builders yet.</div>}
            </section>
            {(wideScreen || mobileView === 'chat') && <div className="lg:sticky lg:top-6"><AssemblyChat user={user} members={members} /></div>}
          </div>
        </div> : <div className="mt-7">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="min-h-36 rounded-[1.5rem] bg-[#f8df71] p-5"><span className="text-[10px] font-extrabold uppercase tracking-[.14em] text-[#695322]">The event</span><p className="mt-5 font-malevice text-3xl font-black leading-none">48 HOURS.</p></div>
            <div className="min-h-36 rounded-[1.5rem] bg-[#f4cce4] p-5"><span className="text-[10px] font-extrabold uppercase tracking-[.14em] text-[#805e77]">Your profile</span><p className="mt-5 truncate font-malevice text-2xl font-black leading-none">{profile.full_name.toUpperCase()}</p><button type="button" onClick={() => navigateTo('#setup')} className="mt-3 inline-flex items-center gap-1.5 text-xs font-extrabold text-[#68435e] hover:underline">Edit details <ArrowRight className="h-3.5 w-3.5" /></button></div>
            <div className="min-h-36 rounded-[1.5rem] bg-[#dbeaa8] p-5"><span className="text-[10px] font-extrabold uppercase tracking-[.14em] text-[#5b7440]">Your people</span><p className="mt-5 font-malevice text-3xl font-black leading-none">ASSEMBLY.</p><button type="button" onClick={() => navigateTo('#assembly')} className="mt-2 inline-flex items-center gap-1.5 text-xs font-extrabold text-[#48642d] hover:underline">Meet the builders <ArrowRight className="h-3.5 w-3.5" /></button></div>
          </div>
          <div className="mt-5 grid gap-4 lg:grid-cols-[1.2fr_.8fr]"><section className="rounded-[1.5rem] p-6 sm:p-8" style={{ backgroundColor: profileTint(profileColorFor(profile)) }}><p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#526a7c]">Your corner</p><div className="mt-5 flex flex-wrap items-center gap-4"><Portrait member={profile} size="h-20 w-20" /><div className="min-w-0"><h2 className="break-words text-xl font-extrabold">{profile.full_name}</h2><div className="mt-2"><Skill value={profile.skill_level} /></div></div></div>{profile.bio && <p className="mt-5 max-w-xl text-sm leading-6 text-[#536777]">{profile.bio}</p>}{(profile.social_links || []).length > 0 && <div className="mt-5 flex flex-wrap gap-2">{profile.social_links.map((url) => <SocialLink key={url} url={url} />)}</div>}</section><section className="flex flex-col justify-between rounded-[1.5rem] bg-[#14181a] p-6 text-white sm:p-8"><div><p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-white/45">Jump in</p><h2 className="mt-5 font-malevice text-3xl font-black leading-none">MAKE IT TOGETHER.</h2></div><button type="button" onClick={() => navigateTo('#assembly')} className="mt-7 inline-flex w-fit items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-extrabold text-[#111317] hover:bg-[#e7f3e6]">Open Assembly <ArrowRight className="h-4 w-4" /></button></section></div>
          <TeamRequestsPanel user={user} requests={teamData.requests} people={teamData.people} loading={teamLoading} error={teamError} onRespond={respondRequest} busyId={teamBusyId} />
        </div>}
        {error && !assembly && <p role="alert" className="mt-5 text-sm text-[#a33e3e]">{error}</p>}
      </div>
    </div>
    {profileTarget && <MemberProfileDialog member={profileTarget} currentUserId={user.id} pendingRequest={hasPendingRequest(profileTarget.id)} onClose={() => setProfileTarget(null)} onTeamUp={setTeamTarget} />}
    {teamTarget && <TeamUpDialog member={teamTarget} onClose={() => setTeamTarget(null)} onSend={sendRequest} />}
  </main>;
}
