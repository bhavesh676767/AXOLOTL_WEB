import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Check, Clock3, ExternalLink, ImagePlus, Pencil, UsersRound, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { gameKeywords, normalizeKeyword, suggestKeywords } from '../lib/gameKeywords';

const empty = { title: '', short_description: '', description: '', instructions: '', itch_url: '', github_url: '', banner_path: '', screenshots: [], keywords: [] };
const box = 'rounded-[22px] border-2 border-[#171717] bg-[#fffaf2] p-5 sm:p-7';
const input = 'mt-1 block w-full rounded-xl border-2 border-[#171717] bg-white px-4 py-3 text-sm outline-none transition-colors focus:border-[#087b78]';
const button = 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border-2 border-[#171717] px-4 py-2 text-sm font-bold transition-colors hover:bg-[#e9e7dc] disabled:cursor-not-allowed disabled:opacity-50';
const dateInput = (value) => value ? new Date(new Date(value).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';
const toIso = (value) => value ? new Date(value).toISOString() : null;
const when = (value) => value ? new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'Not set';
const mediaUrl = (path) => path ? supabase.storage.from(path.startsWith('legacy:') ? 'game-banners' : 'showdown-media').getPublicUrl(path.replace(/^legacy:/, '')).data.publicUrl : '';
const phaseOf = (schedule) => {
  const now = Date.now();
  if (!schedule?.submissions_start_at || now < Date.parse(schedule.submissions_start_at)) return 'waiting';
  if (!schedule.submissions_end_at || now < Date.parse(schedule.submissions_end_at)) return 'submissions';
  if (!schedule.voting_start_at || now < Date.parse(schedule.voting_start_at)) return 'between';
  if (!schedule.voting_end_at || now < Date.parse(schedule.voting_end_at)) return 'voting';
  return 'finished';
};
const friendly = (error) => {
  const message = error?.message || '';
  if (/confirmed|eligible|account/i.test(message)) return 'Confirm your registration to use this feature.';
  if (/closed|not open|phase/i.test(message)) return 'This action is outside the Showdown window. Refresh for the latest schedule.';
  if (/own game|team/i.test(message) && /vote/i.test(message)) return 'You cannot vote for your own game or team.';
  if (/vote is final/i.test(message)) return 'Your vote is final.';
  if (/image|media|banner|screenshot/i.test(message)) return 'That image could not be accepted. Try uploading a WebP under 2 MB.';
  if (/reason/i.test(message)) return 'Write a reason of at least 10 characters.';
  if (/date|schedule/i.test(message)) return 'Check the schedule times and phase order.';
  if (/keyword/i.test(message)) return 'Choose 3–8 distinct, meaningful keywords.';
  if (/required game details/i.test(message)) return 'Complete every required game detail.';
  return 'Something went wrong. Please retry.';
};

async function snapshot(page, filters, signal) {
  const { data, error } = await supabase.rpc('showdown_keyword_snapshot', {
    p_offset: page * 24, p_page_size: 24, p_search: filters.search.trim(),
    p_keywords: filters.keywords.map(normalizeKeyword), p_sort: filters.sort,
  }).abortSignal(signal);
  if (error) throw error;
  return data;
}

async function convertImage(file, width, height, crop = { zoom: 100, x: 50, y: 50 }) {
  if (file.size > 2 * 1024 * 1024) throw new Error('Image is over 2 MB. Choose a smaller original file.');
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = reject; image.src = url; });
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const context = canvas.getContext('2d');
    const scale = Math.max(width / image.width, height / image.height) * crop.zoom / 100;
    const drawWidth = image.width * scale; const drawHeight = image.height * scale;
    context.drawImage(image, (width - drawWidth) * crop.x / 100, (height - drawHeight) * crop.y / 100, drawWidth, drawHeight);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.8));
    if (!blob || blob.size > 2 * 1024 * 1024) throw new Error('Adjusted image is over 2 MB. Choose a smaller one.');
    return blob;
  } finally { URL.revokeObjectURL(url); }
}

