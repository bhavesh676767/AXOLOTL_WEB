import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDownToLine, RefreshCw, Search } from 'lucide-react';
import { supabase } from '../lib/supabase';

const formatTime = (value) => value ? new Date(value).toLocaleString() : '—';
const safeCsv = (value) => `"${String(value ?? '').replace(/^[=+@-]/, "'$&").replaceAll('"', '""')}"`;
const card = 'rounded-[20px] border-2 border-[#171717] bg-[#fffdf8] p-5';
const action = 'min-h-10 rounded-xl border-2 border-[#171717] bg-white px-4 text-xs font-bold transition-colors hover:bg-[#f4f0e9] disabled:opacity-50';

export default function AdminPayments({ userId }) {
  const client = useQueryClient();
  const [search, setSearch] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState('');
  const [resolution, setResolution] = useState({});
  const query = useQuery({
    queryKey: ['adminPayments', userId, submittedSearch], staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_payment_overview', { p_search: submittedSearch, p_limit: 60 });
      if (error) throw error;
      return data;
    },
  });
  const data = query.data || { transactions: [], open_orders: [], issues: [] };
  const reconcile = async (orderId) => {
    setBusy(orderId); setMessage('');
    try {
      const { data: result, error } = await supabase.functions.invoke('registration-payment?action=admin_reconcile', { body: { orderId } });
      if (error) throw new Error(result?.error || 'Could not check this order.');
      setMessage(result.result === 'paid' ? 'Payment confirmed from Razorpay.' : `Gateway status: ${result.result}.`);
      await client.invalidateQueries({ queryKey: ['adminPayments', userId] });
    } catch (error) { setMessage(error.message); }
    finally { setBusy(''); }
  };
  const resolve = async (issueId) => {
    const note = resolution[issueId]?.trim();
    if (!note || note.length < 15) { setMessage('Add at least 15 characters of provider evidence.'); return; }
    setBusy(String(issueId)); setMessage('');
    try {
      const { error } = await supabase.rpc('resolve_payment_issue', { p_issue_id: issueId, p_resolution: note });
      if (error) throw error;
      setResolution((current) => ({ ...current, [issueId]: '' }));
      setMessage('Issue resolution recorded.');
      await client.invalidateQueries({ queryKey: ['adminPayments', userId] });
    } catch { setMessage('Could not save the resolution. Please retry.'); }
    finally { setBusy(''); }
  };
  const exportCsv = () => {
    const columns = ['payment_id', 'order_id', 'full_name', 'email', 'gateway_status', 'amount_paise', 'amount_refunded_paise', 'refund_status', 'is_duplicate', 'updated_at'];
    const lines = [columns.join(','), ...data.transactions.map((row) => columns.map((column) => safeCsv(row[column])).join(','))];
    const url = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = 'axolotl-payments.csv'; link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <section className="mt-6 space-y-5" aria-label="Payment management">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-malevice text-2xl font-black">PAYMENTS.</h2><p className="text-sm text-[#59645e]">Gateway records and items needing review</p></div><div className="flex gap-2"><button onClick={() => query.refetch()} disabled={query.isFetching} className={action}><RefreshCw className="mr-1 inline h-4 w-4" /> Refresh</button><button onClick={exportCsv} disabled={!data.transactions.length} className={action}><ArrowDownToLine className="mr-1 inline h-4 w-4" /> CSV</button></div></div>
    <form onSubmit={(event) => { event.preventDefault(); setSubmittedSearch(search.trim()); }} className="flex max-w-lg gap-2"><label className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl border-2 border-[#171717] bg-white px-3"><Search className="h-4 w-4" /><input value={search} onChange={(event) => setSearch(event.target.value)} maxLength={80} placeholder="Name, email or transaction reference" aria-label="Search payments" className="min-w-0 flex-1 bg-transparent text-sm outline-none" /></label><button className={action}>Search</button></form>
    {message && <p role="status" className="rounded-xl bg-[#e8f1e9] p-3 text-sm font-semibold">{message}</p>}
    {query.error && <p role="alert" className="rounded-xl bg-[#fff0ef] p-3 text-sm">Could not load payment records. Retry shortly.</p>}
    {query.isPending ? <p className="text-sm">Loading payment records…</p> : <>
      <div className={card}><h3 className="text-lg font-extrabold">Needs review · {data.issues.length}</h3>{data.issues.length ? <div className="mt-3 grid gap-3">{data.issues.map((issue) => <div key={issue.id} className="rounded-xl border border-[#b9c5ba] bg-white p-4 text-sm"><p><b>{issue.issue_type.replaceAll('_', ' ')}</b> · {issue.full_name}</p><p className="mt-1 break-all text-xs text-[#59645e]">{issue.payment_id || issue.order_id} · {formatTime(issue.created_at)}</p><p className="mt-2">{issue.detail}</p><div className="mt-3 flex flex-wrap gap-2"><input value={resolution[issue.id] || ''} onChange={(event) => setResolution((current) => ({ ...current, [issue.id]: event.target.value }))} maxLength={500} placeholder="Provider evidence and resolution" aria-label={`Resolve issue for ${issue.full_name}`} className="min-h-10 min-w-[200px] flex-1 rounded-xl border border-[#171717] px-3 text-sm" /><button onClick={() => resolve(issue.id)} disabled={Boolean(busy)} className={action}>Record resolution</button></div></div>)}</div> : <p className="mt-2 text-sm text-[#59645e]">No unresolved discrepancies.</p>}</div>
      <div className={card}><h3 className="text-lg font-extrabold">Open orders · {data.open_orders.length}</h3>{data.open_orders.length ? <div className="mt-3 grid gap-2">{data.open_orders.map((order) => <div key={order.order_id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#b9c5ba] bg-white p-3 text-sm"><div><b>{order.full_name}</b> · {order.gateway_status}<p className="break-all text-xs text-[#59645e]">{order.order_id} · {formatTime(order.created_at)}</p></div><button onClick={() => reconcile(order.order_id)} disabled={Boolean(busy)} className={action}>{busy === order.order_id ? 'Checking…' : 'Check gateway'}</button></div>)}</div> : <p className="mt-2 text-sm text-[#59645e]">No open orders.</p>}</div>
      <div className={card}><h3 className="text-lg font-extrabold">Transactions</h3>{data.transactions.length ? <div className="mt-3 grid gap-2">{data.transactions.map((transaction) => <div key={transaction.payment_id} className="rounded-xl border border-[#b9c5ba] bg-white p-3 text-sm"><div className="flex flex-wrap justify-between gap-2"><b>{transaction.full_name}</b><span className="font-bold">{transaction.gateway_status}{transaction.is_duplicate ? ' · Duplicate review' : ''}</span></div><p className="mt-1 break-all text-xs text-[#59645e]">{transaction.payment_id} · {transaction.order_id}</p><p className="mt-1 text-xs">₹{(transaction.amount_paise / 100).toFixed(2)} · Refunded ₹{(transaction.amount_refunded_paise / 100).toFixed(2)} · {formatTime(transaction.updated_at)}</p></div>)}</div> : <p className="mt-2 text-sm text-[#59645e]">No transactions found.</p>}</div>
    </>}
  </section>;
}
