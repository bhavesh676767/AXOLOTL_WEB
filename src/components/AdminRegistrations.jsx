import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDownToLine, Ban, Pencil, RefreshCw, Search, VolumeX, X } from 'lucide-react';
import { downloadRegistrations, loadAdminModeration, loadAdminRegistrations, moderateMember } from '../lib/adminRegistrations';
import { skillLevels } from '../lib/profile';
import AdminPayments from './AdminPayments';
import AdminEventControls from './AdminEventControls';
import AdminQuestions from './AdminQuestions';

const date = (value) => value ? new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

function RegistrationList({ currentUserId }) {
  const queryClient = useQueryClient();
  const registrationsQuery = useQuery({ queryKey: ['adminRegistrations', currentUserId], queryFn: () => Promise.all([loadAdminRegistrations(), loadAdminModeration()]), staleTime: 5 * 60_000, refetchOnWindowFocus: true });
  const [rows, status] = registrationsQuery.data || [[], {}];
  const [query, setQuery] = useState('');
  const loading = registrationsQuery.isPending;
  const [localError, setError] = useState('');
  const error = localError || registrationsQuery.error?.message || '';
  const [exporting, setExporting] = useState('');
  const [dialog, setDialog] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!dialog) return undefined;
    const onKey = (event) => { if (event.key === 'Escape' && !saving) setDialog(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [Boolean(dialog), saving]);

  const visible = useMemo(() => rows.filter((row) =>
    `${row.full_name} ${row.email} ${row.phone} ${row.skill_level}`.toLowerCase().includes(query.toLowerCase().trim())
  ), [rows, query]);

  const exportFile = async (format) => {
    setExporting(format); setError('');
    try { await downloadRegistrations(visible, format); }
    catch { setError('Export could not be created. Please retry.'); }
    finally { setExporting(''); }
  };

  const openAction = (row, action) => {
    if (row.is_admin || row.id === currentUserId) return;
    setError('');
    setDialog({ row, action, reason: '', hours: 24, fields: {
      fullName: row.full_name || '', age: row.age ?? '', phone: row.phone || '',
      bio: row.bio || '', skillLevel: row.skill_level || 'not_him',
      profileColor: row.profile_color || '#53b29e',
    } });
  };

  const setField = (key, value) => setDialog((current) => ({ ...current, fields: { ...current.fields, [key]: value } }));

  const saveAction = async (event) => {
    event.preventDefault();
    if (!dialog || saving) return;
    setSaving(true); setError('');
    try {
      await moderateMember({
        targetId: dialog.row.id, action: dialog.action, reason: dialog.reason,
        hours: dialog.action === 'mute' ? Number(dialog.hours) : undefined,
        fields: dialog.action === 'edit' ? { ...dialog.fields, age: Number(dialog.fields.age) } : undefined,
      });
      setDialog(null);
      queryClient.invalidateQueries({ queryKey: ['adminRegistrations', currentUserId] });
    } catch (failure) { setError(failure.message); }
    finally { setSaving(false); }
  };

  return <section className="mt-7">
    <div className="flex flex-wrap items-end justify-between gap-4"><div><h2 className="font-malevice text-[clamp(1.7rem,3vw,2.4rem)] font-black">REGISTRATIONS.</h2><p className="mt-1 text-sm font-semibold text-[#5d6861]">{rows.length} confirmed</p></div><button type="button" onClick={() => registrationsQuery.refetch()} disabled={registrationsQuery.isFetching} className="inline-flex items-center gap-2 rounded-full border border-[#171717] px-4 py-2 text-sm font-bold transition hover:bg-white disabled:opacity-50"><RefreshCw className="h-4 w-4" /> Refresh</button></div>
    <div className="mt-6 flex flex-wrap items-center justify-between gap-3"><label className="flex min-h-12 w-full max-w-md items-center gap-2 rounded-xl border border-[#171717] bg-white px-4"><Search className="h-4 w-4 shrink-0" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a registration" aria-label="Find a registration" className="min-w-0 flex-1 bg-transparent text-sm outline-none" /></label><div className="flex flex-wrap gap-2">{['xlsx', 'csv', 'json'].map((format) => <button key={format} type="button" onClick={() => exportFile(format)} disabled={loading || exporting || !visible.length} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#171717] bg-[#111317] px-4 text-xs font-extrabold uppercase text-white transition hover:bg-[#35403b] disabled:opacity-45"><ArrowDownToLine className="h-4 w-4" />{exporting === format ? 'Preparing…' : format === 'xlsx' ? 'Sheet' : format}</button>)}</div></div>
    {error && !dialog && <p role="alert" className="mt-4 rounded-xl border border-[#ad4545] bg-[#fff0ef] px-4 py-3 text-sm font-semibold text-[#913838]">{error}</p>}
    {loading ? <p className="mt-6 text-sm font-semibold">Loading registrations…</p> : visible.length ? <div className="mt-5 grid gap-3">{visible.map((row) => {
      const banned = Boolean(status[row.id]?.banned_at);
      const muted = Boolean(status[row.id]?.muted_until && new Date(status[row.id].muted_until) > new Date());
      return <article key={row.id} className="rounded-[20px] border-[2px] border-[#171717] bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex flex-wrap items-center gap-2"><h3 className="font-malevice text-xl font-black">{row.full_name}</h3>{row.is_admin && <span className="admin-badge relative inline-flex items-center rounded-full border border-[#171717] px-2 py-1 font-sans text-[10px] font-bold leading-none tracking-[.04em]">ADMIN</span>}{banned && <span className="rounded-full bg-[#f5d6d4] px-2 py-1 text-[10px] font-bold uppercase text-[#8d2929]">Banned</span>}{muted && <span className="rounded-full bg-[#f6e6c8] px-2 py-1 text-[10px] font-bold uppercase text-[#80561c]">Muted</span>}</div><time className="text-xs font-semibold text-[#65716a]">{date(row.registered_at)}</time></div>
        <div className="mt-3 grid gap-x-6 gap-y-2 break-words text-sm sm:grid-cols-2 xl:grid-cols-3"><p><b>Email</b> <span className="ml-1">{row.email || '—'}</span></p><p><b>Phone</b> <span className="ml-1">{row.phone || '—'}</span></p><p><b>Age</b> <span className="ml-1">{row.age ?? '—'}</span></p><p><b>Skill</b> <span className="ml-1">{row.skill_level || '—'}</span></p><p><b>Referred by</b> <span className="ml-1">{row.referrer_name || '—'}</span></p><p><b>Referred people</b> <span className="ml-1">{row.referred_count ?? 0}</span></p></div>
        {row.bio && <p className="mt-3 whitespace-pre-wrap break-words border-t border-[#e1e6df] pt-3 text-sm">{row.bio}</p>}
        {row.id !== currentUserId && !row.is_admin && !status.__unavailable && <div className="mt-4 flex flex-wrap gap-2 border-t border-[#e1e6df] pt-4"><button type="button" onClick={() => openAction(row, 'edit')} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-[#171717] px-4 text-xs font-bold hover:bg-[#f4f0e9]"><Pencil className="h-3.5 w-3.5" /> Edit</button><button type="button" onClick={() => openAction(row, muted ? 'unmute' : 'mute')} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-[#171717] px-4 text-xs font-bold hover:bg-[#f4f0e9]"><VolumeX className="h-3.5 w-3.5" /> {muted ? 'Unmute' : 'Mute'}</button><button type="button" onClick={() => openAction(row, banned ? 'unban' : 'ban')} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-[#a13d38] px-4 text-xs font-bold text-[#8d2929] hover:bg-[#fff0ef]"><Ban className="h-3.5 w-3.5" /> {banned ? 'Unban' : 'Ban'}</button></div>}
      </article>;
    })}</div> : <p className="mt-6 rounded-xl border border-[#171717] bg-white p-5 text-sm font-semibold">No matching registrations.</p>}

    {dialog && <div className="fixed inset-0 z-[100] grid place-items-center bg-[#07090e]/65 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setDialog(null); }}><form onSubmit={saveAction} role="dialog" aria-modal="true" aria-labelledby="moderation-title" className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-[24px] border-2 border-[#171717] bg-[#fffdf8] p-5 sm:p-7">
      <div className="flex items-start justify-between gap-4"><div><h3 id="moderation-title" className="font-malevice text-2xl font-black uppercase">{dialog.action} {dialog.row.full_name}</h3><p className="mt-1 text-sm text-[#5d6861]">This action is recorded for the organisers.</p></div><button type="button" onClick={() => setDialog(null)} disabled={saving} aria-label="Close" className="grid h-9 w-9 shrink-0 place-items-center rounded-full hover:bg-[#edeae3]"><X className="h-5 w-5" /></button></div>
      {dialog.action === 'edit' && <div className="mt-5 grid gap-3 sm:grid-cols-2">{[['fullName','Full name','text'],['age','Age','number'],['phone','Phone','tel'],['bio','Bio','text']].map(([key,label,type]) => <label key={key} className={`grid gap-1 text-xs font-bold ${key === 'bio' ? 'sm:col-span-2' : ''}`}>{label}<input type={type} value={dialog.fields[key]} onChange={(event) => setField(key, event.target.value)} className="min-h-11 rounded-xl border border-[#aab4ae] bg-white px-3 text-sm font-normal" required={key !== 'bio'} /></label>)}<label className="grid gap-1 text-xs font-bold">Skill level<select value={dialog.fields.skillLevel} onChange={(event) => setField('skillLevel', event.target.value)} className="min-h-11 rounded-xl border border-[#aab4ae] bg-white px-3 text-sm font-normal">{skillLevels.map((skill) => <option key={skill.value} value={skill.value}>{skill.label}</option>)}</select></label><label className="grid gap-1 text-xs font-bold">Profile color<input type="color" value={dialog.fields.profileColor} onChange={(event) => setField('profileColor', event.target.value)} className="min-h-11 w-full rounded-xl border border-[#aab4ae] bg-white px-2" /></label></div>}
      {dialog.action === 'mute' && <label className="mt-5 grid gap-1 text-xs font-bold">Duration<select value={dialog.hours} onChange={(event) => setDialog((current) => ({ ...current, hours: Number(event.target.value) }))} className="min-h-11 rounded-xl border border-[#aab4ae] bg-white px-3 text-sm font-normal"><option value={1}>1 hour</option><option value={24}>24 hours</option><option value={168}>7 days</option></select></label>}
      <label className="mt-5 grid gap-1 text-xs font-bold">Reason<input autoFocus type="text" minLength={3} maxLength={240} required value={dialog.reason} onChange={(event) => setDialog((current) => ({ ...current, reason: event.target.value }))} placeholder="Why is this needed?" className="min-h-11 rounded-xl border border-[#aab4ae] bg-white px-3 text-sm font-normal" /></label>
      {error && <p role="alert" className="mt-3 text-sm font-semibold text-[#9d3632]">{error}</p>}
      <div className="mt-6 flex justify-end gap-2"><button type="button" onClick={() => setDialog(null)} disabled={saving} className="min-h-11 rounded-full border border-[#171717] px-5 text-sm font-bold">Cancel</button><button type="submit" disabled={saving || dialog.reason.trim().length < 3} className="min-h-11 rounded-full bg-[#171717] px-6 text-sm font-bold text-white disabled:opacity-50">{saving ? 'Saving…' : `Confirm ${dialog.action}`}</button></div>
    </form></div>}
  </section>;
}

export default function AdminRegistrations({ currentUserId }) {
  const [view, setView] = useState('registrations');
  return <><div role="tablist" aria-label="Admin sections" className="mt-7 flex flex-wrap gap-2">{[['registrations', 'Registrations'], ['payments', 'Payments'], ['event', 'Event controls'], ['questions', 'Community Q&A']].map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={view === key} onClick={() => setView(key)} className={`min-h-11 rounded-full border-2 border-[#171717] px-5 text-sm font-bold transition-colors ${view === key ? 'bg-[#111317] text-white' : 'bg-white hover:bg-[#eee9e0]'}`}>{label}</button>)}</div>{view === 'payments' ? <AdminPayments userId={currentUserId} /> : view === 'event' ? <AdminEventControls userId={currentUserId} /> : view === 'questions' ? <AdminQuestions /> : <RegistrationList currentUserId={currentUserId} />}</>;
}
