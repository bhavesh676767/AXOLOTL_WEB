import { useEffect, useState } from 'react';
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, RefreshCw, Trash2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { eventImageUrl, uploadEventImage } from '../lib/eventContent';
import { PromptBlocks, PromptCardVisual } from './EventFeatures';
import { AdminPanel } from './ShowdownPage';

const field = 'min-h-11 w-full rounded-xl border-2 border-[#171717] bg-white px-3 py-2 text-sm outline-none focus:border-[#08706c]';
const button = 'min-h-11 rounded-xl border-2 border-[#171717] bg-white px-4 text-sm font-bold transition-colors hover:bg-[#efeae1] disabled:opacity-50';
const box = 'rounded-[22px] border-2 border-[#171717] bg-[#fffdf8] p-5 sm:p-7';
const blockTypes = ['heading', 'paragraph', 'bullets', 'numbers', 'checklist', 'deliverable', 'criterion', 'link', 'image', 'divider', 'table'];
const emptyAppearance = { gradient_start: '#ffe585', gradient_end: '#f5cbe0', direction: 'diagonal', text_color: '#111317', heading: '', cover_path: '', background_path: '' };
const emptyAnnouncement = { title: '', description: '', importance: 'normal', link_url: '', image_path: '', publish_at: '', expires_at: '' };
const toIstInput = (value) => value ? new Date(new Date(value).getTime() + 330 * 60_000).toISOString().slice(0, 16) : '';
const fromIstInput = (value) => value ? new Date(`${value}:00+05:30`).toISOString() : null;

