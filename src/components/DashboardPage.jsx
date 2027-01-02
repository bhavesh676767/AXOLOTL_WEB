import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Check, ChevronDown, ChevronRight, CircleHelp, Copy, Crown, Flame, Home, LogOut, Menu, MessageCircleQuestion, PanelLeftClose, PanelLeftOpen, Pencil, Presentation, ShieldCheck, Sparkles, Target, UserPlus, UsersRound, X } from 'lucide-react';
import AssemblyChat from './AssemblyChat';
import { DashboardAnnouncements, DashboardPromptCard, NotificationBell, PromptPage } from './EventFeatures';
import { loadEventSnapshot } from '../lib/eventContent';
const AdminRegistrations = lazy(() => import('./AdminRegistrations'));
const RegistrationPayment = lazy(() => import('./RegistrationPayment'));
const ShowdownPage = lazy(() => import('./ShowdownPage'));
const QuestionsPage = lazy(() => import('./QuestionsPage'));
import { avatarUrl, markDashboardIntroSeen, skillLevels } from '../lib/profile';
import { SocialLink } from '../lib/socialLinks';
import { profileColorFor, profileTint } from '../lib/profileColor';
import DefaultAvatar from './DefaultAvatar';
import { loadTeamRequests, respondToTeamRequest, sendTeamRequest } from '../lib/teamRequests';
import { loadMyTeam } from '../lib/teams';
import TeamRoster from './TeamRoster';
import { supabase } from '../lib/supabase';
import { navigateTo } from '../utils/navigation';
import { referralUrl } from '../lib/referrals';

function Portrait({ member, size = 'h-12 w-12', round = false }) {
  return <span className={`flex ${size} shrink-0 items-center justify-center overflow-hidden ${round ? 'rounded-full' : 'rounded-2xl'} ${member.registration_status === 'pending' ? 'bg-gradient-to-br from-[#eeeeee] to-[#a5a5a5]' : 'bg-[#d8eee3]'} text-xl font-black text-[#0b6a6d]`}>
    {member.avatar_path ? <img src={avatarUrl(member.avatar_path)} alt="" className={`h-full w-full ${member.avatar_path.startsWith('preset:') ? 'object-contain' : 'object-cover'} ${member.registration_status === 'pending' ? 'grayscale' : ''}`} loading="lazy" /> : <DefaultAvatar color={member.registration_status === 'pending' ? '#969696' : profileColorFor(member)} className="h-full w-full" />}
  </span>;
}

function SkillPlain({ value }) {
  const skill = skillLevels.find((item) => item.value === value);
  const Icon = { circle: CircleHelp, sparkles: Sparkles, target: Target, flame: Flame, crown: Crown }[skill?.icon] || CircleHelp;
  return <span className="inline-flex items-center gap-2 font-semibold text-[#7020b5]"><Icon className="h-5 w-5" />{skill?.label || 'Builder'}</span>;
}

function AdminBadge({ compact = false }) { return <span className={`admin-badge relative inline-flex shrink-0 items-center justify-center rounded-full border border-current font-sans font-bold leading-none tracking-[.04em] align-middle ${compact ? 'px-1.5 py-0.5 text-[8px]' : 'px-2 py-1 text-[10px]'}`}>ADMIN</span>; }