async function uploadImage(file, kind, setProgress, crop) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error('Sign in again to upload.');
  const blob = await convertImage(file, kind === 'cover' ? 1200 : 1280, kind === 'cover' ? 675 : 720, crop);
  const endpoint = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/showdown-media?kind=${kind}`;
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('POST', endpoint);
    request.setRequestHeader('Authorization', `Bearer ${session.access_token}`);
    request.setRequestHeader('apikey', import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY);
    request.setRequestHeader('Content-Type', 'image/webp');
    request.upload.onprogress = (event) => { if (event.lengthComputable) setProgress(Math.round(event.loaded / event.total * 100)); };
    request.onload = () => {
      let result = {};
      try { result = JSON.parse(request.responseText); } catch { /* handled below */ }
      if (request.status === 200 && result.path) resolve(result.path);
      else reject(new Error(result.error || 'Upload failed. Please retry.'));
    };
    request.onerror = () => reject(new Error('Upload interrupted. Please retry.'));
    request.send(blob);
  });
}

function GameEditor({ initial, team, userName, onSaved, onEditing }) {
  const [entry, setEntry] = useState(() => ({ ...empty, ...initial, keywords: initial?.keywords || initial?.tags || [] }));
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [preview, setPreview] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [coverFile, setCoverFile] = useState(null);
  const [screenFiles, setScreenFiles] = useState([]);
  const [keywordInput, setKeywordInput] = useState('');
  const [suggestionText, setSuggestionText] = useState('');
  const [coverPreview, setCoverPreview] = useState('');
  const [crop, setCrop] = useState({ zoom: 100, x: 50, y: 50 });
  const latest = useRef(entry);
  useEffect(() => {
    if (!preview && !confirmSubmit) return undefined;
    const close = (event) => { if (event.key === 'Escape') { setPreview(false); setConfirmSubmit(false); } };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [preview, confirmSubmit]);
  useEffect(() => { if (!dirty && initial) setEntry({ ...empty, ...initial, keywords: initial.keywords || initial.tags || [] }); }, [initial?.updated_at, dirty]);
  useEffect(() => { const timer = setTimeout(() => setSuggestionText(`${entry.title} ${entry.short_description} ${entry.description}`), 180); return () => clearTimeout(timer); }, [entry.title, entry.short_description, entry.description]);
  const suggestions = useMemo(() => suggestKeywords(entry.title, suggestionText, entry.keywords), [entry.title, suggestionText, entry.keywords]);
  useEffect(() => {
    if (!coverFile) { setCoverPreview(''); return undefined; }
    const url = URL.createObjectURL(coverFile);
    setCoverPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [coverFile]);
  useEffect(() => { latest.current = entry; }, [entry]);
  useEffect(() => {
    if (!dirty || busy) return undefined;
    const timer = setTimeout(async () => {
      const { error } = await supabase.rpc('save_showdown_keyword_draft', { p_entry: latest.current });
      setStatus(error ? 'Draft could not be saved. Retry when connected.' : 'Draft saved');
    }, 1300);
    return () => clearTimeout(timer);
  }, [entry, dirty, busy]);
  const update = (key, value) => { setEntry((current) => ({ ...current, [key]: value })); setDirty(true); onEditing(true); };
  const addKeyword = (value) => {
    const normalized = normalizeKeyword(value);
    if (!/^[a-z0-9][a-z0-9 &+'-]{1,23}$/.test(normalized) || ['game', 'fun', 'cool', 'new', 'other', 'best', 'good'].includes(normalized)) { setStatus('Use a meaningful keyword of 2–24 characters.'); return; }
    if (entry.keywords.some((word) => normalizeKeyword(word) === normalized)) { setStatus('That keyword is already selected.'); return; }
    if (entry.keywords.length >= 8) { setStatus('Use up to eight keywords.'); return; }
    update('keywords', [...entry.keywords, gameKeywords.find((word) => normalizeKeyword(word) === normalized) || value.trim().replace(/\s+/g, ' ')]);
    setKeywordInput(''); setStatus('');
  };
  const submit = async () => {
    setConfirmSubmit(false); setBusy(true); setStatus('Uploading images…');
    try {
      let cover = entry.banner_path;
      if (coverFile) {
        cover = await uploadImage(coverFile, 'cover', setProgress, crop);
        setEntry((current) => ({ ...current, banner_path: cover }));
        setCoverFile(null); setDirty(true);
      }
      if (!cover) throw new Error('Add a cover image.');
      const screenshots = [...entry.screenshots];
      for (const file of screenFiles) {
        const path = await uploadImage(file, 'screenshot', setProgress);
        screenshots.push(path);
        setEntry((current) => ({ ...current, screenshots: [...current.screenshots, path] }));
        setScreenFiles((current) => current.filter((item) => item !== file));
        setDirty(true);
      }
      if (!screenshots.length) throw new Error('Add at least one screenshot.');
      setStatus('Submitting…');
      const { error } = await supabase.rpc('submit_showdown_keyword_game', { p_entry: { ...entry, banner_path: cover, screenshots } });
      if (error) throw error;
      setEntry((current) => ({ ...current, banner_path: cover, screenshots }));
      setCoverFile(null); setScreenFiles([]); setDirty(false); onEditing(false);
      setStatus('Submitted. Your team can now see the entry.');
      await onSaved();
    } catch (error) { setStatus(error.message?.startsWith('Image is over') || error.message?.startsWith('Add ') ? error.message : friendly(error)); }
    finally { setBusy(false); setProgress(0); }
  };
  const imagePick = (file, kind) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) { setStatus('Choose an image file.'); return; }
    if (file.size > 2 * 1024 * 1024) { setStatus('Image is over 2 MB. Choose a smaller original file.'); return; }
    if (kind === 'cover') setCoverFile(file);
    else if (screenFiles.length + entry.screenshots.length < 4) setScreenFiles((old) => [...old, file]);
    else { setStatus('Use up to four screenshots.'); return; }
    setDirty(true); onEditing(true);
  };
  return <section className={box}><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-malevice text-2xl font-black">{initial?.id ? 'Update your entry' : 'Submit your game'}</h2><span className="text-xs font-semibold text-[#55645c]" role="status">{status}</span></div>
    <p className="mt-2 text-sm">{team ? <><strong>{team.name}</strong> · {team.members.map((member) => member.name).join(', ')}</> : 'Solo entry'} · Submitting as {userName}</p>
    {initial?.updated_by_name && <p className="mt-1 text-xs text-[#516257]">Last edited by {initial.updated_by_name} · {when(initial.updated_at)}</p>}
    <form onSubmit={(event) => { event.preventDefault(); setConfirmSubmit(true); }} className="mt-5 grid gap-4">
      <label className="text-sm font-bold">Game name<input required minLength={2} maxLength={100} value={entry.title} onChange={(e) => update('title', e.target.value)} className={input} /></label>
      <label className="text-sm font-bold">Short description <span className="font-normal">(20–180 characters)</span><input required minLength={20} maxLength={180} value={entry.short_description} onChange={(e) => update('short_description', e.target.value)} className={input} /></label>
      <label className="text-sm font-bold">Game description<textarea required minLength={20} maxLength={2000} rows={5} value={entry.description} onChange={(e) => update('description', e.target.value)} className={input} /></label>
      <label className="text-sm font-bold">How to play <span className="font-normal">(optional)</span><textarea maxLength={1000} rows={3} value={entry.instructions} onChange={(e) => update('instructions', e.target.value)} className={input} /></label>
      <div className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-bold">itch.io game link<input required type="url" placeholder="https://yourname.itch.io/game" value={entry.itch_url} onChange={(e) => update('itch_url', e.target.value)} className={input} /></label><label className="text-sm font-bold">GitHub repository<input required type="url" placeholder="https://github.com/you/repo" value={entry.github_url} onChange={(e) => update('github_url', e.target.value)} className={input} /></label></div>
      <fieldset><legend className="text-sm font-bold">Game keywords · choose 3–8</legend><div className="mt-2 flex flex-wrap gap-2">{entry.keywords.map((word) => <button key={word} type="button" onClick={() => update('keywords', entry.keywords.filter((item) => item !== word))} className={`${button} min-h-9 rounded-full bg-[#d6e8c4] px-3 py-1 text-xs`}>{word} <X className="h-3 w-3" /></button>)}</div><div className="mt-3 flex gap-2"><input value={keywordInput} onChange={(event) => setKeywordInput(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ',') { event.preventDefault(); addKeyword(keywordInput); } }} maxLength={24} placeholder="Add a keyword" aria-label="Add game keyword" className={`${input} mt-0 min-w-0 flex-1`} /><button type="button" onClick={() => addKeyword(keywordInput)} className={`${button} bg-white`}>Add</button></div>{suggestions.length > 0 && <div className="mt-3 flex flex-wrap gap-2"><span className="w-full text-xs font-bold text-[#59645e]">Suggested from your game</span>{suggestions.map((word) => <button key={word} type="button" onClick={() => addKeyword(word)} className={`${button} min-h-8 rounded-full px-3 py-1 text-xs`}>+ {word}</button>)}</div>}{entry.keywords.length < 3 && <p className="mt-2 text-xs text-[#8d4a26]">Add {3 - entry.keywords.length} more to submit.</p>}</fieldset>
      <div><label className="block text-sm font-bold">Cover image · 1200 × 675 · max 2 MB</label><p className="text-xs text-[#5e6b61]">Adjust the crop before submitting.</p><input type="file" accept="image/*" onChange={(e) => imagePick(e.target.files?.[0], 'cover')} className="mt-2 block w-full text-sm" />{(coverPreview || entry.banner_path) && <div className="mt-2 aspect-video w-full max-w-sm overflow-hidden rounded-xl border-2 border-[#171717]"><img src={coverPreview || mediaUrl(entry.banner_path)} alt="Cover preview" style={{ objectPosition: `${crop.x}% ${crop.y}%`, transform: `scale(${crop.zoom / 100})` }} className="h-full w-full object-cover" /></div>}{coverFile && <div className="mt-3 grid gap-2 sm:grid-cols-3">{[['zoom', 'Zoom', 100, 200], ['x', 'Left / right', 0, 100], ['y', 'Up / down', 0, 100]].map(([key, label, min, max]) => <label key={key} className="text-xs font-bold">{label}<input type="range" min={min} max={max} value={crop[key]} onChange={(e) => setCrop((old) => ({ ...old, [key]: Number(e.target.value) }))} className="block w-full" /></label>)}</div>}</div>
      <div><label className="block text-sm font-bold">Screenshots · 1–4 · max 2 MB each</label><input type="file" accept="image/*" multiple onChange={(e) => {
        const files = Array.from(e.target.files || []);
        if (files.some((file) => !file.type.startsWith('image/') || file.size > 2 * 1024 * 1024)) { setStatus('Choose images under 2 MB each.'); return; }
        const remaining = 4 - entry.screenshots.length - screenFiles.length;
        if (files.length > remaining) { setStatus(`Choose up to ${remaining} more screenshots.`); return; }
        setScreenFiles((old) => [...old, ...files]); setDirty(true); onEditing(true);
      }} className="mt-2 block w-full text-sm" /><p className="mt-1 text-xs">{entry.screenshots.length + screenFiles.length}/4 chosen</p><div className="mt-2 flex flex-wrap gap-2">{entry.screenshots.map((path) => <div key={path} className="relative"><img src={mediaUrl(path)} alt="Game screenshot" className="h-20 w-32 rounded-lg border border-[#171717] object-cover" /><button type="button" aria-label="Remove screenshot" onClick={() => update('screenshots', entry.screenshots.filter((item) => item !== path))} className="absolute right-1 top-1 rounded-full bg-white p-1"><X className="h-3 w-3" /></button></div>)}</div></div>
      {busy && <p role="status" className="text-sm font-semibold">Upload {progress}%</p>}
      <div className="flex flex-wrap gap-2"><button type="button" onClick={() => setPreview(true)} className={`${button} bg-white`}>Preview</button><button disabled={busy || entry.keywords.length < 3} className={`${button} flex-1 bg-[#111317] text-white hover:bg-[#303438]`}>{busy ? 'Working…' : initial?.id ? 'Save entry' : 'Submit game'} <ArrowRight className="h-4 w-4" /></button></div>
    </form>
    {confirmSubmit && <div role="dialog" aria-modal="true" aria-labelledby="submit-title" className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 p-4"><div className={`${box} w-full max-w-md`}><h3 id="submit-title" className="font-malevice text-2xl font-black">{initial?.id ? 'Save this entry?' : 'Submit this game?'}</h3><p className="mt-2 text-sm">{team ? `This entry belongs to ${team.name}.` : 'This is your solo entry.'} You can edit it until submissions close.</p><div className="mt-5 flex gap-2"><button onClick={() => setConfirmSubmit(false)} className={`${button} flex-1 bg-white`}>Keep editing</button><button onClick={submit} className={`${button} flex-1 bg-[#111317] text-white hover:bg-[#303438]`}>Confirm</button></div></div></div>}
    {preview && <div role="dialog" aria-modal="true" aria-label="Game preview" className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 p-4"><div className={`${box} max-h-[90vh] w-full max-w-xl overflow-y-auto`}><button onClick={() => setPreview(false)} className="float-right" aria-label="Close preview"><X /></button><h3 className="font-malevice text-3xl font-black">{entry.title || 'Untitled game'}</h3><p className="mt-3 text-sm">{entry.short_description}</p><p className="mt-3 whitespace-pre-wrap text-sm">{entry.description}</p><p className="mt-3 text-sm font-bold">How to play</p><p className="whitespace-pre-wrap text-sm">{entry.instructions}</p></div></div>}
  </section>;
}

export function AdminPanel({ schedule, refresh, userId }) {
  const [times, setTimes] = useState({ submissions_start_at: '', submissions_end_at: '', voting_start_at: '', voting_end_at: '' });
  const [reason, setReason] = useState('');
  const queryClient = useQueryClient();
  const overviewQuery = useQuery({ queryKey: ['showdownAdmin', userId], staleTime: 60_000,
    queryFn: async () => { const { data, error } = await supabase.rpc('showdown_admin_overview'); if (error) throw error; return data; } });
  const overview = overviewQuery.data;
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => setTimes(Object.fromEntries(['submissions_start_at', 'submissions_end_at', 'voting_start_at', 'voting_end_at'].map((key) => [key, dateInput(schedule?.[key])]))), [schedule]);
  const run = async (action, args, success) => {
    if (!reason.trim()) { setStatus('Add a reason for the audit log.'); return; }
    setBusy(true); setStatus('');
    const { error } = await supabase.rpc(action, args);
    setStatus(error ? friendly(error) : success);
    if (!error) { setReason(''); await Promise.all([refresh(), queryClient.invalidateQueries({ queryKey: ['showdownAdmin', userId] })]); }
    setBusy(false);
  };
  const scheduleSave = (newTimes, overrides = {}) => {
    const payload = Object.fromEntries(Object.entries(newTimes).map(([key, value]) => [`p_${key}`, schedule?.[key] && dateInput(schedule[key]) === value ? schedule[key] : toIso(value)]));
    run('manage_showdown_schedule', { ...payload, ...overrides, p_reason: reason.trim() }, 'Schedule saved.');
  };
  const instant = () => new Date().toISOString();
  const exportSummary = () => {
    const safe = (value) => `"${String(value ?? '').replace(/^[=+@-]/, "'$&").replaceAll('"', '""')}"`;
    const lines = [['Game', 'Team', 'Submitted by', 'Status', 'Votes', 'Submitted at'].join(',')];
    (overview?.games || []).forEach((game) => lines.push([game.title, game.team_name, game.submitted_by, game.status, game.votes, game.submitted_at].map(safe).join(',')));
    const link = document.createElement('a');
    const url = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    link.href = url; link.download = 'showdown-summary.csv'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <section className={`${box} bg-[#f9e68b]`}><h2 className="font-malevice text-2xl font-black">Showdown controls</h2><p className="mt-1 text-xs">Local times. Blank end time keeps the phase open. Changes are logged.</p>
    <div className="mt-4 grid gap-3 sm:grid-cols-2">{[['submissions_start_at', 'Submissions start'], ['submissions_end_at', 'Submissions end'], ['voting_start_at', 'Voting start'], ['voting_end_at', 'Voting end']].map(([key, label]) => <label key={key} className="text-sm font-bold">{label}<input type="datetime-local" value={times[key]} onChange={(e) => setTimes((old) => ({ ...old, [key]: e.target.value }))} className={input} /></label>)}</div>
    <label className="mt-4 block text-sm font-bold">Reason for change<input value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} className={input} placeholder="For the audit log" /></label>
    <div className="mt-4 flex flex-wrap gap-2"><button disabled={busy} onClick={() => scheduleSave(times)} className={`${button} bg-[#111317] text-white hover:bg-[#303438]`}>Save times</button>
      <button disabled={busy} onClick={() => { const now = instant(); scheduleSave({ ...times, submissions_start_at: dateInput(now), submissions_end_at: '', voting_start_at: '', voting_end_at: '' }, { p_submissions_start_at: now }); }} className={`${button} bg-white`}>Open submissions now</button>
      <button disabled={busy || !schedule?.submissions_start_at} onClick={() => { const now = instant(); scheduleSave({ ...times, submissions_end_at: dateInput(now), voting_start_at: '', voting_end_at: '' }, { p_submissions_end_at: now }); }} className={`${button} bg-white`}>Close submissions now</button>
      <button disabled={busy || !times.submissions_end_at} onClick={() => { const end = toIso(times.submissions_end_at); scheduleSave({ ...times, voting_start_at: times.submissions_end_at }, { p_submissions_end_at: end, p_voting_start_at: end }); }} className={`${button} bg-white`}>Vote right after closing</button>
      <button disabled={busy || !schedule?.submissions_end_at || Date.parse(schedule.submissions_end_at) > Date.now()} onClick={() => { const now = instant(); scheduleSave({ ...times, voting_start_at: dateInput(now) }, { p_voting_start_at: now }); }} className={`${button} bg-white`}>Open voting now</button>
      <button disabled={busy || !schedule?.voting_start_at} onClick={() => { const now = instant(); scheduleSave({ ...times, voting_end_at: dateInput(now) }, { p_voting_end_at: now }); }} className={`${button} bg-white`}>Close voting now</button>
      <button disabled={busy || !schedule?.voting_end_at || Date.parse(schedule.voting_end_at) > Date.now() || schedule.results_published_at} onClick={() => run('publish_showdown_results', { p_reason: reason.trim() }, 'Results published.')} className={`${button} bg-[#d6e8c4]`}>Publish results</button></div>
    {status && <p role="status" className="mt-3 text-sm font-semibold">{status}</p>}
    {overview && <div className="mt-6 border-t-2 border-[#171717] pt-4"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-malevice text-xl font-black">Review</h3><button onClick={exportSummary} className={`${button} bg-white`}>Export summary CSV</button></div><p className="mt-1 text-xs">{overview.games?.length || 0} entries · {overview.reports?.length || 0} reports · {overview.audit?.length || 0} logged actions</p>
      <div className="mt-3 grid gap-2">{(overview.games || []).map((game) => <div key={game.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#171717] bg-white p-3 text-sm"><span><strong>{game.title}</strong> · {game.status}</span><div className="flex gap-2"><button disabled={busy || game.status === 'active'} onClick={() => run('moderate_showdown', { p_action: 'reinstate', p_target: game.id, p_reason: reason.trim() }, 'Entry restored.')} className={`${button} min-h-[36px]`}>Restore</button><button disabled={busy || game.status !== 'active'} onClick={() => run('moderate_showdown', { p_action: 'disqualify', p_target: game.id, p_reason: reason.trim() }, 'Entry hidden.')} className={`${button} min-h-[36px]`}>Disqualify</button></div></div>)}</div>
      {(overview.reports || []).length > 0 && <details className="mt-3 text-sm"><summary className="cursor-pointer font-bold">Reports</summary>{overview.reports.map((report) => <div key={report.id} className="mt-2 rounded-xl border border-[#171717] bg-white p-3"><p>{report.reason}</p><p className="text-xs">{report.game_title} · {report.status}</p><button disabled={busy || report.status !== 'open'} onClick={() => run('moderate_showdown', { p_action: 'resolve_report', p_target: report.id, p_reason: reason.trim() }, 'Report resolved.')} className={`${button} mt-2 min-h-[36px]`}>Resolve</button></div>)}</details>}
      <details className="mt-3 text-sm"><summary className="cursor-pointer font-bold">Audit history</summary>{(overview.audit || []).map((item) => <p key={item.id} className="mt-2 border-b border-[#171717]/25 pb-2">{item.action} · {item.reason} · {when(item.created_at)}</p>)}</details>
    </div>}
  </section>;
}

function GameCard({ game, phase, mine, voted, eligible, resultsPublished, onVote, onReport, busy }) {
  const [open, setOpen] = useState(false);
  return <article className="min-w-0 overflow-hidden rounded-[22px] border-2 border-[#171717] bg-white motion-safe:transition-transform motion-safe:duration-200 motion-safe:hover:-translate-y-0.5"><img src={mediaUrl(game.banner_path)} alt={`${game.title} cover`} className="aspect-video w-full object-cover" loading="lazy" />
    <div className="p-5"><div className="flex items-start justify-between gap-2"><h3 className="break-words font-malevice text-2xl font-black leading-tight">{game.title}</h3>{voted && <Check aria-label="Your vote" className="h-5 w-5 shrink-0 text-[#087b78]" />}</div>
      <p className="mt-1 text-xs font-bold text-[#526258]">{game.team_name || 'Solo'} · {game.contributors?.join(', ')}</p><p className="mt-3 break-words text-sm leading-6">{game.short_description}</p><div className="mt-3 flex flex-wrap gap-1.5">{(game.keywords || []).map((word) => <span key={word} className="rounded-full border border-[#171717] bg-[#e9efd6] px-2 py-1 text-[11px] font-bold">{word}</span>)}</div>
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="mt-2 text-xs font-bold underline">{open ? 'Less detail' : 'More detail'}</button>
      {open && <div className="mt-3 grid gap-3 text-sm"><p className="whitespace-pre-wrap break-words">{game.description}</p>{game.instructions && <div><strong>How to play</strong><p className="whitespace-pre-wrap break-words">{game.instructions}</p></div>}<div className="grid grid-cols-2 gap-2">{game.screenshots?.map((path) => <img key={path} src={mediaUrl(path)} alt={`${game.title} screenshot`} loading="lazy" className="aspect-video w-full rounded-lg object-cover" />)}</div></div>}
      <div className="mt-4 flex flex-wrap gap-3"><a href={game.itch_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-bold underline">Play <ExternalLink className="h-4 w-4" /></a><a href={game.github_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-bold underline">GitHub <ExternalLink className="h-4 w-4" /></a>{eligible && <button onClick={() => onReport(game.id)} className="text-xs underline">Report</button>}</div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#d8ddd8] pt-4"><span className="text-xs text-[#536157]">Submitted {when(game.created_at)} by {game.submitted_by}</span>{resultsPublished && <strong className="text-sm">{game.votes} {Number(game.votes) === 1 ? 'vote' : 'votes'}</strong>}{phase === 'voting' && <button disabled={busy || Boolean(voted) || mine || !eligible} onClick={() => onVote(game)} className={`${button} min-h-[36px] rounded-full bg-[#111317] text-xs text-white hover:bg-[#303438]`}>{voted ? 'Your vote' : mine ? 'Your game' : 'Vote'}</button>}</div>
    </div>
  </article>;
}

export default function ShowdownPage({ user, profile }) {
  const queryClient = useQueryClient();
  const [now, setNow] = useState(Date.now());
  const [page, setPage] = useState(0);
  const [filters, setFilters] = useState({ search: '', keywords: [], sort: 'earliest' });
  const [search, setSearch] = useState('');
  const [keywordSearch, setKeywordSearch] = useState('');
  const [teamName, setTeamName] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editors, setEditors] = useState([]);
  const [voteTarget, setVoteTarget] = useState(null);
  const [reportTarget, setReportTarget] = useState(null);
  const [reportReason, setReportReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const lastTeamRefresh = useRef(0);
  const snapshotKey = ['showdown', user.id, page, filters.search, filters.keywords.join('|'), filters.sort];
  const snapshotQuery = useQuery({ queryKey: snapshotKey, queryFn: ({ signal }) => snapshot(page, filters, signal), staleTime: 2 * 60_000, refetchOnWindowFocus: true,
    refetchInterval: () => 110_000 + Math.random() * 20_000 });
  const data = snapshotQuery.data;
  const error = snapshotQuery.error ? friendly(snapshotQuery.error) : '';
  useEffect(() => {
    if (!voteTarget && !reportTarget) return undefined;
    const close = (event) => { if (event.key === 'Escape') { setVoteTarget(null); setReportTarget(null); } };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [voteTarget, reportTarget]);
  const refresh = useCallback(async () => { await queryClient.invalidateQueries({ queryKey: ['showdown', user.id] }); }, [queryClient, user.id]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => { setTeamName(data?.my_team?.name || ''); }, [data?.my_team?.name]);
  useEffect(() => {
    if (!data?.my_team?.id) return undefined;
    const channel = supabase.channel(`showdown-team-${data.my_team.id}`, { config: { presence: { key: user.id } } });
    channel.on('presence', { event: 'sync' }, () => {
      setEditors(Object.entries(channel.presenceState())
        .filter(([id, states]) => id !== user.id && states.some((state) => state.editing))
        .map(([, states]) => states[0]?.name || 'A teammate'));
      // Teammates' editor state changes after a draft or submission. Throttle
      // refreshes so presence churn does not multiply snapshot reads.
      if (lastTeamRefresh.current && Date.now() - lastTeamRefresh.current > 15_000) refresh();
      lastTeamRefresh.current = Date.now();
    }).subscribe((state) => {
      if (state === 'SUBSCRIBED') channel.track({ editing, name: profile.full_name });
    });
    return () => { supabase.removeChannel(channel); };
  }, [data?.my_team?.id, user.id, profile.full_name, editing, refresh]);
  const phase = useMemo(() => { void now; return phaseOf(data?.schedule); }, [data?.schedule, now]);
  const deadline = phase === 'submissions' ? data?.schedule?.submissions_end_at : phase === 'between' ? data?.schedule?.voting_start_at : phase === 'voting' ? data?.schedule?.voting_end_at : null;
  useEffect(() => {
    if (!deadline) return undefined;
    const delay = Date.parse(deadline) - Date.now();
    if (delay <= 0 || delay > 2_147_000_000) return undefined;
    const timer = window.setTimeout(refresh, delay + 1000);
    return () => window.clearTimeout(timer);
  }, [deadline, refresh]);
  const remaining = deadline ? Math.max(0, Math.ceil((Date.parse(deadline) - now) / 1000)) : null;
  const countdown = remaining === null ? '' : `${Math.floor(remaining / 86400)}d ${Math.floor(remaining % 86400 / 3600)}h ${Math.floor(remaining % 3600 / 60)}m ${remaining % 60}s`;
  const vote = async () => {
    if (!voteTarget) return;
    setBusy(true); setMessage('');
    const { error: failure } = await supabase.rpc('cast_showdown_vote', { p_game_id: voteTarget.id });
    setMessage(failure ? friendly(failure) : 'Your vote was recorded. It cannot be changed.');
    setVoteTarget(null); setBusy(false); if (!failure) refresh();
  };
  const report = async (event) => {
    event.preventDefault();
    if (!reportTarget) return;
    setBusy(true);
    const { error: failure } = await supabase.rpc('report_showdown_game', { p_game_id: reportTarget, p_reason: reportReason.trim() });
    setMessage(failure ? friendly(failure) : 'Report sent to the Showdown admins.');
    setBusy(false); setReportTarget(null); setReportReason('');
  };
  const rename = async (event) => {
    event.preventDefault();
    const { error: failure } = await supabase.rpc('rename_jam_team', { p_team_id: data.my_team.id, p_name: teamName.trim() });
    setMessage(failure ? friendly(failure) : 'Team name updated.');
    if (!failure) { setRenaming(false); refresh(); }
  };
  if (!data) return <div className={`${box} mt-7 text-sm`}>{error ? <><p role="alert">{error}</p><button onClick={refresh} className="mt-3 font-bold underline">Retry</button></> : 'Loading Showdown…'}</div>;
  const myEntry = data.my_game || data.my_draft;
  return <div className="mt-7 grid min-w-0 gap-5">
    {profile.is_admin && <AdminPanel schedule={data.schedule} refresh={refresh} userId={user.id} />}
    <header className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-malevice text-3xl font-black">THE SHOWDOWN.</h2><span className="rounded-full border-2 border-[#171717] bg-white px-4 py-2 text-xs font-bold">{{ waiting: 'Coming soon', submissions: 'Submissions open', between: 'Voting coming soon', voting: 'Voting open', finished: data.results_published ? 'Results published' : 'Voting closed' }[phase]}</span></header>
    {deadline && <p className="inline-flex flex-wrap items-center gap-2 text-sm font-semibold"><Clock3 className="h-4 w-4" /> {phase === 'submissions' ? 'Submissions close' : phase === 'between' ? 'Voting starts' : 'Voting closes'} {when(deadline)} · {countdown}</p>}
    {error && <p role="alert" className="rounded-xl border-2 border-red-600 bg-red-50 p-3 text-sm">{error}</p>}{message && <p role="status" className="rounded-xl border border-[#171717] bg-white p-3 text-sm">{message}</p>}
    {data.my_team && <section className={`${box} bg-[#d6e8c4]`}><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="flex items-center gap-2 text-sm font-semibold"><UsersRound className="h-4 w-4" /> Your team</p>{renaming ? <form onSubmit={rename} className="mt-2 flex gap-2"><input required minLength={2} maxLength={60} value={teamName} onChange={(e) => setTeamName(e.target.value)} className="min-w-0 rounded-lg border-2 border-[#171717] bg-white px-3 py-2 text-sm" /><button className={`${button} bg-white`}>Save</button></form> : <h3 className="mt-1 font-malevice text-2xl font-black">{data.my_team.name}</h3>}</div>{data.eligible && <button onClick={() => setRenaming(!renaming)} className={`${button} bg-white`}><Pencil className="h-4 w-4" /> {renaming ? 'Cancel' : 'Edit name'}</button>}</div><p className="mt-2 text-sm">{data.my_team.members.map((member) => member.name).join(' · ')}</p>{editors.length > 0 && <p className="mt-2 text-xs font-bold text-[#116d55]">{editors.join(', ')} {editors.length === 1 ? 'is' : 'are'} preparing the entry</p>}</section>}
    {phase === 'submissions' && (data.eligible ? <GameEditor key={data.my_team?.id || user.id} initial={myEntry} team={data.my_team} userName={profile.full_name} onSaved={refresh} onEditing={setEditing} /> : <p className={`${box} bg-[#e6e6e6] text-sm`}>Confirm your registration to submit. You can still explore games below.</p>)}
    {phase === 'waiting' && <p className={`${box} text-sm`}>Submissions have not started yet.</p>}
    {phase === 'between' && <p className={`${box} text-sm`}>Submissions are closed. Voting opens soon.</p>}
    <section><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="font-malevice text-2xl font-black">Games</h2><span className="text-sm font-semibold">{data.total || 0} entries</span></div>
      <form onSubmit={(e) => { e.preventDefault(); setPage(0); setFilters((old) => ({ ...old, search })); }} className="mb-4 flex flex-wrap gap-2"><input aria-label="Search games" placeholder="Search games" value={search} onChange={(e) => setSearch(e.target.value)} className={`${input} mt-0 min-w-0 flex-1`} /><button className={`${button} bg-white`}>Search</button><select aria-label="Sort games" value={filters.sort} onChange={(e) => { setPage(0); setFilters((old) => ({ ...old, sort: e.target.value })); }} className={`${button} bg-white`}><option value="earliest">Earliest first</option><option value="newest">Recently submitted</option><option value="alphabetical">Alphabetical</option><option value="discover">Discover games</option></select></form>
      {data.keywords?.length > 0 && <div className="mb-4 rounded-[18px] border-2 border-[#171717] bg-white p-3"><div className="flex flex-wrap gap-2"><input value={keywordSearch} onChange={(event) => setKeywordSearch(event.target.value)} aria-label="Search game keywords" placeholder="Find keywords" className={`${input} mt-0 min-w-[120px] flex-1`} />{filters.keywords.length > 0 && <button type="button" onClick={() => { setPage(0); setFilters((old) => ({ ...old, keywords: [] })); }} className={`${button} bg-white`}>Clear all</button>}</div><div className="mt-2 flex flex-wrap gap-2">{data.keywords.filter((word) => word.toLowerCase().includes(keywordSearch.toLowerCase())).slice(0, 30).map((word) => { const active = filters.keywords.includes(word); return <button key={word} type="button" aria-pressed={active} onClick={() => { setPage(0); setFilters((old) => ({ ...old, keywords: active ? old.keywords.filter((item) => item !== word) : [...old.keywords, word].slice(0, 8) })); }} className={`${button} min-h-8 rounded-full px-3 py-1 text-xs ${active ? 'bg-[#d6e8c4]' : 'bg-white'}`}>{word}{active ? ' ×' : ''}</button>; })}</div></div>}
      {!data.games?.length ? <p className={`${box} text-sm`}>No games submitted yet.</p> : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{data.games.map((game) => <GameCard key={game.id} game={game} phase={phase} mine={game.submitter_id === user.id || Boolean(game.team_id && game.team_id === data.my_team?.id)} voted={data.my_vote === game.id} eligible={data.eligible} resultsPublished={data.results_published} onVote={setVoteTarget} onReport={setReportTarget} busy={busy} />)}</div>}
      {Number(data.total) > 24 && <div className="mt-4 flex items-center justify-center gap-3"><button disabled={page === 0} onClick={() => setPage(page - 1)} className={`${button} bg-white`}>Previous</button><span className="text-sm">Page {page + 1}</span><button disabled={(page + 1) * 24 >= Number(data.total)} onClick={() => setPage(page + 1)} className={`${button} bg-white`}>Next</button></div>}
    </section>
    {phase === 'voting' && !data.eligible && <p className="text-sm">Confirm your registration to vote.</p>}
    {voteTarget && <div role="dialog" aria-modal="true" aria-labelledby="vote-title" className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 p-4"><div className={`${box} w-full max-w-md`}><h3 id="vote-title" className="font-malevice text-2xl font-black">Vote for {voteTarget.title}?</h3><p className="mt-2 text-sm">You have one vote total. Once submitted, it cannot be changed.</p><div className="mt-5 flex gap-2"><button onClick={() => setVoteTarget(null)} className={`${button} flex-1 bg-white`}>Cancel</button><button disabled={busy} onClick={vote} className={`${button} flex-1 bg-[#111317] text-white hover:bg-[#303438]`}>Confirm vote</button></div></div></div>}
    {reportTarget && <div role="dialog" aria-modal="true" aria-labelledby="report-title" className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 p-4"><form onSubmit={report} className={`${box} w-full max-w-md`}><h3 id="report-title" className="font-malevice text-2xl font-black">Report this game</h3><label className="mt-3 block text-sm font-bold">Reason<textarea required minLength={10} maxLength={500} rows={4} value={reportReason} onChange={(e) => setReportReason(e.target.value)} className={input} /></label><div className="mt-5 flex gap-2"><button type="button" onClick={() => setReportTarget(null)} className={`${button} flex-1 bg-white`}>Cancel</button><button disabled={busy} className={`${button} flex-1 bg-[#111317] text-white hover:bg-[#303438]`}>Send report</button></div></form></div>}
  </div>;
}
