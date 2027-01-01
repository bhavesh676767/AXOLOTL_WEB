import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, Clock3, ExternalLink, ImagePlus, Pencil, UsersRound } from 'lucide-react';
import { supabase } from '../lib/supabase';

const BANNER_WIDTH = 1200;
const BANNER_HEIGHT = 675;
const MAX_BANNER_BYTES = 2 * 1024 * 1024;
const confirmed = (payment, admin) => admin || ['paid', 'comped', 'exempt'].includes(payment?.status);
const dateInput = (value) => value ? new Date(new Date(value).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';
const toIso = (value) => value ? new Date(value).toISOString() : null;
const bannerUrl = (path) => supabase.storage.from('game-banners').getPublicUrl(path).data.publicUrl;
const displayTime = (value) => value ? new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'Not set';
const getPhase = (schedule) => {
  const now = Date.now();
  if (!schedule?.submissions_start_at || now < Date.parse(schedule.submissions_start_at)) return 'waiting';
  if (!schedule.submissions_end_at || now < Date.parse(schedule.submissions_end_at)) return 'submissions';
  if (!schedule.voting_start_at || now < Date.parse(schedule.voting_start_at)) return 'between';
  if (!schedule.voting_end_at || now < Date.parse(schedule.voting_end_at)) return 'voting';
  return 'finished';
};

async function loadShowdown(userId) {
  const [schedule, teams, memberships, games, vote] = await Promise.all([
    supabase.from('showdown_schedule').select('*').single(),
    supabase.from('jam_teams').select('id,name,updated_at'),
    supabase.from('jam_team_members').select('user_id,team_id,joined_at'),
    supabase.from('game_submissions').select('*').order('created_at', { ascending: true }).limit(300),
    supabase.from('showdown_votes').select('game_id').eq('voter_id', userId).maybeSingle(),
  ]);
  for (const result of [schedule, teams, memberships, games, vote]) if (result.error) throw new Error('Could not load Showdown. Please retry.');
  const phase = getPhase(schedule.data);
  let results = [];
  if (phase === 'finished') {
    const result = await supabase.rpc('showdown_results');
    if (!result.error) results = result.data || [];
  }
  return { schedule: schedule.data, teams: teams.data || [], memberships: memberships.data || [], games: games.data || [], vote: vote.data?.game_id || null, results };
}

function ScheduleControls({ schedule, onSaved }) {
  const [values, setValues] = useState({ submissions_start_at: '', submissions_end_at: '', voting_start_at: '', voting_end_at: '' });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => setValues({
    submissions_start_at: dateInput(schedule?.submissions_start_at),
    submissions_end_at: dateInput(schedule?.submissions_end_at),
    voting_start_at: dateInput(schedule?.voting_start_at),
    voting_end_at: dateInput(schedule?.voting_end_at),
  }), [schedule]);
  const save = async (next, overrides = {}) => {
    setBusy(true); setMessage('');
    try {
      const exactOrEdited = (key) => schedule?.[key] && dateInput(schedule[key]) === next[key]
        ? schedule[key] : toIso(next[key]);
      const payload = { ...{
        p_submissions_start_at: exactOrEdited('submissions_start_at'),
        p_submissions_end_at: exactOrEdited('submissions_end_at'),
        p_voting_start_at: exactOrEdited('voting_start_at'),
        p_voting_end_at: exactOrEdited('voting_end_at'),
      }, ...overrides };
      const { error } = await supabase.rpc('set_showdown_schedule', payload);
      if (error) throw new Error(error.message || 'Could not save the schedule.');
      setValues(next);
      setMessage('Schedule saved.');
      onSaved();
    } catch (failure) { setMessage(failure.message); }
    finally { setBusy(false); }
  };
  const now = () => dateInput(new Date().toISOString());
  return <section className="rounded-[22px] border-2 border-[#171717] bg-[#f8df71] p-5 sm:p-7">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-malevice text-2xl font-black">Showdown controls</h2><span className="rounded-full border border-[#171717] px-3 py-1 text-xs font-bold">Admins</span></div>
    <p className="mt-2 text-sm">Times use your device’s local timezone. Leaving an end time blank keeps that phase open.</p>
    <div className="mt-5 grid gap-3 sm:grid-cols-2">{[
      ['submissions_start_at','Submissions start'],['submissions_end_at','Submissions end'],
      ['voting_start_at','Voting starts'],['voting_end_at','Voting ends'],
    ].map(([key,label]) => <label key={key} className="text-sm font-bold">{label}<input type="datetime-local" value={values[key]} onChange={(event) => setValues((old) => ({ ...old, [key]: event.target.value }))} className="mt-1 block w-full rounded-xl border-2 border-[#171717] bg-[#fffaf0] px-3 py-2 text-sm" /></label>)}</div>
    <div className="mt-5 flex flex-wrap gap-2"><button disabled={busy} onClick={() => save(values)} className="rounded-xl border-2 border-[#171717] bg-[#111317] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">Save schedule</button>
      <button disabled={busy} onClick={() => { const instant = new Date().toISOString(); save({ ...values, submissions_start_at: dateInput(instant), submissions_end_at: '', voting_start_at: '', voting_end_at: '' }, { p_submissions_start_at: instant }); }} className="rounded-xl border-2 border-[#171717] bg-white px-4 py-2.5 text-sm font-bold disabled:opacity-50">Start submissions now</button>
      <button disabled={busy || !schedule?.submissions_start_at} onClick={() => { const instant = new Date().toISOString(); save({ ...values, submissions_end_at: dateInput(instant), voting_start_at: '', voting_end_at: '' }, { p_submissions_end_at: instant }); }} className="rounded-xl border-2 border-[#171717] bg-white px-4 py-2.5 text-sm font-bold disabled:opacity-50">End submissions now</button>
      <button disabled={busy || !values.submissions_end_at} onClick={() => { const end = schedule?.submissions_end_at && dateInput(schedule.submissions_end_at) === values.submissions_end_at ? schedule.submissions_end_at : toIso(values.submissions_end_at); save({ ...values, voting_start_at: values.submissions_end_at, voting_end_at: '' }, { p_submissions_end_at: end, p_voting_start_at: end }); }} className="rounded-xl border-2 border-[#171717] bg-white px-4 py-2.5 text-sm font-bold disabled:opacity-50">Vote right after closing</button>
      <button disabled={busy || !schedule?.submissions_end_at || Date.parse(schedule.submissions_end_at) > Date.now()} onClick={() => { const instant = new Date().toISOString(); save({ ...values, voting_start_at: dateInput(instant), voting_end_at: '' }, { p_voting_start_at: instant }); }} className="rounded-xl border-2 border-[#171717] bg-white px-4 py-2.5 text-sm font-bold disabled:opacity-50">Start voting now</button>
      <button disabled={busy || !schedule?.voting_start_at} onClick={() => { const instant = new Date().toISOString(); save({ ...values, voting_end_at: dateInput(instant) }, { p_voting_end_at: instant }); }} className="rounded-xl border-2 border-[#171717] bg-white px-4 py-2.5 text-sm font-bold disabled:opacity-50">End voting now</button></div>
    {message && <p role="status" className="mt-3 text-sm font-semibold">{message}</p>}
  </section>;
}

function BannerPicker({ existingPath, onChange }) {
  const canvas = useRef(null);
  const [image, setImage] = useState(null);
  const [zoom, setZoom] = useState(100);
  const [position, setPosition] = useState({ x: 50, y: 50 });
  const [error, setError] = useState('');
  useEffect(() => {
    if (!image || !canvas.current) return;
    const context = canvas.current.getContext('2d');
    const scale = Math.max(BANNER_WIDTH / image.width, BANNER_HEIGHT / image.height) * zoom / 100;
    const width = image.width * scale;
    const height = image.height * scale;
    context.clearRect(0, 0, BANNER_WIDTH, BANNER_HEIGHT);
    context.drawImage(image, (BANNER_WIDTH - width) * position.x / 100, (BANNER_HEIGHT - height) * position.y / 100, width, height);
    canvas.current.toBlob((blob) => onChange(blob), 'image/webp', .85);
  }, [image, zoom, position.x, position.y, onChange]);
  const pick = (file) => {
    setError('');
    if (!file) return;
    if (!file.type.startsWith('image/')) { setError('Choose an image file.'); return; }
    if (file.size > MAX_BANNER_BYTES) { setError('That banner is over 2 MB. Choose a smaller file.'); return; }
    const objectUrl = URL.createObjectURL(file);
    const next = new Image();
    next.onload = () => { setImage(next); setZoom(100); setPosition({ x: 50, y: 50 }); URL.revokeObjectURL(objectUrl); };
    next.onerror = () => { setError('Could not open this image.'); URL.revokeObjectURL(objectUrl); };
    next.src = objectUrl;
  };
  return <div><label className="block text-sm font-bold">Game banner <span className="font-normal text-[#59625c]">1200 × 675 pixels · 16:9 · max 2 MB</span></label>
    <div className="mt-2 overflow-hidden rounded-[18px] border-2 border-[#171717] bg-[#e6e9e4]">
      <canvas ref={canvas} width={BANNER_WIDTH} height={BANNER_HEIGHT} className={`aspect-video w-full ${image ? 'block' : 'hidden'}`} />
      {!image && (existingPath ? <img src={bannerUrl(existingPath)} alt="Current game banner" className="aspect-video w-full object-cover" /> : <div className="flex aspect-video items-center justify-center gap-2 text-sm text-[#52615a]"><ImagePlus className="h-6 w-6" /> Choose a banner</div>)}
    </div>
    <input type="file" accept="image/*" onChange={(event) => pick(event.target.files?.[0])} className="mt-2 block w-full text-sm file:mr-3 file:rounded-full file:border-2 file:border-[#171717] file:bg-white file:px-4 file:py-2 file:font-bold" />
    {image && (image.width !== BANNER_WIDTH || image.height !== BANNER_HEIGHT) && <p className="mt-2 text-xs text-[#58645d]">Your image is {image.width} × {image.height}. Adjust the crop below; it will save at 1200 × 675.</p>}
    {image && <div className="mt-3 grid gap-3 sm:grid-cols-3"><label className="text-xs font-bold">Zoom <input type="range" min="100" max="200" value={zoom} onChange={(event) => setZoom(Number(event.target.value))} className="block w-full accent-[#111317]" /></label><label className="text-xs font-bold">Move left / right <input type="range" min="0" max="100" value={position.x} onChange={(event) => setPosition((old) => ({ ...old, x: Number(event.target.value) }))} className="block w-full accent-[#111317]" /></label><label className="text-xs font-bold">Move up / down <input type="range" min="0" max="100" value={position.y} onChange={(event) => setPosition((old) => ({ ...old, y: Number(event.target.value) }))} className="block w-full accent-[#111317]" /></label></div>}
    {error && <p role="alert" className="mt-2 text-sm font-semibold text-red-700">{error}</p>}
  </div>;
}

function GameForm({ user, profile, team, teammates, game, onSaved, onEditing }) {
  const [title, setTitle] = useState(game?.title || '');
  const [description, setDescription] = useState(game?.description || '');
  const [itchUrl, setItchUrl] = useState(game?.itch_url || '');
  const [githubUrl, setGithubUrl] = useState(game?.github_url || '');
  const [bannerBlob, setBannerBlob] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => { if (!game) return; setTitle(game.title); setDescription(game.description); setItchUrl(game.itch_url); setGithubUrl(game.github_url); }, [game?.id]);
  const submit = async (event) => {
    event.preventDefault(); setBusy(true); setMessage('');
    let uploadedPath = null;
    try {
      if (!bannerBlob && !game?.banner_path) throw new Error('Add a game banner.');
      if (bannerBlob) {
        if (bannerBlob.size > MAX_BANNER_BYTES) throw new Error('The adjusted banner is over 2 MB. Try a smaller image.');
        uploadedPath = `${user.id}/${crypto.randomUUID()}.webp`;
        const upload = await supabase.storage.from('game-banners').upload(uploadedPath, bannerBlob, { contentType: 'image/webp', upsert: false });
        if (upload.error) throw new Error('Could not upload the banner.');
      }
      const { error } = await supabase.rpc('save_showdown_game', { p_title: title.trim(), p_description: description.trim(), p_itch_url: itchUrl.trim(), p_github_url: githubUrl.trim(), p_banner_path: uploadedPath || game.banner_path });
      if (error) throw new Error(error.message || 'Could not submit the game.');
      setBannerBlob(null); setMessage('Game submitted. Your team can see it now.'); onEditing(false); onSaved();
    } catch (failure) {
      if (uploadedPath) await supabase.storage.from('game-banners').remove([uploadedPath]);
      setMessage(failure.message);
    } finally { setBusy(false); }
  };
  const field = 'mt-1 block w-full rounded-xl border-2 border-[#171717] bg-white px-4 py-3 text-sm outline-none transition focus:border-[#087b78]';
  return <section className="rounded-[22px] border-2 border-[#171717] bg-[#f8f4eb] p-5 sm:p-7"><h2 className="font-malevice text-2xl font-black">{game ? 'Edit your game' : 'Submit your game'}</h2>
    <p className="mt-2 text-sm">{team ? <><strong>{team.name}</strong> · {teammates.map((person) => person.full_name).join(', ')}</> : 'Solo entry'} · Submitting as {profile.full_name}</p>
    <form onSubmit={submit} onChange={() => onEditing(true)} className="mt-5 grid gap-4">
      <label className="text-sm font-bold">Game name<input required maxLength={100} minLength={2} value={title} onChange={(event) => setTitle(event.target.value)} className={field} /></label>
      <label className="text-sm font-bold">Game description<textarea required minLength={20} maxLength={2000} rows={4} value={description} onChange={(event) => setDescription(event.target.value)} className={field} /><span className="block text-right text-xs font-normal text-[#65716a]">{description.length}/2000</span></label>
      <div className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-bold">itch.io game link<input required type="url" placeholder="https://yourname.itch.io/your-game" value={itchUrl} onChange={(event) => setItchUrl(event.target.value)} className={field} /></label><label className="text-sm font-bold">GitHub repository<input required type="url" placeholder="https://github.com/you/repo" value={githubUrl} onChange={(event) => setGithubUrl(event.target.value)} className={field} /></label></div>
      <BannerPicker existingPath={game?.banner_path} onChange={setBannerBlob} />
      <button disabled={busy} className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border-2 border-[#171717] bg-[#111317] px-5 text-sm font-bold text-white transition hover:-translate-y-0.5 disabled:opacity-50">{busy ? 'Saving…' : game ? 'Save game' : 'Submit game'} <ArrowRight className="h-4 w-4" /></button>
    </form>{message && <p role="status" className="mt-3 text-sm font-semibold">{message}</p>}
  </section>;
}

export default function ShowdownPage({ user, profile, payment, members }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [clock, setClock] = useState(Date.now());
  const [teamName, setTeamName] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [editing, setEditing] = useState(false);
  const [activeEditors, setActiveEditors] = useState([]);
  const [busyVote, setBusyVote] = useState('');
  const refresh = async () => { try { setData(await loadShowdown(user.id)); setError(''); } catch (failure) { setError(failure.message); } };
  useEffect(() => {
    refresh();
    const phaseClock = setInterval(() => setClock(Date.now()), 15_000);
    const fallbackRefresh = setInterval(refresh, 5 * 60_000);
    return () => { clearInterval(phaseClock); clearInterval(fallbackRefresh); };
  }, [user.id]);
  useEffect(() => {
    const channel = supabase.channel('showdown-updates')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'game_submissions' }, (payload) => setData((old) => {
        if (!old) return old;
        const games = old.games.filter((game) => game.id !== (payload.new?.id || payload.old?.id));
        if (payload.new?.id) games.push(payload.new);
        games.sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
        return { ...old, games };
      }))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'showdown_schedule' }, (payload) => {
        if (payload.new?.id) setData((old) => old ? { ...old, schedule: payload.new } : old);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'jam_teams' }, (payload) => setData((old) => {
        if (!old) return old;
        const teams = old.teams.filter((team) => team.id !== (payload.new?.id || payload.old?.id));
        if (payload.new?.id) teams.push(payload.new);
        return { ...old, teams };
      }))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'jam_team_members' }, (payload) => setData((old) => {
        if (!old) return old;
        const memberships = old.memberships.filter((member) => member.user_id !== (payload.new?.user_id || payload.old?.user_id));
        if (payload.new?.user_id) memberships.push(payload.new);
        return { ...old, memberships };
      })).subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user.id]);
  const myMembership = data?.memberships.find((row) => row.user_id === user.id);
  const myTeam = data?.teams.find((row) => row.id === myMembership?.team_id);
  const teammates = data?.memberships.filter((row) => row.team_id === myTeam?.id).map((row) => members.find((member) => member.id === row.user_id) || { id: row.user_id, full_name: 'Builder' }) || [];
  const myGame = data?.games.find((game) => myTeam ? game.team_id === myTeam.id : !game.team_id && game.submitter_id === user.id);
  const phase = useMemo(() => { void clock; return getPhase(data?.schedule); }, [data?.schedule, clock]);
  useEffect(() => { if (phase === 'finished' && data?.games.length && !data.results.length) refresh(); }, [phase]);
  useEffect(() => { setTeamName(myTeam?.name || ''); }, [myTeam?.id, myTeam?.name]);
  useEffect(() => {
    if (!myTeam) return undefined;
    const channel = supabase.channel(`showdown-team-${myTeam.id}`, { config: { presence: { key: user.id } } });
    channel.on('presence', { event: 'sync' }, () => setActiveEditors(Object.entries(channel.presenceState()).filter(([id, states]) => id !== user.id && states.some((state) => state.editing)).map(([, states]) => states[0]?.name || 'A teammate')))
      .subscribe((status) => { if (status === 'SUBSCRIBED') channel.track({ editing, name: profile.full_name }); });
    return () => { supabase.removeChannel(channel); };
  }, [myTeam?.id, user.id, editing, profile.full_name]);
  const rename = async (event) => { event.preventDefault(); const { error: failure } = await supabase.rpc('rename_jam_team', { p_team_id: myTeam.id, p_name: teamName.trim() }); if (failure) setError(failure.message); else { setRenaming(false); refresh(); } };
  const vote = async (gameId) => { setBusyVote(gameId); setError(''); const result = await supabase.rpc('cast_showdown_vote', { p_game_id: gameId }); if (result.error) setError(result.error.message); else await refresh(); setBusyVote(''); };
  const names = (game) => game.team_id ? data.memberships.filter((row) => row.team_id === game.team_id).map((row) => members.find((person) => person.id === row.user_id)?.full_name || 'Builder').join(', ') : members.find((person) => person.id === game.submitter_id)?.full_name || 'Builder';
  const phaseLabel = { waiting: 'Coming soon', submissions: 'Submissions open', between: 'Submissions closed', voting: 'Voting open', finished: 'Results' }[phase];
  if (!data) return <div className="mt-7 rounded-[22px] border-2 border-[#171717] bg-white p-6 text-sm">{error ? <><p role="alert">{error}</p><button onClick={refresh} className="mt-3 font-bold underline">Retry</button></> : 'Loading Showdown…'}</div>;
  return <div className="mt-7 grid min-w-0 gap-5">
    {profile.is_admin && <ScheduleControls schedule={data?.schedule} onSaved={refresh} />}
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-malevice text-3xl font-black">THE SHOWDOWN.</h2><p className="mt-1 text-sm text-[#57645c]">Build it. Put it out there. Pick a favourite.</p></div><span className="rounded-full border-2 border-[#171717] bg-white px-4 py-2 text-xs font-bold">{phaseLabel || 'Loading…'}</span></div>
    {data?.schedule?.submissions_end_at && phase === 'submissions' && <p className="inline-flex items-center gap-2 text-sm font-semibold"><Clock3 className="h-4 w-4" /> Submissions close {displayTime(data.schedule.submissions_end_at)}</p>}
    {data?.schedule?.voting_start_at && phase === 'between' && <p className="inline-flex items-center gap-2 text-sm font-semibold"><Clock3 className="h-4 w-4" /> Voting starts {displayTime(data.schedule.voting_start_at)}</p>}
    {error && <p role="alert" className="rounded-xl border border-red-600 bg-red-50 p-4 text-sm font-semibold text-red-700">{error}</p>}
    {myTeam && <section className="rounded-[22px] border-2 border-[#171717] bg-[#d6e8c4] p-5 sm:p-6"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="flex items-center gap-2 text-sm font-semibold"><UsersRound className="h-4 w-4" /> Your team</p>{renaming ? <form onSubmit={rename} className="mt-2 flex gap-2"><input value={teamName} minLength={2} maxLength={60} onChange={(event) => setTeamName(event.target.value)} className="min-w-0 rounded-lg border-2 border-[#171717] bg-white px-3 py-2 text-sm" /><button className="rounded-lg border-2 border-[#171717] bg-[#111317] px-3 text-sm font-bold text-white">Save</button></form> : <h3 className="mt-1 font-malevice text-2xl font-black">{myTeam.name}</h3>}</div><button type="button" onClick={() => setRenaming(!renaming)} className="inline-flex items-center gap-2 rounded-full border-2 border-[#171717] bg-white px-3 py-2 text-xs font-bold"><Pencil className="h-3.5 w-3.5" /> {renaming ? 'Cancel' : 'Edit name'}</button></div><p className="mt-2 text-sm">{teammates.map((person) => person.full_name).join(' · ')}</p>{activeEditors.length > 0 && <p className="mt-3 text-xs font-bold text-[#116d55]">{activeEditors.join(', ')} {activeEditors.length === 1 ? 'is' : 'are'} preparing the team game now</p>}</section>}
    {phase === 'submissions' && (confirmed(payment, profile.is_admin) ? <GameForm user={user} profile={profile} team={myTeam} teammates={teammates} game={myGame} onSaved={refresh} onEditing={setEditing} /> : <div className="rounded-[22px] border-2 border-[#171717] bg-[#e2e2e2] p-6 text-sm">Confirm your registration to submit a game. You can still explore entries below.</div>)}
    {phase === 'waiting' && <p className="rounded-[22px] border-2 border-[#171717] bg-white p-6 text-sm">Submissions have not started yet.</p>}
    {phase === 'between' && <p className="rounded-[22px] border-2 border-[#171717] bg-white p-6 text-sm">Submissions are closed. Voting will open soon.</p>}
    <section><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="font-malevice text-2xl font-black">Games</h2><span className="text-sm font-semibold">{data?.games.length || 0} entries · earliest first</span></div>
      {!data ? <p className="text-sm">Loading games…</p> : data.games.length === 0 ? <p className="rounded-[22px] border-2 border-[#171717] bg-white p-8 text-sm">No games submitted yet.</p> : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{data.games.map((game) => {
        const own = game.submitter_id === user.id || (game.team_id && game.team_id === myTeam?.id);
        const team = data.teams.find((item) => item.id === game.team_id);
        const count = data.results.find((item) => item.game_id === game.id)?.votes || 0;
        return <article key={game.id} className="min-w-0 overflow-hidden rounded-[22px] border-2 border-[#171717] bg-white transition-transform duration-200 hover:-translate-y-0.5"><img src={bannerUrl(game.banner_path)} alt={`${game.title} banner`} className="aspect-video w-full object-cover" loading="lazy" /><div className="p-5"><div className="flex items-start justify-between gap-2"><h3 className="break-words font-malevice text-2xl font-black leading-tight">{game.title}</h3>{data.vote === game.id && <Check className="h-5 w-5 shrink-0 text-[#087b78]" />}</div><p className="mt-1 text-xs font-bold text-[#607067]">{team?.name || 'Solo'} · {names(game)}</p><p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6">{game.description}</p><div className="mt-4 flex flex-wrap gap-3"><a href={game.itch_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-bold underline">Play on itch.io <ExternalLink className="h-3.5 w-3.5" /></a><a href={game.github_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-bold underline">GitHub <ExternalLink className="h-3.5 w-3.5" /></a></div><div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#d8ddd8] pt-4"><span className="text-xs text-[#66736b]">Submitted {displayTime(game.created_at)} by {members.find((person) => person.id === game.submitter_id)?.full_name || 'Builder'}</span>{phase === 'finished' && <span className="font-bold">{count} {Number(count) === 1 ? 'vote' : 'votes'}</span>}{phase === 'voting' && <button disabled={Boolean(data.vote) || own || !confirmed(payment, profile.is_admin) || Boolean(busyVote)} onClick={() => vote(game.id)} className="rounded-full border-2 border-[#171717] bg-[#111317] px-4 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-45">{data.vote === game.id ? 'Your vote' : own ? 'Your game' : 'Vote for game'}</button>}</div></div></article>;
      })}</div>}</section>
    {phase === 'voting' && !confirmed(payment, profile.is_admin) && <p className="text-sm text-[#66736b]">Confirm your registration to vote.</p>}
  </div>;
}
