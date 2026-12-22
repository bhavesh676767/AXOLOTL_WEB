import { useEffect, useMemo, useState } from 'react';
import { ArrowDownToLine, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import { downloadRegistrations, loadAdminRegistrations } from '../lib/adminRegistrations';

const date = (value) => value ? new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

export default function AdminRegistrations() {
  const [rows, setRows] = useState([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [exporting, setExporting] = useState('');
  useEffect(() => {
    let active = true;
    setLoading(true);
    loadAdminRegistrations().then((data) => { if (active) { setRows(data); setError(''); } })
      .catch((failure) => { if (active) setError(failure.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refreshKey]);
  const visible = useMemo(() => rows.filter((row) => `${row.full_name} ${row.email} ${row.phone} ${row.skill_level}`.toLowerCase().includes(query.toLowerCase().trim())), [rows, query]);
  const exportFile = async (format) => {
    setExporting(format);
    setError('');
    try { await downloadRegistrations(visible, format); }
    catch { setError('Export could not be created. Please retry.'); }
    finally { setExporting(''); }
  };
  return <section className="mt-7">
    <div className="flex flex-wrap items-end justify-between gap-4"><div><h2 className="font-malevice text-[clamp(1.7rem,3vw,2.4rem)] font-black">REGISTRATIONS.</h2><p className="mt-1 text-sm font-semibold text-[#5d6861]">{rows.length} accounts</p></div><button type="button" onClick={() => setRefreshKey((key) => key + 1)} disabled={loading} className="inline-flex items-center gap-2 rounded-full border border-[#171717] px-4 py-2 text-sm font-bold transition hover:bg-white disabled:opacity-50"><RefreshCw className="h-4 w-4" /> Refresh</button></div>
    <div className="mt-6 flex flex-wrap items-center justify-between gap-3"><label className="flex min-h-12 w-full max-w-md items-center gap-2 rounded-xl border border-[#171717] bg-white px-4"><Search className="h-4 w-4 shrink-0" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a registration" aria-label="Find a registration" className="min-w-0 flex-1 bg-transparent text-sm outline-none" /></label><div className="flex flex-wrap gap-2">{['xlsx', 'csv', 'json'].map((format) => <button key={format} type="button" onClick={() => exportFile(format)} disabled={loading || exporting || !visible.length} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#171717] bg-[#111317] px-4 text-xs font-extrabold uppercase text-white transition hover:bg-[#35403b] disabled:opacity-45"><ArrowDownToLine className="h-4 w-4" />{exporting === format ? 'Preparing…' : format === 'xlsx' ? 'Sheet' : format}</button>)}</div></div>
    {error && <p role="alert" className="mt-4 rounded-xl border border-[#ad4545] bg-[#fff0ef] px-4 py-3 text-sm font-semibold text-[#913838]">{error}</p>}
    {loading ? <p className="mt-6 text-sm font-semibold">Loading registrations…</p> : visible.length ? <div className="mt-5 grid gap-3">{visible.map((row) => <article key={row.id} className="rounded-[20px] border-[1.5px] border-[#171717] bg-white p-4 sm:p-5"><div className="flex flex-wrap items-center justify-between gap-2"><div className="flex flex-wrap items-center gap-2"><h3 className="font-malevice text-xl font-black">{row.full_name || 'Unfinished account'}</h3>{row.is_admin && <span className="inline-flex items-center gap-1 rounded-full border border-[#171717] px-2 py-0.5 text-[10px] font-extrabold"><ShieldCheck className="h-3 w-3" /> ADMIN</span>}</div><time className="text-xs font-semibold text-[#65716a]">{date(row.registered_at)}</time></div><div className="mt-3 grid gap-x-6 gap-y-2 break-words text-sm sm:grid-cols-2 xl:grid-cols-3"><p><b>Email</b> <span className="ml-1">{row.email || '—'}</span></p><p><b>Phone</b> <span className="ml-1">{row.phone || '—'}</span></p><p><b>Age</b> <span className="ml-1">{row.age ?? '—'}</span></p><p><b>Skill</b> <span className="ml-1">{row.skill_level || '—'}</span></p><p><b>Referred by</b> <span className="ml-1">{row.referrer_name || '—'}</span></p><p><b>Referred people</b> <span className="ml-1">{row.referred_count ?? 0}</span></p></div>{row.bio && <p className="mt-3 whitespace-pre-wrap break-words border-t border-[#e1e6df] pt-3 text-sm">{row.bio}</p>}</article>)}</div> : <p className="mt-6 rounded-xl border border-[#171717] bg-white p-5 text-sm font-semibold">No matching registrations.</p>}
  </section>;
}