function AdminImagePicker({ userId, onUploaded, label }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold"><span className={button}>{busy ? 'Uploading…' : label}</span><input type="file" accept="image/*" disabled={busy} className="sr-only" onChange={async (event) => {
    const file = event.target.files?.[0]; if (!file) return;
    setBusy(true); setError('');
    try { onUploaded(await uploadEventImage(userId, file)); }
    catch (failure) { setError(failure.message); }
    finally { setBusy(false); event.target.value = ''; }
  }} />{error && <span role="alert" className="text-[#a33e3e]">{error}</span>}</label>;
}
function ExtraBlockFields({ block, onChange }) {
  if (block.type !== 'deliverable' && block.type !== 'criterion') return null;
  return <div className="mt-2 grid gap-2"><label className="text-xs font-bold">Description<textarea value={block.description || ''} maxLength={1000} rows={2} onChange={(event) => onChange({ description: event.target.value })} className={field} /></label>{block.type === 'deliverable' ? <label className="flex items-center gap-2 text-sm font-bold"><input type="checkbox" checked={block.mandatory !== false} onChange={(event) => onChange({ mandatory: event.target.checked })} />Required deliverable</label> : <label className="text-xs font-bold">Points or weight<input type="number" min="1" max="100" value={block.points || ''} onChange={(event) => onChange({ points: Number(event.target.value) })} className={field} /></label>}</div>;
}
function SchedulePromptPreview({ snapshot, busy, error, onCancel, onConfirm }) {
  const paths = [...new Set([
    snapshot.appearance.background_path,
    snapshot.appearance.cover_path,
    ...snapshot.document.blocks.filter((block) => block.type === 'image').map((block) => block.path),
  ].filter(Boolean))];
  const images = useQueries({ queries: paths.map((path) => ({ queryKey: ['eventImage', path], queryFn: () => eventImageUrl(path), staleTime: 45 * 60_000 })) });
  const imagesReady = images.every((image) => image.isSuccess);
  const imageError = images.some((image) => image.isError);
  useEffect(() => {
    const onKeyDown = (event) => { if (event.key === 'Escape' && !busy) onCancel(); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [busy, onCancel]);
  return <div role="dialog" aria-modal="true" aria-labelledby="schedule-preview-title" className="fixed inset-0 z-[200] overflow-y-auto bg-[#111317]/75 p-3 sm:p-6">
    <div className="mx-auto w-full max-w-[900px] rounded-[24px] border-2 border-[#171717] bg-[#f8f4eb] p-4 sm:p-7">
      <div className="flex items-start justify-between gap-4"><div><p className="text-xs font-black uppercase text-[#08706c]">Review before scheduling</p><h2 id="schedule-preview-title" className="mt-1 font-malevice text-2xl font-black sm:text-3xl">Your prompt preview</h2></div><button type="button" onClick={onCancel} disabled={busy} className={button}>Close</button></div>
      <p className="mt-3 text-sm font-semibold">Reveal: {new Date(snapshot.publishAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'full', timeStyle: 'short' })} IST</p>
      <div className="mt-5"><PromptCardVisual document={snapshot.document} appearance={snapshot.appearance} /></div>
      <article className="mt-5 rounded-[20px] border-2 border-[#171717] bg-white p-5 sm:p-7"><p className="text-xs font-black uppercase text-[#08706c]">What participants will read</p><h3 className="mt-2 font-malevice text-3xl font-black">{snapshot.document.title}</h3>{snapshot.document.subtitle && <p className="mt-2 text-lg text-[#42514a]">{snapshot.document.subtitle}</p>}<div className="mt-5"><PromptBlocks blocks={snapshot.document.blocks} /></div></article>
      {!imagesReady && !imageError && <p role="status" className="mt-4 text-sm">Loading preview images…</p>}
      {imageError && <p role="alert" className="mt-4 text-sm font-semibold text-[#a33e3e]">Could not load a prompt image. Close and try again before scheduling.</p>}
      {error && <p role="alert" className="mt-4 text-sm font-semibold text-[#a33e3e]">{error}</p>}
      <div className="mt-6 flex flex-wrap justify-end gap-2"><button type="button" onClick={onCancel} disabled={busy} className={button}>Back to editing</button><button type="button" onClick={onConfirm} disabled={busy || !imagesReady || imageError} className={`${button} bg-[#111317] text-white hover:bg-[#303438]`}>{busy ? 'Scheduling…' : 'Confirm schedule'}</button></div>
    </div>
  </div>;
}
export default function AdminEventControls({ userId }) {
  const client = useQueryClient();
  const query = useQuery({ queryKey: ['eventAdmin', userId], queryFn: async () => {
    const { data, error } = await supabase.rpc('event_admin_state'); if (error) throw error; return data;
  }, staleTime: 60_000 });
  const showdownQuery = useQuery({ queryKey: ['showdown', userId, 0, '', '', 'earliest'], queryFn: async () => {
    const { data, error } = await supabase.rpc('showdown_keyword_snapshot', { p_offset: 0, p_page_size: 1,
      p_search: '', p_keywords: [], p_sort: 'earliest' });
    if (error) throw error;
    return data;
  }, staleTime: 60_000 });
  const [document, setDocument] = useState({ title: '', subtitle: '', scoring_mode: 'points', blocks: [] });
  const [appearance, setAppearance] = useState(emptyAppearance);
  const [lockedTitle, setLockedTitle] = useState('The prompt is on its way');
  const [revision, setRevision] = useState(0);
  const [scheduleAt, setScheduleAt] = useState('');
  const [announcement, setAnnouncement] = useState(emptyAnnouncement);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [dirty, setDirty] = useState(false);
  const [preview, setPreview] = useState(false);
  const [schedulePreview, setSchedulePreview] = useState(null);
  const [scheduleError, setScheduleError] = useState('');
  const [announcementPreview, setAnnouncementPreview] = useState(false);
  const announcementImage = useQuery({ queryKey: ['eventImage', announcement.image_path],
    queryFn: () => eventImageUrl(announcement.image_path),
    enabled: announcementPreview && Boolean(announcement.image_path), staleTime: 45 * 60_000 });
  useEffect(() => {
    if (!query.data?.prompt || dirty) return;
    const prompt = query.data.prompt;
    setDocument({ title: '', subtitle: '', scoring_mode: 'points', blocks: [], ...prompt.draft });
    setAppearance({ ...emptyAppearance, ...prompt.appearance });
    setLockedTitle(prompt.locked_title);
    setRevision(prompt.revision);
    setScheduleAt(toIstInput(prompt.publish_at));
  }, [query.data, dirty]);
  const changeDocument = (patch) => { setDocument((current) => ({ ...current, ...patch })); setDirty(true); };
  const changeAppearance = (patch) => { setAppearance((current) => ({ ...current, ...patch })); setDirty(true); };
  const changeBlock = (index, patch) => changeDocument({ blocks: document.blocks.map((block, row) => row === index ? { ...block, ...patch } : block) });
  const moveBlock = (index, direction) => {
    const next = [...document.blocks]; const other = index + direction;
    if (other < 0 || other >= next.length) return;
    [next[index], next[other]] = [next[other], next[index]];
    changeDocument({ blocks: next });
  };
  const refresh = async () => { await client.invalidateQueries({ queryKey: ['eventAdmin', userId] }); await client.invalidateQueries({ queryKey: ['eventPublic', userId] }); };
  const save = async () => {
    setBusy('save'); setMessage('');
    const { data, error } = await supabase.rpc('save_event_prompt_draft', {
      p_document: document, p_appearance: appearance, p_locked_title: lockedTitle, p_expected_revision: revision,
    });
    if (error) setMessage(error.message);
    else { setRevision(data); setDirty(false); setMessage('Draft saved. Published content has not changed.'); await refresh(); }
    setBusy('');
  };
  const publish = async (action) => {
    if (dirty) { setMessage('Save the draft first.'); return; }
    if (action === 'unpublish' && !window.confirm('Remove the published prompt from participant view?')) return;
    if (action === 'publish' && !window.confirm('Publish the saved prompt now?')) return;
    setBusy(action); setMessage('');
    const { error } = await supabase.rpc('manage_event_prompt', { p_action: action, p_publish_at: action === 'schedule' ? fromIstInput(scheduleAt) : null });
    setMessage(error ? error.message : action === 'schedule' ? 'Reveal scheduled.' : `Prompt ${action} complete.`);
    if (!error) await refresh();
    setBusy('');
  };
  const openSchedulePreview = () => {
    if (dirty) { setMessage('Save the draft first.'); return; }
    const publishAt = scheduleAt ? fromIstInput(scheduleAt) : null;
    if (!publishAt || Date.parse(publishAt) <= Date.now()) { setMessage('Choose a future reveal time.'); return; }
    const saved = query.data?.prompt;
    if (!saved || saved.revision !== revision) { setMessage('Reload the saved prompt before scheduling.'); return; }
    setMessage(''); setScheduleError('');
    setSchedulePreview({ document: saved.draft, appearance: saved.appearance, publishAt, revision: saved.revision });
  };
  const confirmSchedule = async () => {
    if (!schedulePreview || busy) return;
    setBusy('schedule'); setScheduleError('');
    const { error } = await supabase.rpc('schedule_event_prompt_preview', {
      p_publish_at: schedulePreview.publishAt,
      p_expected_revision: schedulePreview.revision,
    });
    if (error) setScheduleError(error.message);
    else { setSchedulePreview(null); setMessage('Reveal scheduled.'); await refresh(); }
    setBusy('');
  };
  const saveAnnouncement = async (action, id = null) => {
    if (action === 'archive' && !window.confirm('Archive this announcement?')) return;
    setBusy(action + (id || '')); setMessage('');
    const entry = { ...announcement, publish_at: fromIstInput(announcement.publish_at), expires_at: fromIstInput(announcement.expires_at) };
    const { error } = await supabase.rpc('manage_event_announcement', { p_action: action, p_id: id, p_entry: entry });
    setMessage(error ? error.message : 'Announcement saved.');
    if (!error) { setAnnouncement(emptyAnnouncement); await refresh(); }
    setBusy('');
  };
  const current = query.data?.prompt;
  return <section className="mt-6 space-y-5">
    <div className="flex items-center justify-between gap-2"><div><h2 className="font-malevice text-2xl font-black">EVENT CONTROLS.</h2><p className="text-sm text-[#59645e]">Prompt, announcements and event timeline</p></div><button onClick={() => query.refetch()} className={button} aria-label="Refresh event controls"><RefreshCw className="h-4 w-4" /></button></div>
    {query.error && <p role="alert" className={box}>Could not load event controls.</p>}
    {query.isPending ? <p>Loading event controls…</p> : <>
      {message && <p role="status" className="rounded-xl border border-[#b7c7b7] bg-[#eaf3e7] p-3 text-sm font-semibold">{message}</p>}
      <div className={box}><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-malevice text-2xl font-black">Official prompt</h3><p className="text-sm text-[#59645e]">{current?.published_version ? `Version ${current.published_version} · ${current.publish_at ? new Date(current.publish_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : ''} IST` : 'Locked'}</p></div><button onClick={() => setPreview((value) => !value)} className={button}>{preview ? 'Close preview' : 'Preview draft'}</button></div>
        <div className="mt-5 grid gap-4 sm:grid-cols-2"><label className="text-sm font-bold">Prompt title<input value={document.title} onChange={(event) => changeDocument({ title: event.target.value })} maxLength={120} className={field} /></label><label className="text-sm font-bold">Subtitle<input value={document.subtitle} onChange={(event) => changeDocument({ subtitle: event.target.value })} maxLength={240} className={field} /></label><label className="text-sm font-bold sm:col-span-2">Locked card title<input value={lockedTitle} onChange={(event) => { setLockedTitle(event.target.value); setDirty(true); }} maxLength={100} className={field} /></label></div>
        <div className="mt-6"><div className="flex flex-wrap items-center justify-between gap-2"><h4 className="text-lg font-extrabold">Document blocks</h4><select aria-label="Add content block" value="" onChange={(event) => { if (event.target.value) changeDocument({ blocks: [...document.blocks, { type: event.target.value, text: '' }] }); }} className={button}><option value="">+ Add block</option>{blockTypes.map((type) => <option key={type} value={type}>{type}</option>)}</select></div><p className="mt-1 text-xs text-[#59645e]">Use **bold** or _italic_ within text. Put list items on separate lines. Use | between table columns.</p><div className="mt-3 flex flex-wrap items-center gap-3 text-sm"><label className="font-bold">Judging score mode <select value={document.scoring_mode || 'points'} onChange={(event) => changeDocument({ scoring_mode: event.target.value })} className={button}><option value="points">Points</option><option value="weights">Weights · total 100</option></select></label><span className="font-semibold">Total: {document.blocks.filter((block) => block.type === 'criterion').reduce((sum, block) => sum + Number(block.points || 0), 0)} {document.scoring_mode === 'weights' ? '/ 100' : 'points'}</span></div><div className="mt-3 grid gap-3">{document.blocks.map((block, index) => <div key={index} className="rounded-xl border-2 border-[#171717] bg-white p-3"><div className="flex flex-wrap items-center justify-between gap-2"><b className="text-xs uppercase">{block.type}</b><div className="flex gap-2"><button onClick={() => moveBlock(index, -1)} disabled={index === 0} aria-label="Move block up" className={button}><ArrowUp className="h-4 w-4" /></button><button onClick={() => moveBlock(index, 1)} disabled={index === document.blocks.length - 1} aria-label="Move block down" className={button}><ArrowDown className="h-4 w-4" /></button><button onClick={() => changeDocument({ blocks: document.blocks.filter((_, row) => row !== index) })} aria-label="Remove block" className={button}><Trash2 className="h-4 w-4" /></button></div></div>{block.type !== 'divider' && <textarea value={block.text || ''} onChange={(event) => changeBlock(index, { text: event.target.value })} maxLength={4000} rows={block.type === 'paragraph' ? 4 : 2} placeholder={block.type === 'table' ? 'Heading | Details\nItem | Value' : 'Content'} className={`${field} mt-2`} />}<ExtraBlockFields block={block} onChange={(patch) => changeBlock(index, patch)} />{block.type === 'link' && <input type="url" placeholder="https://…" value={block.url || ''} onChange={(event) => changeBlock(index, { url: event.target.value })} className={`${field} mt-2`} />}{block.type === 'image' && <div className="mt-2"><AdminImagePicker userId={userId} label="Upload image" onUploaded={(path) => changeBlock(index, { path })} />{block.path && <span className="ml-2 break-all text-xs">Image attached</span>}</div>}</div>)}</div></div>
        <div className="mt-6 grid gap-3 border-t border-[#171717] pt-5 sm:grid-cols-2"><label className="text-sm font-bold">Card heading<input value={appearance.heading} onChange={(event) => changeAppearance({ heading: event.target.value })} maxLength={120} className={field} /></label><label className="text-sm font-bold">Gradient direction<select value={appearance.direction} onChange={(event) => changeAppearance({ direction: event.target.value })} className={field}><option value="diagonal">Diagonal</option><option value="right">Right</option><option value="left">Left</option><option value="up">Up</option><option value="down">Down</option></select></label>{[['gradient_start','Start color'],['gradient_end','End color'],['text_color','Text color']].map(([key, label]) => <label key={key} className="flex items-center gap-3 text-sm font-bold">{label}<input type="color" value={appearance[key]} onChange={(event) => changeAppearance({ [key]: event.target.value })} className="h-11 w-20 rounded-lg border border-[#171717]" /></label>)}<div className="flex flex-wrap gap-2 sm:col-span-2"><AdminImagePicker userId={userId} label="Upload card cover" onUploaded={(path) => changeAppearance({ cover_path: path })} /><AdminImagePicker userId={userId} label="Upload background" onUploaded={(path) => changeAppearance({ background_path: path })} /><button onClick={() => changeAppearance(emptyAppearance)} className={button}>Reset appearance</button></div></div>
        {preview && <div className="mt-6 grid gap-3 sm:grid-cols-2"><div className="rounded-2xl border-2 border-[#171717] p-5" style={{ background: `linear-gradient(135deg,${appearance.gradient_start},${appearance.gradient_end})`, color: appearance.text_color }}><h4 className="font-malevice text-2xl font-black">{appearance.heading || document.title}</h4><p>{document.subtitle}</p></div><div className="rounded-2xl border-2 border-[#171717] bg-white p-5"><h4 className="font-malevice text-xl font-black">{document.title}</h4><PromptBlocks blocks={document.blocks} /></div></div>}
        <div className="mt-6 flex flex-wrap gap-2"><button onClick={save} disabled={Boolean(busy) || !dirty} className={`${button} bg-[#d6e8c4]`}>Save draft</button><button onClick={() => publish('publish')} disabled={Boolean(busy) || dirty} className={`${button} bg-[#111317] text-white hover:bg-[#303438]`}>Publish now</button><button onClick={() => publish('unpublish')} disabled={Boolean(busy) || !current?.published_version} className={button}>Unpublish</button></div><div className="mt-3 flex flex-wrap items-end gap-2"><label className="text-sm font-bold">Schedule reveal · IST<input type="datetime-local" value={scheduleAt} onChange={(event) => setScheduleAt(event.target.value)} className={field} /></label><button onClick={openSchedulePreview} disabled={Boolean(busy) || dirty || !scheduleAt} className={button}>Preview & schedule</button><button onClick={() => publish('cancel')} disabled={Boolean(busy) || !current?.publish_at || Date.parse(current.publish_at) <= Date.now()} className={button}>Cancel scheduled reveal</button></div>
      </div>
      <div className={box}><h3 className="font-malevice text-2xl font-black">Announcements</h3><div className="mt-4 grid gap-3 sm:grid-cols-2"><label className="text-sm font-bold">Title<input value={announcement.title} onChange={(event) => setAnnouncement((current) => ({ ...current, title: event.target.value }))} maxLength={120} className={field} /></label><label className="text-sm font-bold">Importance<select value={announcement.importance} onChange={(event) => setAnnouncement((current) => ({ ...current, importance: event.target.value }))} className={field}><option value="normal">Normal</option><option value="important">Important</option></select></label><label className="text-sm font-bold sm:col-span-2">Description<textarea value={announcement.description} onChange={(event) => setAnnouncement((current) => ({ ...current, description: event.target.value }))} maxLength={2000} rows={3} className={field} /></label><label className="text-sm font-bold">Link · optional<input type="url" value={announcement.link_url} onChange={(event) => setAnnouncement((current) => ({ ...current, link_url: event.target.value }))} placeholder="https://…" className={field} /></label><div className="self-end"><AdminImagePicker userId={userId} label="Upload image" onUploaded={(path) => setAnnouncement((current) => ({ ...current, image_path: path }))} />{announcement.image_path && <p className="text-xs">Image attached</p>}</div><label className="text-sm font-bold">Publish at · IST<input type="datetime-local" value={announcement.publish_at} onChange={(event) => setAnnouncement((current) => ({ ...current, publish_at: event.target.value }))} className={field} /></label><label className="text-sm font-bold">Expires at · IST · optional<input type="datetime-local" value={announcement.expires_at} onChange={(event) => setAnnouncement((current) => ({ ...current, expires_at: event.target.value }))} className={field} /></label></div><div className="mt-4"><button type="button" onClick={() => setAnnouncementPreview((value) => !value)} className={button}>{announcementPreview ? 'Close announcement preview' : 'Preview announcement'}</button>{announcementPreview && <article className="mt-3 rounded-2xl border-2 border-[#171717] bg-white p-5"><p className="text-xs font-black uppercase text-[#08706c]">{announcement.importance === 'important' ? 'Important announcement' : 'Announcement'}</p><h4 className="mt-2 font-malevice text-xl font-black">{announcement.title || 'Announcement title'}</h4>{announcementImage.data && <img src={announcementImage.data} alt="" className="mt-3 max-h-52 w-full rounded-xl object-cover" />}<p className="mt-2 whitespace-pre-wrap text-sm leading-6">{announcement.description || 'Announcement description'}</p></article>}</div><div className="mt-4 flex flex-wrap gap-2"><button onClick={() => saveAnnouncement('save', announcement.id || null)} disabled={Boolean(busy)} className={button}>Save draft</button><button onClick={() => saveAnnouncement('publish', announcement.id || null)} disabled={Boolean(busy)} className={`${button} bg-[#111317] text-white hover:bg-[#303438]`}>Publish now</button><button onClick={() => saveAnnouncement('schedule', announcement.id || null)} disabled={Boolean(busy) || !announcement.publish_at} className={button}>Schedule</button>{announcement.id && <button onClick={() => setAnnouncement(emptyAnnouncement)} className={button}>Clear editor</button>}</div><div className="mt-5 grid gap-2">{query.data.announcements.map((item) => <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#171717] bg-white p-3 text-sm"><div><b>{item.title}</b><p className="text-xs text-[#59645e]">{item.archived_at ? 'Archived' : item.publish_at ? new Date(item.publish_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST' : 'Draft'}</p></div><div className="flex gap-2"><button onClick={() => setAnnouncement({ ...emptyAnnouncement, ...item, publish_at: toIstInput(item.publish_at), expires_at: toIstInput(item.expires_at) })} className={button}>Edit</button>{!item.archived_at && <button onClick={() => saveAnnouncement('archive', item.id)} className={button}>Archive</button>}</div></div>)}</div></div>
      {showdownQuery.data?.schedule && <AdminPanel schedule={showdownQuery.data.schedule} userId={userId} refresh={async () => { await client.invalidateQueries({ queryKey: ['showdown', userId] }); }} />}
      {showdownQuery.error && <p role="alert" className={box}>Could not load Showdown controls. <button onClick={() => showdownQuery.refetch()} className="underline">Retry</button></p>}
      <div className={box}><h3 className="font-malevice text-xl font-black">History</h3><p className="mt-2 text-sm">{query.data.versions.length} saved publication versions</p><div className="mt-3 max-h-48 space-y-1 overflow-y-auto text-xs">{query.data.audit.map((entry) => <p key={entry.id}>{new Date(entry.created_at).toLocaleString()} · {entry.action}</p>)}</div></div>
    </>}
    {schedulePreview && <SchedulePromptPreview snapshot={schedulePreview} busy={Boolean(busy)} error={scheduleError} onCancel={() => setSchedulePreview(null)} onConfirm={confirmSchedule} />}
  </section>;
}