function ActivityStatus({ member, online, now }) {
  const time = member.last_active_at ? new Date(member.last_active_at) : null;
  const minutes = time ? Math.max(0, Math.floor((now - time.getTime()) / 60_000)) : null;
  const label = online ? 'Active now' : minutes === null ? 'Activity not recorded yet'
    : minutes < 1 ? 'Last active just now' : minutes < 60 ? `Last active ${minutes}m ago`
      : minutes < 1440 ? `Last active ${Math.floor(minutes / 60)}h ago`
        : minutes < 10080 ? `Last active ${Math.floor(minutes / 1440)}d ago`
          : `Last active ${time.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`;
  return <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${online ? 'text-[#176947]' : 'text-[#59645e]'}`} title={time ? time.toLocaleString() : undefined}>
    <span className={`h-2 w-2 rounded-full ${online ? 'bg-[#229b64]' : 'bg-[#a4aaa3]'}`} aria-hidden="true" />
    {time && !online ? <time dateTime={member.last_active_at}>{label}</time> : label}
  </span>;
}

function MemberCard({ member, currentUserId, onTeamUp, onView, pendingRequest, expanded, teamName, canTeamUp, online, now }) {
  return <article className="assembly-capsule group relative flex min-h-[108px] min-w-0 items-center gap-2 rounded-[18px] border-[2px] border-[#171717] py-3 pl-6 pr-3 transition-[filter] duration-200 hover:brightness-[1.03] sm:gap-4 sm:pl-8 sm:pr-5" style={{ background: member.registration_status !== 'pending' ? profileTint(profileColorFor(member)) : 'linear-gradient(135deg,#f0f0f0,#c9c9c9)' }}>
    <button type="button" onClick={onView} aria-label={`View ${member.full_name}'s profile`} aria-expanded={expanded} className="relative z-10 flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7020b5] sm:gap-5"><span className="shrink-0"><Portrait member={member} size="h-[68px] w-[68px] sm:h-[78px] sm:w-[78px]" round /></span><span className="min-w-0 flex-1 py-1"><span className="flex flex-wrap items-center gap-x-3 gap-y-1"><span className="break-words font-malevice text-xl font-black leading-tight sm:text-[26px]">{member.full_name}</span>{member.is_admin && <AdminBadge />}{member.registration_status === 'pending' && <span className="rounded-full border border-[#666] px-2 py-1 text-[10px] font-bold">Registration pending</span>}{member.age && <><span className="hidden h-5 w-px bg-[#555] sm:block" /><span className="text-sm font-normal sm:text-lg">Age {member.age}</span></>}<span className="hidden h-5 w-px bg-[#555] sm:block" /><span className="text-sm sm:text-lg"><SkillPlain value={member.skill_level} /></span>{teamName && <span className="rounded-full border border-[#171717] bg-white/60 px-2 py-0.5 text-xs font-bold">{teamName}</span>}</span>{member.bio && <span className="mt-1.5 block whitespace-pre-wrap break-words text-sm font-normal leading-[1.45] text-[#333] sm:text-[17px]">{member.bio}</span>}<span className="mt-2 block"><ActivityStatus member={member} online={online} now={now} /></span></span></button>
    <div className="relative z-10 hidden shrink-0 items-center gap-3 sm:flex">{(member.social_links || []).slice(0, 3).map((url) => <SocialLink key={url} url={url} compact bare />)}</div>
    {member.id !== currentUserId && canTeamUp && (pendingRequest ? <span className="shrink-0 text-[10px] font-bold text-[#66736b]">Pending</span> : <button type="button" onClick={() => onTeamUp(member)} aria-label={`Ask ${member.full_name} to team up`} className="profile-team-action flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#111317] transition hover:bg-[#e9eee9]" title="Ask to team up"><UserPlus className="h-4 w-4" /></button>)}
    <span className="hidden h-6 w-px shrink-0 bg-[#555] sm:block" /><button type="button" onClick={onView} aria-label={`Toggle ${member.full_name}'s full profile`} aria-expanded={expanded} className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:bg-[#e9eee9]"><ChevronRight className={`h-5 w-5 transition-transform duration-300 ${expanded ? 'rotate-90' : ''}`} /></button>
  </article>;
}

function MemberProfilePanel({ member, currentUserId, pendingRequest, onClose, onTeamUp, canTeamUp, online, now }) {
  return <section aria-label={`${member.full_name}'s profile`} className="relative rounded-[20px] border-[2px] border-[#171717] p-6 transition-all duration-200 sm:p-10" style={{ background: member.registration_status !== 'pending' ? profileTint(profileColorFor(member)) : 'linear-gradient(135deg,#f0f0f0,#c9c9c9)' }}><button type="button" onClick={onClose} aria-label="Close profile" className="absolute right-4 top-4 rounded-full p-2 hover:bg-black/5"><X className="h-5 w-5" /></button><div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:gap-8"><div className="w-fit shrink-0 rounded-full border border-[#171717] sm:pr-8 sm:border-r sm:border-y-0 sm:border-l-0 sm:rounded-none"><span className="block rounded-full border border-[#171717]"><Portrait member={member} size="h-28 w-28 sm:h-[150px] sm:w-[150px]" round /></span></div><div className="min-w-0"><h2 className="break-words pr-8 font-malevice text-4xl font-black leading-none sm:text-5xl">{member.full_name} {member.is_admin && <AdminBadge />}</h2><div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-base">{member.age && <><span>Age {member.age}</span><span className="h-5 w-px bg-[#555]" /></>}<SkillPlain value={member.skill_level} /></div>{member.bio && <p className="mt-5 whitespace-pre-wrap break-words text-[17px] leading-6">{member.bio}</p>}</div></div>{(member.email_display || member.phone_display || (member.social_links || []).length > 0) && <div className="mt-8 border-t border-[#171717] pt-5">{(member.email_display || member.phone_display) && <div className="mb-5 flex flex-wrap gap-x-8 gap-y-2 text-sm">{member.email_display && <p>Email <span className="ml-2 text-[#555]">{member.email_display}</span></p>}{member.phone_display && <p>Phone <span className="ml-2 text-[#555]">{member.phone_display}</span></p>}</div>}{(member.social_links || []).length > 0 && <div className="flex flex-wrap gap-5">{member.social_links.map((url) => <SocialLink key={url} url={url} bare />)}</div>}</div>}<div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-1 text-sm text-[#555]"><ActivityStatus member={member} online={online} now={now} /><span>Joined {new Date(member.created_at).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}</span><span>{member.referral_count || 0} joined from invites</span>{member.referrer_name && <span>Invited by {member.referrer_name}{member.referral_joined_at ? ` · ${new Date(member.referral_joined_at).toLocaleDateString()}` : ''}</span>}</div>{member.referred_members?.length > 0 && <p className="mt-2 text-sm text-[#555]">{member.referred_members.map((item) => `${item.name} (${new Date(item.joined_at).toLocaleDateString()})`).join(', ')}</p>}{member.id !== currentUserId && canTeamUp && <div className="mt-6">{pendingRequest ? <span className="text-xs font-bold text-[#66756d]">Team-up request pending</span> : <button type="button" onClick={() => onTeamUp(member)} className="inline-flex items-center gap-2 rounded-full bg-[#111317] px-5 py-3 text-xs font-bold text-white"><UserPlus className="h-4 w-4" /> Ask to team up</button>}</div>}</section>;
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
  return <div className="fixed inset-0 z-[90] grid place-items-center bg-[#111a1b]/70 p-4 backdrop-blur-[3px]" role="dialog" aria-modal="true" aria-label={`Ask ${member.full_name} to team up`} onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
    <form onSubmit={submit} className="max-h-[calc(100dvh-2rem)] w-full max-w-[36rem] overflow-y-auto rounded-[2rem] border-2 border-[#111317] bg-[#f8f5ec] px-5 py-6 sm:rounded-[2.5rem] sm:px-8 sm:py-8">
      <div className="flex items-center gap-4 sm:gap-5">
        <Portrait member={member} size="h-16 w-16 sm:h-[76px] sm:w-[76px]" round />
        <div className="min-w-0 flex-1"><p className="text-xs font-extrabold uppercase tracking-[.06em]">Team up</p><h2 className="mt-1 break-words font-malevice text-[clamp(1.8rem,5vw,2.5rem)] font-black leading-none">Ask {member.full_name}</h2></div>
        <button type="button" onClick={onClose} disabled={busy} aria-label="Close" className="grid h-10 w-10 shrink-0 place-items-center rounded-full transition hover:bg-[#e9e5da] disabled:opacity-50"><X className="h-6 w-6" strokeWidth={2.2} /></button>
      </div>
      <label htmlFor="team-up-note" className="mt-8 block text-base font-bold sm:mt-9">Add a note</label>
      <textarea id="team-up-note" autoFocus required maxLength={300} rows={4} value={note} onChange={(event) => setNote(event.target.value)} className="mt-3 min-h-36 w-full resize-y rounded-[1.1rem] border-2 border-[#111317] bg-transparent px-4 py-4 text-base outline-none transition placeholder:text-[#81817d] focus-visible:ring-4 focus-visible:ring-[#111317]/10 sm:min-h-40" placeholder="Tell them what you would love to build together…" />
      <p className="mt-1 text-right text-sm font-medium tabular-nums text-[#777974]">{note.length}/300</p>
      {error && <p role="alert" className="mt-3 text-sm font-semibold text-[#a33e3e]">{error}</p>}
      <div className="mt-7 flex gap-3"><button type="button" onClick={onClose} disabled={busy} className="min-h-14 rounded-[1rem] border-2 border-[#111317] px-5 text-base font-bold transition hover:bg-[#e9e5da] disabled:opacity-50">Cancel</button><button type="submit" disabled={busy || !note.trim()} className="flex min-h-14 flex-1 items-center justify-center gap-2 rounded-[1rem] bg-[#111317] px-4 text-base font-bold text-white transition hover:bg-[#303237] disabled:cursor-not-allowed disabled:bg-[#92938f]">{busy ? 'Sending…' : 'Send request'} <ArrowRight className="h-5 w-5" strokeWidth={2.3} /></button></div>
    </form>
  </div>;
}

function TeamRequestsPanel({ user, requests, people, loading, error, onRespond, busyId, canTeamUp }) {
  return <section className="dashboard-requests mt-5 rounded-[22px] border-[2px] border-[#171717] bg-[#F8F4EB] p-5 sm:p-7"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-malevice text-[30px] font-black sm:text-[34px]">Team-up requests</h2></div><button type="button" onClick={() => navigateTo('#assembly')} className="inline-flex items-center gap-1 text-[17px] font-semibold text-[#00666D] hover:underline">Find builders <ArrowRight className="h-5 w-5" /></button></div>
    {loading ? <p className="mt-6 text-sm text-[#718078]">Loading requests…</p> : requests.length === 0 ? <p className="mt-6 rounded-[13px] bg-[#EDE9E1] p-5 text-[18px] text-[#666]">No requests yet.</p> : <div className="mt-5 grid gap-3 lg:grid-cols-2">{requests.map((request) => { const incoming = request.recipient_id === user.id; const other = people[incoming ? request.sender_id : request.recipient_id] || { full_name: 'Builder', avatar_path: null }; return <article key={request.id} className="rounded-[1.2rem] border border-[#e6ebe4] bg-[#fafbf8] p-4"><div className="flex items-center gap-3"><Portrait member={other} size="h-10 w-10" round /><div className="min-w-0 flex-1"><h3 className="truncate text-sm font-extrabold">{other.full_name}</h3><p className="text-[11px] text-[#738078]">{incoming ? 'Wants to team up with you' : 'You sent a request'}</p></div><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${request.status === 'accepted' ? 'bg-[#e4f4e7] text-[#2d7b48]' : request.status === 'pending' ? 'bg-[#fff0ce] text-[#8b6720]' : 'bg-[#eef0ee] text-[#66736b]'}`}>{request.status}</span></div><p className="mt-3 whitespace-pre-wrap break-words text-xs leading-5 text-[#4c5b52]">{request.note}</p>{request.status === 'pending' && <div className="mt-4 flex gap-2">{incoming ? <><button type="button" disabled={busyId === request.id || !canTeamUp} title={!canTeamUp ? 'Confirm your registration and leave your current team before accepting' : undefined} onClick={() => onRespond(request.id, 'accepted')} className="inline-flex items-center gap-1.5 rounded-lg bg-[#111317] px-3 py-2 text-[11px] font-bold text-white disabled:opacity-50"><Check className="h-3.5 w-3.5" /> Accept</button><button type="button" disabled={busyId === request.id} onClick={() => onRespond(request.id, 'declined')} className="rounded-lg border border-[#dce4dc] px-3 py-2 text-[11px] font-bold disabled:opacity-50">Decline</button></> : <button type="button" disabled={busyId === request.id} onClick={() => onRespond(request.id, 'cancelled')} className="rounded-lg border border-[#dce4dc] px-3 py-2 text-[11px] font-bold disabled:opacity-50">Cancel request</button>}</div>}</article>; })}</div>}{error && <p role="alert" className="mt-4 text-xs font-semibold text-[#a33e3e]">{error}</p>}</section>;
}

export default function DashboardPage({ user, profile, payment, onPaymentConfirmed, route, onSignOut, introSeen = true, onIntroSeen = () => {} }) {
  const queryClient = useQueryClient();
  const ownProfile = { ...profile, registration_status: ['paid', 'comped', 'exempt'].includes(payment?.status) ? 'paid' : 'pending' };
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [sort, setSort] = useState('active');
  const [activityNow, setActivityNow] = useState(Date.now());
  useEffect(() => { const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 280); return () => window.clearTimeout(timer); }, [search]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [mobileView, setMobileView] = useState('people');
  const [wideScreen, setWideScreen] = useState(() => window.matchMedia('(min-width: 768px)').matches);
  const [sidebarExpanded, setSidebarExpanded] = useState(() => window.localStorage.getItem('axolotl.sidebar.expanded') !== 'false');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const directoryQuery = useInfiniteQuery({
    queryKey: ['assembly', user.id, debouncedSearch, sort], enabled: route === '#assembly',
    initialPageParam: 0, staleTime: 5 * 60_000, refetchOnWindowFocus: true, refetchInterval: 60_000,
    queryFn: async ({ pageParam, signal }) => {
      const { data, error } = await supabase.rpc('assembly_directory_activity', { p_offset: pageParam, p_page_size: 24, p_search: debouncedSearch, p_sort: sort }).abortSignal(signal);
      if (error) throw new Error('Could not load the Assembly. Please retry.');
      return data || [];
    },
    getNextPageParam: (last, all) => last.length === 24 ? all.length * 24 : undefined,
  });
  const members = useMemo(() => directoryQuery.data?.pages.flat() || [], [directoryQuery.data]);
  const loading = directoryQuery.isPending;
  const directoryError = directoryQuery.error?.message || '';
  const requestsQuery = useQuery({ queryKey: ['teamRequests', user.id], queryFn: () => loadTeamRequests(user.id), staleTime: 30_000,
    refetchOnWindowFocus: true });
  const myTeamQuery = useQuery({ queryKey: ['myTeam', user.id], queryFn: loadMyTeam, staleTime: 30_000, refetchOnWindowFocus: true });
  const myTeam = myTeamQuery.data;
  const teamData = requestsQuery.data || { requests: [], people: {} };
  const teamLoading = requestsQuery.isPending;
  const [teamError, setTeamError] = useState('');
  const [teamTarget, setTeamTarget] = useState(null);
  const [profileTarget, setProfileTarget] = useState(null);
  const [activeBuilders, setActiveBuilders] = useState(1);
  const [onlineIds, setOnlineIds] = useState([]);
  const [rankedOnlineIds, setRankedOnlineIds] = useState([]);
  const latestOnlineIds = useRef([]);
  const lastRankChange = useRef(0);
  const visibleMembers = useMemo(() => {
    if (sort !== 'active' || !rankedOnlineIds.length) return members;
    const online = new Set(rankedOnlineIds);
    return [...members].sort((a, b) => Number(online.has(b.id)) - Number(online.has(a.id)));
  }, [members, rankedOnlineIds, sort]);
  const onlineSet = useMemo(() => new Set(onlineIds), [onlineIds]);
  const memberListRef = useRef(null);
  const priorPositions = useRef(new Map());
  const priorExpandedId = useRef(null);
  const [teamBusyId, setTeamBusyId] = useState('');
  const [copied, setCopied] = useState(false);
  const [showIntro, setShowIntro] = useState(!introSeen);
  const introSaved = useRef(false);
  const assembly = route === '#assembly';
  const submission = route === '#submission';
  const admin = route === '#admin' && profile.is_admin;
  const promptRoute = route === '#prompt';
  const questionsRoute = route.startsWith('#questions');
  const eventQuery = useQuery({ queryKey: ['eventPublic', user.id], queryFn: ({ signal }) => loadEventSnapshot(signal),
    staleTime: 60_000, refetchInterval: 120_000, refetchOnWindowFocus: true });
  const refreshEvent = useCallback(() => queryClient.invalidateQueries({ queryKey: ['eventPublic', user.id] }), [queryClient, user.id]);
  const questionNotifications = useQuery({ queryKey: ['qa', 'notifications', user.id], queryFn: async ({ signal }) => {
    const { data, error: notificationError } = await supabase.rpc('qa_notification_snapshot').abortSignal(signal);
    if (notificationError) return [];
    return data || [];
  }, staleTime: 60_000, refetchInterval: 120_000, refetchOnWindowFocus: true });
  const bellItems = useMemo(() => [...(eventQuery.data?.announcements || []), ...(questionNotifications.data || []).map((item) => ({
    id: `q:${item.id}`, title: item.title, description: item.kind === 'support' ? 'Open your private support conversation.' : 'Open the discussion.',
    publish_at: item.created_at, read_at: item.read_at, link_url: item.kind === 'support' ? `#questions/support/${item.ticket_id}` : `#questions/q/${item.question_id}`,
  }))].sort((a, b) => Date.parse(b.publish_at) - Date.parse(a.publish_at)), [eventQuery.data, questionNotifications.data]);
  const markAnnouncements = async (ids, dismiss) => {
    const qaIds = ids.filter((id) => String(id).startsWith('q:')).map((id) => Number(String(id).slice(2)));
    const eventIds = ids.filter((id) => !String(id).startsWith('q:'));
    if (qaIds.length) { const { error: qaError } = await supabase.rpc('qa_mark_notifications', { p_ids: qaIds }); if (qaError) setError('Could not mark notifications as read.'); else queryClient.invalidateQueries({ queryKey: ['qa', 'notifications', user.id] }); }
    if (eventIds.length) { const { error: markError } = await supabase.rpc('mark_event_announcements', { p_ids: eventIds, p_dismiss: dismiss }); if (markError) setError('Could not update announcements. Please retry.'); else refreshEvent(); }
  };
  const hasPendingRequest = (memberId) => teamData.requests.some((request) => request.status === 'pending' && ((request.sender_id === user.id && request.recipient_id === memberId) || (request.recipient_id === user.id && request.sender_id === memberId)));
  useLayoutEffect(() => {
    const list = memberListRef.current;
    if (!list) { priorPositions.current = new Map(); return; }
    const cards = [...list.querySelectorAll('[data-member-id]')].slice(0, 80);
    const next = new Map(cards.map((card) => [card.dataset.memberId, card.getBoundingClientRect().top]));
    if (priorExpandedId.current === profileTarget?.id && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      cards.forEach((card) => {
        const before = priorPositions.current.get(card.dataset.memberId);
        const delta = before === undefined ? 0 : before - next.get(card.dataset.memberId);
        if (card.animate && Math.abs(delta) > 2 && Math.abs(delta) < window.innerHeight * 2) {
          card.animate([{ transform: `translateY(${delta}px)` }, { transform: 'translateY(0)' }], { duration: 450, easing: 'cubic-bezier(.22,1,.36,1)' });
        }
      });
    }
    priorPositions.current = next;
    priorExpandedId.current = profileTarget?.id;
  }, [visibleMembers, profileTarget?.id]);
  useEffect(() => { window.localStorage.setItem('axolotl.sidebar.expanded', String(sidebarExpanded)); }, [sidebarExpanded]);
  useEffect(() => {
    const channel = supabase.channel('dashboard-presence', { config: { presence: { key: user.id } } });
    channel.on('presence', { event: 'sync' }, () => {
      const ids = Object.keys(channel.presenceState());
      latestOnlineIds.current = ids;
      setOnlineIds(ids);
      setActiveBuilders(ids.length);
      if (!lastRankChange.current) { setRankedOnlineIds(ids); lastRankChange.current = Date.now(); }
    }).subscribe((status) => { if (status === 'SUBSCRIBED' && !document.hidden) channel.track({ online_at: new Date().toISOString() }); });
    const visibility = () => { if (document.hidden) channel.untrack(); else channel.track({ online_at: new Date().toISOString() }); };
    document.addEventListener('visibilitychange', visibility);
    const reorder = window.setInterval(() => {
      const next = latestOnlineIds.current;
      setRankedOnlineIds((previous) => previous.length === next.length && previous.every((id, index) => id === next[index]) ? previous : next);
      lastRankChange.current = Date.now();
    }, 20_000);
    return () => { document.removeEventListener('visibilitychange', visibility); window.clearInterval(reorder); supabase.removeChannel(channel); };
  }, [user.id]);
  useEffect(() => {
    let lastTouch = 0;
    const touch = () => {
      if (document.hidden || Date.now() - lastTouch < 60_000) return;
      lastTouch = Date.now();
      supabase.rpc('touch_my_activity').then(() => {});
    };
    touch();
    const timer = window.setInterval(touch, 120_000);
    document.addEventListener('visibilitychange', touch);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', touch); };
  }, [user.id]);
  useEffect(() => {
    if (!assembly) return undefined;
    const timer = window.setInterval(() => setActivityNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, [assembly]);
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
    const query = window.matchMedia('(min-width: 768px)');
    const update = () => setWideScreen(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    const channel = supabase.channel(`team-requests-${user.id}`);
    const refresh = () => {
      queryClient.invalidateQueries({ queryKey: ['teamRequests', user.id] });
      queryClient.invalidateQueries({ queryKey: ['myTeam', user.id] });
      queryClient.invalidateQueries({ queryKey: ['assembly', user.id] });
      queryClient.invalidateQueries({ queryKey: ['showdown', user.id] });
    };
    channel.on('postgres_changes', { event: '*', schema: 'public', table: 'team_requests', filter: `sender_id=eq.${user.id}` }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'team_requests', filter: `recipient_id=eq.${user.id}` }, refresh).subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user.id, queryClient]);
  const sendRequest = async (note) => {
    const sent = await sendTeamRequest(user.id, teamTarget.id, note);
    queryClient.setQueryData(['teamRequests', user.id], (current) => ({ requests: [sent, ...(current?.requests || [])], people: { ...current?.people, [teamTarget.id]: teamTarget } }));
    setTeamTarget(null);
  };
  const respondRequest = async (id, status) => {
    setTeamBusyId(id);
    setTeamError('');
    try {
      const updated = await respondToTeamRequest(id, status);
      queryClient.setQueryData(['teamRequests', user.id], (current) => ({ ...current, requests: (current?.requests || []).map((request) => request.id === id ? updated : request) }));
      if (status === 'accepted') {
        queryClient.invalidateQueries({ queryKey: ['assembly', user.id] });
        queryClient.invalidateQueries({ queryKey: ['myTeam', user.id] });
        queryClient.invalidateQueries({ queryKey: ['showdown', user.id] });
      }
    } catch (failure) { setTeamError(failure.message); }
    finally { setTeamBusyId(''); }
  };
  const leave = async () => {
    setBusy(true);
    const result = await onSignOut();
    if (result.error) { setError(result.error); setBusy(false); }
  };
  const copyReferral = async () => {
    try {
      await navigator.clipboard.writeText(referralUrl(profile.referral_code));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch { setError('Could not copy the link. Please try again.'); }
  };

  return <main className={`min-h-screen text-[#171717] ${assembly ? 'bg-[#f5f3ef]' : 'bg-[#F8F4EB]'}`}>
    <div className="dashboard-shell flex min-h-screen w-full flex-col lg:flex-row">
      <div className="dashboard-mobile-header relative flex items-center justify-between bg-[#111317] px-4 py-3 text-white lg:hidden"><button type="button" onClick={() => go('')} className="font-chello text-2xl">AXOLOTL</button><button type="button" onClick={() => setDrawerOpen(true)} aria-label="Open dashboard navigation" aria-expanded={drawerOpen} className="rounded-xl p-2 hover:bg-white/10"><Menu className="h-5 w-5" /></button>{showIntro && <div role="status" className="absolute right-3 top-full z-30 mt-2 max-w-56 rounded-xl bg-[#111317] px-3 py-2 text-xs font-medium shadow-lg">Find builders and chat in Assembly.</div>}</div>
      {drawerOpen && !wideScreen && <button type="button" aria-label="Close dashboard navigation" onClick={() => setDrawerOpen(false)} className="fixed inset-0 z-40 bg-[#080b0d]/50 backdrop-blur-[2px] lg:hidden" />}
      <aside aria-label="Dashboard navigation panel" aria-hidden={!wideScreen && !drawerOpen} className={`dashboard-sidebar fixed inset-y-0 left-0 z-50 flex w-[min(84vw,280px)] shrink-0 flex-col bg-[#111317] px-3 py-6 text-white shadow-2xl transition-[transform,width,visibility] duration-300 ease-out lg:sticky lg:top-0 lg:h-screen lg:visible lg:translate-x-0 lg:shadow-none ${drawerOpen ? 'visible translate-x-0' : 'invisible -translate-x-full'} ${sidebarExpanded ? 'lg:w-[280px]' : 'lg:w-[92px]'}`}>
        <div className={`flex items-center justify-between gap-1 ${sidebarExpanded ? '' : 'lg:justify-center'}`}><button type="button" onClick={() => go('')} aria-label="Visit AXOLOTL site" className={`min-w-0 items-center rounded-xl px-1 py-1 text-left focus-visible:outline-2 focus-visible:outline-white ${sidebarExpanded ? 'flex' : 'flex lg:hidden'}`}><span className="truncate font-chello text-[1.7rem] leading-none">AXOLOTL</span></button><button type="button" onClick={() => setDrawerOpen(false)} aria-label="Close navigation" className="rounded-lg p-1.5 hover:bg-white/10 lg:hidden"><X className="h-5 w-5" /></button><button type="button" onClick={() => setSidebarExpanded((expanded) => !expanded)} aria-label={sidebarExpanded ? 'Collapse sidebar' : 'Expand sidebar'} title={sidebarExpanded ? 'Collapse sidebar' : 'Expand sidebar'} className="hidden rounded-lg p-1.5 text-white/55 transition hover:bg-white/10 hover:text-white lg:flex">{sidebarExpanded ? <PanelLeftClose className="h-5 w-5" /> : <PanelLeftOpen className="h-5 w-5" />}</button></div>
        <nav aria-label="Dashboard" className="mt-10 flex flex-col gap-2">
          <button type="button" onClick={() => go('#projects')} title="Home" aria-label="Home" aria-current={!assembly && !submission && !admin && !promptRoute && !questionsRoute ? 'page' : undefined} className={`flex min-h-[52px] items-center gap-3 rounded-[14px] px-4 text-left text-[17px] font-medium transition ${sidebarExpanded ? '' : 'lg:justify-center'} ${!assembly && !submission && !admin && !promptRoute && !questionsRoute ? 'bg-white text-[#111317]' : 'text-white/80 hover:bg-white/10 hover:text-white'}`}><Home className="h-[22px] w-[22px] shrink-0" /><span className={sidebarExpanded ? '' : 'lg:hidden'}>Home</span></button>
          <button type="button" onClick={() => go('#assembly')} title="Assembly" aria-label="Assembly" aria-current={assembly ? 'page' : undefined} className={`flex min-h-[52px] items-center gap-3 rounded-[14px] px-4 text-left text-[17px] font-medium transition ${sidebarExpanded ? '' : 'lg:justify-center'} ${assembly ? 'bg-white text-[#111317]' : 'text-white/80 hover:bg-white/10 hover:text-white'}`}><UsersRound className="h-[22px] w-[22px] shrink-0" /><span className={sidebarExpanded ? '' : 'lg:hidden'}>Assembly</span></button>
          {showIntro && <p role="status" className={`rounded-lg bg-white/10 px-3 py-2 text-[11px] leading-4 text-white/80 ${sidebarExpanded ? 'hidden lg:block' : 'hidden'}`}>Find builders and chat here.</p>}
          <button type="button" onClick={() => go('#submission')} title="Showdown" aria-label="Showdown" aria-current={submission ? 'page' : undefined} className={`flex min-h-[52px] items-center gap-3 rounded-[14px] px-4 text-left text-[17px] font-medium transition ${sidebarExpanded ? '' : 'lg:justify-center'} ${submission ? 'bg-white text-[#111317]' : 'text-white/80 hover:bg-white/10 hover:text-white'}`}><Presentation className="h-[22px] w-[22px] shrink-0" /><span className={sidebarExpanded ? '' : 'lg:hidden'}>Showdown</span></button>
          <button type="button" onClick={() => go('#questions')} title="Questions" aria-label="Questions" aria-current={questionsRoute ? 'page' : undefined} className={`flex min-h-[52px] items-center gap-3 rounded-[14px] px-4 text-left text-[17px] font-medium transition ${sidebarExpanded ? '' : 'lg:justify-center'} ${questionsRoute ? 'bg-white text-[#111317]' : 'text-white/80 hover:bg-white/10 hover:text-white'}`}><MessageCircleQuestion className="h-[22px] w-[22px] shrink-0" /><span className={sidebarExpanded ? '' : 'lg:hidden'}>Questions</span></button>
          {profile.is_admin && <button type="button" onClick={() => go('#admin')} title="Registrations" aria-label="Registrations" aria-current={admin ? 'page' : undefined} className={`flex min-h-[52px] items-center gap-3 rounded-[14px] px-4 text-left text-[17px] font-medium transition ${sidebarExpanded ? '' : 'lg:justify-center'} ${admin ? 'bg-white text-[#111317]' : 'text-white/80 hover:bg-white/10 hover:text-white'}`}><ShieldCheck className="h-[22px] w-[22px] shrink-0" /><span className={sidebarExpanded ? '' : 'lg:hidden'}>Registrations</span></button>}
        </nav>
        <div className="mt-auto border-t border-white/10 pt-4"><button type="button" onClick={() => go('#setup')} title="Edit profile" aria-label="Edit profile" className={`flex w-full min-w-0 items-center gap-2.5 rounded-xl p-1.5 text-left hover:bg-white/10 ${sidebarExpanded ? '' : 'lg:justify-center'}`}><Portrait member={ownProfile} size="h-9 w-9" /><span className={`min-w-0 flex-1 ${sidebarExpanded ? '' : 'lg:hidden'}`}><span className="flex min-w-0 items-center gap-1.5 text-xs font-bold"><span className="truncate">{profile.full_name}</span>{profile.is_admin && <AdminBadge compact />}</span><span className="block text-[10px] text-white/40">Edit profile</span></span>{sidebarExpanded && <Pencil className="h-3.5 w-3.5 text-white/50" />}</button><button type="button" onClick={leave} disabled={busy} aria-label="Log out" title="Log out" className={`mt-2 flex h-10 w-full items-center gap-2 rounded-xl px-3 text-white/55 hover:bg-white/10 disabled:opacity-50 ${sidebarExpanded ? '' : 'lg:justify-center'}`}><LogOut className="h-4 w-4" /><span className={`text-xs font-semibold ${sidebarExpanded ? '' : 'lg:hidden'}`}>Log out</span></button></div>
      </aside>

      <div className="dashboard-content min-w-0 flex-1 px-4 py-7 sm:px-7 lg:px-10 lg:py-10">
        <header className="dashboard-header flex flex-wrap items-start justify-between gap-3"><h1 className="font-malevice font-black text-[clamp(2.8rem,5vw,4.75rem)] leading-[1.05]">{promptRoute ? 'THE PROMPT.' : submission ? 'SHOWDOWN.' : questionsRoute ? 'QUESTIONS.' : assembly ? 'ASSEMBLY.' : admin ? 'ADMIN.' : <><span className="dashboard-greeting-comma">HEY,</span> {profile.full_name.split(' ')[0].toUpperCase()}.</>}</h1><div className="flex items-center gap-3"><NotificationBell announcements={bellItems} onMark={markAnnouncements} /><button type="button" onClick={() => navigateTo('')} className="inline-flex min-h-9 items-center gap-1.5 px-1 py-2 text-[17px] font-semibold transition hover:text-[#0b807b]">Visit site <ArrowRight className="h-5 w-5" /></button></div></header>

        <Suspense fallback={null}>{!['paid', 'comped', 'exempt'].includes(payment?.status) && !promptRoute && <div className="mt-6"><RegistrationPayment user={user} onPaid={onPaymentConfirmed} compact /></div>}
        {promptRoute ? <PromptPage snapshot={eventQuery.data} /> : admin ? <AdminRegistrations currentUserId={user.id} /> : questionsRoute ? <QuestionsPage user={user} profile={profile} route={route} /> : submission ? <ShowdownPage user={user} profile={profile} payment={payment} /> : assembly ? <div className="mt-7">
          <div className="flex items-end justify-between gap-3"><div><h2 className="text-lg font-extrabold">Meet the builders</h2></div><span className="rounded-full bg-[#e9efd6] px-3 py-1.5 text-[11px] font-extrabold text-[#536d32]">{members.length}{directoryQuery.hasNextPage ? '+' : ''} shown</span></div>
          <TeamRoster userId={user.id} />
          <div className="mt-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
            <label className="block max-w-sm"><span className="sr-only">Search builders</span><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search builders" className="w-full rounded-[14px] border-2 border-[#171717] bg-white px-4 py-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[#0b6a6d]" /></label>
            <label className="relative block"><span className="sr-only">Sort builders</span><select value={sort} onChange={(event) => setSort(event.target.value)} className="min-h-[44px] w-full appearance-none rounded-[14px] border-2 border-[#171717] bg-white py-2 pl-4 pr-10 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-[#0b6a6d] sm:w-[185px]"><option value="active">Active first</option><option value="recent">Last active</option><option value="name">Name A–Z</option><option value="newest">Newest joined</option></select><ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2" /></label>
          </div>
          <div role="tablist" aria-label="Assembly view" className="mt-5 grid grid-cols-2 rounded-xl bg-[#e9ede6] p-1 md:hidden"><button type="button" role="tab" aria-selected={mobileView === 'people'} onClick={() => setMobileView('people')} className={`rounded-lg py-2.5 text-xs font-bold ${mobileView === 'people' ? 'bg-white shadow-sm' : 'text-[#6c7971]'}`}>People</button><button type="button" role="tab" aria-selected={mobileView === 'chat'} onClick={() => setMobileView('chat')} className={`rounded-lg py-2.5 text-xs font-bold ${mobileView === 'chat' ? 'bg-white shadow-sm' : 'text-[#6c7971]'}`}>Chat</button></div>
          <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(320px,360px)] xl:grid-cols-[minmax(0,1fr)_minmax(340px,390px)]">
            <section aria-label="Registered members" className={`${mobileView === 'chat' ? 'hidden lg:block' : ''}`}>
              {loading ? <div className="rounded-[1.5rem] bg-white p-8 text-sm text-[#68766e]">Loading members…</div> : directoryError && !members.length ? <div role="alert" className="rounded-[1.5rem] bg-white p-8 text-sm text-[#a33e3e]">{directoryError} <button type="button" onClick={() => directoryQuery.refetch()} className="underline">Retry</button></div> : members.length ? <div ref={memberListRef} className="grid gap-6">{visibleMembers.map((member) => { const expanded = profileTarget?.id === member.id; return <div key={member.id} data-member-id={member.id} className="min-w-0"><MemberCard member={member} currentUserId={user.id} onTeamUp={setTeamTarget} onView={() => setProfileTarget((current) => current?.id === member.id ? null : member)} expanded={expanded} pendingRequest={hasPendingRequest(member.id)} teamName={member.team_name} online={onlineSet.has(member.id)} now={activityNow} canTeamUp={(profile.is_admin || ['paid', 'comped', 'exempt'].includes(payment?.status)) && member.registration_status !== 'pending' && !member.team_name && !myTeamQuery.isPending && !myTeamQuery.isError && (!myTeam || (myTeam.leader_id === user.id && myTeam.members.length < 3 && !myTeam.roster_locked))} /><div className={`grid transition-[grid-template-rows,opacity,margin] duration-300 ease-out motion-reduce:transition-none ${expanded ? 'mt-5 grid-rows-[1fr] opacity-100' : 'mt-0 grid-rows-[0fr] opacity-0'}`} aria-hidden={!expanded} inert={!expanded ? '' : undefined}><div className="min-h-0 overflow-hidden"><MemberProfilePanel member={member} currentUserId={user.id} pendingRequest={hasPendingRequest(member.id)} onClose={() => setProfileTarget(null)} onTeamUp={setTeamTarget} online={onlineSet.has(member.id)} now={activityNow} canTeamUp={(profile.is_admin || ['paid', 'comped', 'exempt'].includes(payment?.status)) && member.registration_status !== 'pending' && !member.team_name && !myTeamQuery.isPending && !myTeamQuery.isError && (!myTeam || (myTeam.leader_id === user.id && myTeam.members.length < 3 && !myTeam.roster_locked))} /></div></div></div>; })}{directoryQuery.hasNextPage && <button type="button" disabled={directoryQuery.isFetchingNextPage} onClick={() => directoryQuery.fetchNextPage()} className="mx-auto rounded-full border-2 border-[#171717] bg-white px-6 py-2.5 text-sm font-bold disabled:opacity-50">{directoryQuery.isFetchingNextPage ? 'Loading…' : 'Show more builders'}</button>}</div> : <div className="rounded-[1.5rem] border border-dashed border-[#cadbd2] bg-white p-9 text-center text-sm text-[#68766e]">{search ? 'No builders found.' : 'No builders yet.'}</div>}
            </section>
            {(wideScreen || mobileView === 'chat') && <div className="lg:sticky lg:top-6"><AssemblyChat user={user} members={members} activeBuilders={activeBuilders} /></div>}
          </div>
        </div> : <div className="mt-7 space-y-5">
          <DashboardPromptCard snapshot={eventQuery.data} refresh={refreshEvent} />
          <DashboardAnnouncements announcements={eventQuery.data?.announcements || []} onMark={markAnnouncements} />
          <div className="dashboard-top-grid grid gap-4 md:grid-cols-2 xl:grid-cols-3 lg:gap-5">
            <section className="min-h-[185px] rounded-[22px] border-[2px] border-[#171717] bg-[#FFE585] p-7">
              <h2 className="text-[20px] font-semibold">The event</h2>
              <p className="mt-4 font-malevice font-black text-[clamp(2rem,3vw,2.7rem)] leading-none">12+12 HOURS.</p>
            </section>
            <section className="min-h-[185px] rounded-[22px] border-[2px] border-[#171717] bg-[#F5CBE0] p-7">
              <h2 className="text-[20px] font-semibold">Your profile</h2>
              <p className="mt-4 break-words font-malevice font-black text-[clamp(1.8rem,2.8vw,2.6rem)] leading-none">{profile.full_name.toUpperCase()} {profile.is_admin && <AdminBadge />}</p>
              <button type="button" onClick={() => navigateTo('#setup')} className="mt-4 inline-flex items-center gap-2 text-[18px] font-semibold hover:underline">Edit details <ArrowRight className="h-5 w-5" /></button>
            </section>
            <section className="min-h-[185px] rounded-[22px] border-[2px] border-[#171717] bg-[#D6E8C4] p-7">
              <h2 className="text-[20px] font-semibold">Your people</h2>
              <p className="mt-4 font-malevice font-black text-[clamp(2rem,3vw,2.7rem)] leading-none">ASSEMBLY.</p>
              <button type="button" onClick={() => navigateTo('#assembly')} className="mt-4 inline-flex items-center gap-2 text-[18px] font-semibold hover:underline">Meet the builders <ArrowRight className="h-5 w-5" /></button>
            </section>
          </div>
          <div className="dashboard-middle-grid mt-5 grid gap-4 xl:grid-cols-[1.08fr_.92fr] lg:gap-5">
            <section className="min-h-[245px] rounded-[22px] border-[2px] border-[#171717] p-7" style={{ background: ['paid', 'comped', 'exempt'].includes(payment?.status) ? profileTint(profileColorFor(profile)) : 'linear-gradient(135deg,#f0f0f0,#c9c9c9)' }}>
              <h2 className="text-[20px] font-semibold">Your corner</h2>
              <span className={`mt-2 inline-block rounded-full border px-3 py-1 text-xs font-bold ${['paid', 'comped', 'exempt'].includes(payment?.status) ? 'border-[#326b48] bg-[#e7f6e8] text-[#245d3b]' : 'border-[#555]'}`}>{['paid', 'comped', 'exempt'].includes(payment?.status) ? 'Place confirmed' : 'Registration pending'}</span>
              <div className="mt-4 flex flex-wrap items-center gap-5 sm:flex-nowrap">
                <div className="ticket-avatar"><Portrait member={ownProfile} size="h-24 w-24 md:h-28 md:w-28 min-[1200px]:h-[132px] min-[1200px]:w-[132px]" /></div>
                <div className="min-w-0">
                  <h3 className="break-words font-malevice font-black text-[clamp(1.8rem,2.7vw,2.5rem)] leading-none">{profile.full_name}</h3>
                  <div className="mt-2 text-[19px]"><SkillPlain value={profile.skill_level} /></div>
                  {(profile.social_links || []).length > 0 && <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">{profile.social_links.map((url) => <SocialLink key={url} url={url} bare />)}</div>}
                </div>
              </div>
              <button type="button" onClick={copyReferral} className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-[#171717] hover:underline"><Copy className="h-4 w-4" />{copied ? 'Copied invite link' : 'Copy invite link'}</button>
              {payment?.status === 'paid' && payment.razorpay_payment_id && <details className="mt-3 text-xs"><summary className="cursor-pointer font-bold">Payment confirmation</summary><p className="mt-2">₹799 paid · {payment.paid_at ? new Date(payment.paid_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }) + ' IST' : 'Confirmed'}</p><p className="mt-1 break-all">Payment reference: {payment.razorpay_payment_id}</p></details>}
            </section>
            <section className="min-h-[245px] rounded-[22px] border-[2px] border-[#171717] bg-[#151515] p-7 text-white">
              <h2 className="text-[20px] font-semibold">Jump in</h2>
              <p className="mt-4 font-malevice font-black text-[clamp(2rem,3vw,2.8rem)] leading-none">MAKE IT TOGETHER.</p>
              <button type="button" onClick={() => navigateTo('#assembly')} className="mt-7 inline-flex min-h-[55px] items-center gap-2 rounded-[16px] bg-[#F8F4EB] px-5 text-[18px] font-semibold text-[#151515] transition hover:translate-x-0.5"><span>Open Assembly</span><ArrowRight className="h-5 w-5" /></button>
            </section>
          </div>
          <TeamRequestsPanel user={user} requests={teamData.requests} people={teamData.people} loading={teamLoading} error={teamError} onRespond={respondRequest} busyId={teamBusyId} canTeamUp={(profile.is_admin || ['paid', 'comped', 'exempt'].includes(payment?.status)) && !myTeamQuery.isPending && !myTeamQuery.isError && !myTeam} />
        </div>}</Suspense>
        {error && !assembly && <p role="alert" className="mt-5 text-sm text-[#a33e3e]">{error}</p>}
      </div>
    </div>
    {teamTarget && <TeamUpDialog member={teamTarget} onClose={() => setTeamTarget(null)} onSend={sendRequest} />}
  </main>;
}
