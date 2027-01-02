import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Bell, Check, Clock3, LockKeyhole, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { eventImageUrl, loadPromptDocument } from '../lib/eventContent';
import { navigateTo } from '../utils/navigation';

const box = 'rounded-[22px] border-2 border-[#171717]';
const safeColor = (value, fallback) => /^#[0-9a-f]{6}$/i.test(value || '') ? value : fallback;
const directions = { right: 'to right', left: 'to left', down: 'to bottom', up: 'to top', diagonal: '135deg' };
const when = (value) => value ? new Date(value).toLocaleString(undefined, { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }) + ' IST' : '';

export function PromptCardVisual({ document, appearance = {}, onOpen }) {
  const background = `linear-gradient(${directions[appearance.direction] || directions.diagonal},${safeColor(appearance.gradient_start, '#ffdf70')},${safeColor(appearance.gradient_end, '#f5bcd8')})`;
  const content = <><span className="text-xs font-black uppercase tracking-normal">Official game jam prompt</span><h2 className="mt-3 font-malevice text-3xl font-black sm:text-4xl">{appearance.heading || document.title}</h2>{document.subtitle && <p className="mt-2 text-sm font-semibold sm:text-base">{document.subtitle}</p>}<span className="mt-5 inline-flex items-center gap-2 font-bold">Read the prompt <ArrowRight className="h-5 w-5" /></span></>;
  return <section className={`${box} relative overflow-hidden p-6 sm:p-8 ${onOpen ? 'transition-transform duration-500 hover:-translate-y-0.5 motion-reduce:transition-none' : ''}`} style={{ background, color: safeColor(appearance.text_color, '#111317') }}>
    {appearance.background_path && <EventImage path={appearance.background_path} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25" />}
    {appearance.cover_path && <EventImage path={appearance.cover_path} alt="" className="pointer-events-none absolute bottom-0 right-0 hidden h-full w-1/3 object-cover opacity-40 sm:block" />}
    {onOpen ? <button type="button" onClick={onOpen} className="relative z-10 block w-full text-left focus-visible:outline-2 focus-visible:outline-offset-4">{content}</button> : <div className="relative z-10">{content}</div>}
  </section>;
}

function useImage(path) {
  return useQuery({ queryKey: ['eventImage', path], queryFn: () => eventImageUrl(path), enabled: Boolean(path), staleTime: 45 * 60_000 });
}
function EventImage({ path, alt, className }) {
  const image = useImage(path);
  return image.data ? <img src={image.data} alt={alt} loading="lazy" className={className} /> : null;
}
function richText(value) {
  return String(value || '').split(/(\*\*[^*]+\*\*|_[^_]+_)/g).map((part, index) =>
    part.startsWith('**') && part.endsWith('**') ? <strong key={index}>{part.slice(2, -2)}</strong>
      : part.startsWith('_') && part.endsWith('_') ? <em key={index}>{part.slice(1, -1)}</em> : part);
}
export function PromptBlocks({ blocks = [] }) {
  return <div className="space-y-5">{blocks.map((block, index) => {
    const type = block.type;
    if (type === 'heading') return <h2 key={index} className="font-malevice text-2xl font-black sm:text-3xl">{richText(block.text)}</h2>;
    if (type === 'paragraph') return <p key={index} className="whitespace-pre-wrap text-base leading-7">{richText(block.text)}</p>;
    if (type === 'divider') return <hr key={index} className="border-[#171717]" />;
    if (type === 'image') return <figure key={index}><EventImage path={block.path} alt={block.text || 'Prompt illustration'} className="w-full rounded-2xl border-2 border-[#171717] object-cover" />{block.text && <figcaption className="mt-2 text-center text-sm text-[#59645e]">{block.text}</figcaption>}</figure>;
    if (type === 'link') return /^https:\/\//i.test(block.url || '') ? <a key={index} href={block.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 font-bold text-[#096b68] underline">{block.text || block.url}<ArrowRight className="h-4 w-4" /></a> : null;
    if (type === 'deliverable') return <div key={index} className="rounded-xl border-2 border-[#171717] bg-[#f4f5e7] p-4"><div className="flex items-center gap-2"><Check className="h-5 w-5 shrink-0" /><strong>{block.text}</strong><span className="ml-auto text-xs font-bold">{block.mandatory === false ? 'Optional' : 'Required'}</span></div>{block.description && <p className="mt-2 text-sm leading-6">{richText(block.description)}</p>}</div>;
    if (type === 'criterion') return <div key={index} className="flex items-start justify-between gap-4 border-b border-[#171717]/30 pb-3"><div><strong>{block.text}</strong>{block.description && <p className="mt-1 text-sm leading-6">{richText(block.description)}</p>}</div><span className="shrink-0 rounded-full border border-[#171717] px-3 py-1 text-xs font-bold">{block.points} pts</span></div>;
    if (type === 'table') {
      const rows = String(block.text || '').split('\n').filter(Boolean).slice(0, 20).map((line) => line.split('|').slice(0, 8));
      return <div key={index} className="overflow-x-auto"><table className="w-full border-collapse text-left text-sm">{rows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, cellIndex) => rowIndex === 0 ? <th key={cellIndex} className="border border-[#171717] p-2">{cell.trim()}</th> : <td key={cellIndex} className="border border-[#171717] p-2">{cell.trim()}</td>)}</tr>)}</table></div>;
    }
    if (['bullets', 'numbers', 'checklist'].includes(type)) {
      const items = String(block.text || '').split('\n').map((item) => item.trim()).filter(Boolean).slice(0, 30);
      const List = type === 'numbers' ? 'ol' : 'ul';
      return <List key={index} className={`space-y-2 pl-6 leading-6 ${type === 'numbers' ? 'list-decimal' : type === 'bullets' ? 'list-disc' : 'list-none'}`}>{items.map((item, itemIndex) => <li key={itemIndex}>{type === 'checklist' && <Check className="-ml-5 mr-2 inline h-4 w-4" />}{richText(item)}</li>)}</List>;
    }
    return null;
  })}</div>;
}
export function DashboardPromptCard({ snapshot, refresh }) {
  const [tick, setTick] = useState(Date.now());
  const prompt = snapshot?.prompt;
  const revealAt = snapshot?.reveal_at ? Date.parse(snapshot.reveal_at) : null;
  const serverOffset = useMemo(() => snapshot?.server_now ? Date.now() - Date.parse(snapshot.server_now) : 0, [snapshot?.server_now]);
  const remaining = revealAt ? Math.max(0, revealAt - (tick - serverOffset)) : null;
  useEffect(() => {
    if (prompt || !revealAt) return undefined;
    const timer = window.setInterval(() => setTick(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [Boolean(prompt), revealAt]);
  useEffect(() => {
    if (prompt || !revealAt) return undefined;
    const delay = Math.max(0, revealAt - (Date.now() - serverOffset)) + Math.random() * 2500 + 400;
    const timer = window.setTimeout(refresh, delay);
    return () => window.clearTimeout(timer);
  }, [Boolean(prompt), revealAt, snapshot?.server_now, refresh]);
  if (!prompt) return <section className="relative grid overflow-hidden rounded-[30px] border-[3px] border-[#171717] bg-[#fff8e9] text-[#111317] md:grid-cols-[minmax(0,1.7fr)_minmax(240px,.9fr)]">
    <div className="flex min-w-0 items-center gap-5 px-5 py-6 sm:gap-7 sm:px-7 md:min-h-[190px] lg:gap-9 lg:px-9 xl:min-h-[220px] xl:gap-10 xl:px-12">
      <span className="grid h-[72px] w-[72px] shrink-0 place-items-center rounded-[22px] border-[3px] border-[#111317] bg-[#cceafb] shadow-[6px_7px_0_#111317] sm:h-24 sm:w-24 sm:rounded-[27px] lg:h-28 lg:w-28 xl:h-32 xl:w-32"><LockKeyhole className="h-9 w-9 stroke-[2.2] sm:h-12 sm:w-12 lg:h-14 lg:w-14" aria-hidden="true" /></span>
      <div className="min-w-0"><p className="text-xs font-black uppercase tracking-normal sm:text-sm lg:text-lg">Official game jam prompt</p><h2 className="mt-2 font-malevice text-[clamp(1.65rem,4vw,3.6rem)] font-black leading-[1.05] tracking-normal">{snapshot?.locked_title || 'The prompt is on its way'}</h2>{revealAt && <p className="mt-2 text-xs font-semibold sm:text-sm">Reveals {when(snapshot.reveal_at)}{remaining !== null && <span className="ml-2 inline-flex items-center gap-1 tabular-nums"><Clock3 className="h-3.5 w-3.5" />{remaining > 0 ? `${Math.floor(remaining / 3600000)}h ${Math.floor(remaining / 60000) % 60}m ${Math.floor(remaining / 1000) % 60}s` : 'Revealing…'}</span>}</p>}</div>
    </div>
    <div className="relative flex min-h-[105px] items-center justify-center overflow-hidden border-t-[3px] border-dotted border-[#171717] px-5 py-5 md:border-t-0 md:before:absolute md:before:inset-y-6 md:before:left-0 md:before:border-l-[3px] md:before:border-dotted md:before:border-[#171717] xl:px-10">
      <svg aria-hidden="true" viewBox="0 0 260 180" className="pointer-events-none absolute bottom-[-80px] left-0 h-[180px] w-[260px] text-[#c9e3ec] opacity-80"><circle cx="130" cy="155" r="90" fill="none" stroke="currentColor" strokeWidth="30" /><circle cx="130" cy="155" r="90" fill="none" stroke="#fff8e9" strokeWidth="32" strokeDasharray="27 115" transform="rotate(-40 130 155)" /><text x="190" y="52" fill="currentColor" fontFamily="sans-serif" fontSize="72" fontWeight="800">?</text><path d="M56 39l-16-9m37-8-7-19m-43 55-19-2" fill="none" stroke="currentColor" strokeWidth="10" strokeLinecap="round" /></svg>
      <span className="relative ml-auto inline-flex min-h-14 items-center gap-2 rounded-full border-[3px] border-[#111317] bg-[#cceafb] px-6 font-malevice text-xl font-black tracking-normal sm:text-2xl xl:min-h-[86px] xl:gap-3 xl:px-10 xl:text-[2.3rem]"><LockKeyhole className="h-6 w-6 stroke-[2.2] xl:h-9 xl:w-9" aria-hidden="true" />Locked</span>
    </div>
  </section>;
  return <PromptCardVisual document={{ title: prompt.title, subtitle: prompt.subtitle }} appearance={prompt.appearance} onOpen={() => navigateTo('#prompt')} />;
}
export function DashboardAnnouncements({ announcements = [], onMark }) {
  const visible = announcements.filter((item) => !item.dismissed_at).slice(0, 3);
  if (!visible.length) return null;
  return <section aria-label="Recent announcements" className="space-y-3">{visible.map((item) => <article key={item.id} className={`${box} relative bg-[#fffdf8] p-5 sm:p-6`}><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-black uppercase tracking-[.12em] text-[#0a726d]">{item.importance === 'important' ? 'Important announcement' : 'Announcement'} · {when(item.publish_at)}</p><h2 className="mt-2 font-malevice text-xl font-black sm:text-2xl">{item.title}</h2></div><button onClick={() => onMark([item.id], true)} aria-label={`Dismiss ${item.title} from home`} className="rounded-full p-1 hover:bg-[#eee9e0]"><X className="h-4 w-4" /></button></div>{item.image_path && <EventImage path={item.image_path} alt="" className="mt-3 max-h-52 w-full rounded-xl object-cover" />}<p className="mt-2 whitespace-pre-wrap text-sm leading-6">{item.description}</p>{item.link_url && <a href={item.link_url} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-2 text-sm font-bold text-[#08706c] underline">Open link <ArrowRight className="h-4 w-4" /></a>}</article>)}</section>;
}
export function NotificationBell({ announcements = [], onMark }) {
  const [open, setOpen] = useState(false);
  const unread = announcements.filter((item) => !item.read_at).length;
  return <div className="relative"><button type="button" onClick={() => setOpen((value) => !value)} aria-label={`Notifications, ${unread} unread`} aria-expanded={open} className="relative grid h-11 w-11 place-items-center rounded-full border-2 border-[#171717] bg-white transition-colors hover:bg-[#f1ecdf]"><Bell className="h-5 w-5" />{unread > 0 && <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-[#f15b54] px-1 text-[10px] font-black text-white">{unread}</span>}</button>{open && <div className="absolute right-0 top-14 z-50 max-h-[70dvh] w-[min(88vw,390px)] overflow-y-auto rounded-[20px] border-2 border-[#171717] bg-[#fffdf8] p-4"><div className="flex items-center justify-between gap-2"><h2 className="font-malevice text-lg font-black">Notifications</h2>{unread > 0 && <button onClick={() => onMark(announcements.map((item) => item.id), false)} className="text-xs font-bold underline">Mark all read</button>}</div>{announcements.length ? <div className="mt-3 grid gap-2">{announcements.map((item) => <button key={item.id} type="button" onClick={() => { onMark([item.id], false); setOpen(false); if (item.link_url?.startsWith('#')) window.location.hash = item.link_url; else if (item.link_url) window.open(item.link_url, '_blank', 'noopener,noreferrer'); }} className={`rounded-xl border border-[#171717] p-3 text-left text-sm ${item.read_at ? 'bg-white' : 'bg-[#e5f5e9]'}`}><span className="font-bold">{item.title}</span><span className="mt-1 block text-xs text-[#59645e]">{when(item.publish_at)}</span><span className="mt-2 line-clamp-3 block">{item.description}</span></button>)}</div> : <p className="mt-3 text-sm">No notifications yet.</p>}</div>}</div>;
}
export function PromptPage({ snapshot }) {
  const query = useQuery({ queryKey: ['eventPrompt', snapshot?.prompt?.version], queryFn: ({ signal }) => loadPromptDocument(signal), enabled: Boolean(snapshot?.prompt), staleTime: 5 * 60_000 });
  const document = query.data?.document;
  return <section className="mx-auto mt-7 max-w-[900px]"><button onClick={() => navigateTo('#projects')} className="mb-5 text-sm font-bold underline">← Back to dashboard</button>{!snapshot?.prompt ? <div className={`${box} bg-[#eeeae1] p-8`}><LockKeyhole className="h-7 w-7" /><h2 className="mt-4 font-malevice text-3xl font-black">{snapshot?.locked_title || 'The prompt is on its way'}</h2></div> : query.isPending ? <p>Loading prompt…</p> : query.error || !document ? <p role="alert">Could not open the prompt. Please retry.</p> : <article className={`${box} bg-[#fffdf8] p-6 sm:p-10`}><p className="text-xs font-black uppercase tracking-[.12em] text-[#08706c]">Official game jam prompt · {when(query.data.published_at)}</p><h2 className="mt-4 font-malevice text-4xl font-black sm:text-5xl">{document.title}</h2>{document.subtitle && <p className="mb-8 mt-3 text-lg text-[#42514a]">{document.subtitle}</p>}<PromptBlocks blocks={document.blocks} /></article>}</section>;
}
