import { useEffect, useMemo, useState } from 'react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Check, ChevronDown, Flag, ImagePlus, LockKeyhole, MessageCircle, Pin, Plus, Search, Send, ThumbsUp, X } from 'lucide-react';
import { qaCall, questionError, questionImageUrls, uploadQuestionImage } from '../lib/questions';
import { navigateTo } from '../utils/navigation';

const box = 'rounded-[22px] border-2 border-[#171717] bg-[#fffaf2]';
const field = 'w-full min-h-11 rounded-xl border-2 border-[#171717] bg-white px-4 py-3 text-sm outline-none focus-visible:ring-4 focus-visible:ring-[#0b807b]/15';
const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border-2 border-[#171717] px-4 py-2 text-sm font-bold transition-colors hover:bg-[#ebe8dd] disabled:cursor-not-allowed disabled:opacity-50';
const darkButton = `${button} bg-[#111317] text-white hover:bg-[#303237]`;
const when = (date) => new Date(date).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const filters = [['all', 'All Questions'], ['mine', 'My Questions'], ['unanswered', 'Unanswered'], ['resolved', 'Resolved'], ['official', 'Officially Answered'], ['faq', 'Official FAQ']];
const statuses = { open: 'Open', awaiting: 'Awaiting organizer', answered: 'Answered', resolved: 'Resolved', locked: 'Locked' };

// Text is never inserted as HTML. Links are constrained to https URLs.
function RichText({ children }) {
  return <div className="whitespace-pre-wrap break-words leading-7">{String(children || '').split(/(\*\*[^*\n]+\*\*|_[^_\n]+_|\[[^\]\n]{1,100}\]\(https:\/\/[^\s)]+\))/g).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith('_') && part.endsWith('_')) return <em key={index}>{part.slice(1, -1)}</em>;
    const link = part.match(/^\[([^\]]+)\]\((https:\/\/[^\s)]+)\)$/);
    return link ? <a key={index} href={link[2]} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#006e70] underline">{link[1]}</a> : part;
  })}</div>;
}

function Status({ status }) { return <span className={`inline-flex rounded-full border border-[#171717] px-3 py-1 text-xs font-bold ${status === 'resolved' ? 'bg-[#d5eccd]' : status === 'locked' ? 'bg-[#e4e4e4]' : status === 'awaiting' ? 'bg-[#ffe6a6]' : 'bg-white'}`}>{statuses[status] || status}</span>; }
function Official() { return <span className="inline-flex rounded-full border border-[#171717] bg-[#d6e8c4] px-2.5 py-1 text-[11px] font-black uppercase tracking-wide">Verified organizer · Official answer</span>; }

function Attachments({ paths = [] }) {
  const urls = useQuery({ queryKey: ['qa', 'media', paths.join('|')], queryFn: () => questionImageUrls(paths), enabled: paths.length > 0, staleTime: 45 * 60_000 });
  if (!paths.length) return null;
  return <div className="mt-4 flex flex-wrap gap-3">{urls.data?.map((url, index) => url && <a key={paths[index]} href={url} target="_blank" rel="noopener noreferrer" aria-label={`Open attachment ${index + 1}`}><img loading="lazy" src={url} alt={`Question attachment ${index + 1}`} className="h-28 w-40 rounded-xl border border-[#171717] object-cover transition-transform hover:scale-[1.02]" /></a>)}</div>;
}

function QuestionEditor({ initial, categories, onDone, onCancel }) {
  const client = useQueryClient();
  const [title, setTitle] = useState(initial?.title || '');
  const [body, setBody] = useState(initial?.body || '');
  const [category, setCategory] = useState(initial?.category_id || categories.find((item) => item.active)?.id || '');
  useEffect(() => { if (!category && categories.length) setCategory(categories.find((item) => item.active)?.id || ''); }, [categories, category]);
  const [images, setImages] = useState((initial?.attachments || []).map((item) => item.path));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [debounced, setDebounced] = useState('');
  useEffect(() => { const timer = setTimeout(() => setDebounced(`${title} ${body.slice(0, 80)}`.trim()), 450); return () => clearTimeout(timer); }, [title, body]);
  const similar = useQuery({ queryKey: ['qa', 'suggest', debounced], queryFn: ({ signal }) => qaCall('qa_suggest', { p_text: debounced }, signal), enabled: !initial && debounced.length >= 8, staleTime: 5 * 60_000 });
  const addImages = async (event) => {
    const files = [...event.target.files].slice(0, 3 - images.length);
    if (!files.length) return;
    setBusy(true); setError('');
    try { for (const file of files) { const path = await uploadQuestionImage(file); setImages((current) => [...current, path]); } }
    catch (failure) { setError(questionError(failure)); }
    finally { setBusy(false); event.target.value = ''; }
  };
  const save = async (event) => {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const id = await qaCall('qa_save_question', { p_id: initial?.id || null, p_category: category,
        p_title: title.trim(), p_body: body.trim(), p_images: images });
      await client.invalidateQueries({ queryKey: ['qa', 'feed'] });
      await client.invalidateQueries({ queryKey: ['qa', 'detail', id] });
      onDone(id);
    } catch (failure) { setError(questionError(failure)); }
    finally { setBusy(false); }
  };
  return <form onSubmit={save} className={`${box} mt-6 p-5 sm:p-7`} aria-label={initial ? 'Edit question' : 'Ask a question'}>
    <div className="flex items-center justify-between gap-3"><h2 className="font-malevice text-2xl font-black">{initial ? 'EDIT QUESTION.' : 'ASK THE JAM.'}</h2><button type="button" onClick={onCancel} aria-label="Close editor" className="rounded-full p-2 hover:bg-[#e8e5dc]"><X className="h-5 w-5" /></button></div>
    <p className="mt-2 text-sm text-[#57625d]">For payment disputes, account issues, or private details, use <button type="button" onClick={() => navigateTo('#questions/support')} className="font-bold text-[#006e70] underline">private support</button>. Don’t post phone numbers, transaction references, passwords, or payment details here.</p>
    <div className="mt-5 grid gap-4"><label className="grid gap-1 text-sm font-bold">Title<input className={field} value={title} onChange={(event) => setTitle(event.target.value)} minLength={8} maxLength={140} required placeholder="What would you like to know?" /></label>
      <label className="grid gap-1 text-sm font-bold">Category<select className={field} value={category} onChange={(event) => setCategory(event.target.value)} required>{categories.filter((item) => item.active).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <label className="grid gap-1 text-sm font-bold">Details<textarea className={`${field} min-h-40 resize-y`} value={body} onChange={(event) => setBody(event.target.value)} minLength={20} maxLength={8000} required placeholder="Add the context that would help others answer…" /></label>
      <p className="-mt-2 text-xs text-[#617069]">Use **bold**, _italics_, and [link text](https://example.com). Links open in a new tab.</p>
      {images.length < 3 && <label className={`${button} w-fit cursor-pointer`}><ImagePlus className="h-4 w-4" /> Add image<input type="file" accept="image/*" multiple hidden onChange={addImages} disabled={busy} /></label>}
      {images.length > 0 && <div className="flex flex-wrap gap-2">{images.map((path, index) => <button key={path} type="button" onClick={() => setImages((current) => current.filter((item) => item !== path))} className={`${button} !min-h-8 !py-1`}>Image {index + 1} <X className="h-3 w-3" /></button>)}</div>}
    </div>
    {!initial && similar.data?.length > 0 && <aside className="mt-5 rounded-xl border border-[#171717] bg-[#e8f2df] p-4"><p className="text-sm font-black">Similar questions</p><div className="mt-2 grid gap-1">{similar.data.map((item) => <button key={item.id} type="button" onClick={() => navigateTo(`#questions/q/${item.id}`)} className="text-left text-sm font-semibold text-[#006e70] underline">{item.title} · {statuses[item.status]}</button>)}</div><p className="mt-2 text-xs">You can still ask your question.</p></aside>}
    {error && <p role="alert" className="mt-4 text-sm font-semibold text-[#9e3636]">{error}</p>}
    <div className="mt-6 flex flex-wrap gap-2"><button type="submit" disabled={busy || !category} className={darkButton}>{busy ? 'Saving…' : initial ? 'Save changes' : 'Post question'} <ArrowRight className="h-4 w-4" /></button><button type="button" onClick={onCancel} className={button}>Cancel</button></div>
  </form>;
}

function AnswerEditor({ questionId, initial, official, onDone, onCancel }) {
  const [body, setBody] = useState(initial?.body || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const save = async (event) => {
    event.preventDefault(); setBusy(true); setError('');
    try { await qaCall('qa_save_answer', { p_id: initial?.id || null, p_question: questionId, p_body: body.trim(), p_official: official }); onDone(); }
    catch (failure) { setError(questionError(failure)); }
    finally { setBusy(false); }
  };
  return <form onSubmit={save} className={`${box} mt-4 p-5`}><label className="text-sm font-bold">{official ? 'Official organizer response' : initial ? 'Edit answer' : 'Your answer'}<textarea autoFocus className={`${field} mt-2 min-h-32 resize-y`} value={body} onChange={(event) => setBody(event.target.value)} minLength={3} maxLength={8000} required placeholder="Share a helpful answer…" /></label>{error && <p role="alert" className="mt-2 text-sm text-[#9e3636]">{error}</p>}<div className="mt-3 flex gap-2"><button className={darkButton} disabled={busy}>{busy ? 'Saving…' : 'Post answer'}</button><button type="button" className={button} onClick={onCancel}>Cancel</button></div></form>;
}

function ReportButton({ type, id }) {
  const [open, setOpen] = useState(false); const [reason, setReason] = useState(''); const [error, setError] = useState(''); const [sent, setSent] = useState(false);
  const save = async (event) => { event.preventDefault(); try { await qaCall('qa_report', { p_type: type, p_target: id, p_reason: reason.trim() }); setSent(true); setOpen(false); } catch (failure) { setError(questionError(failure)); } };
  if (sent) return <span className="text-xs text-[#5b665f]">Reported</span>;
  return <span className="relative inline-block"><button type="button" onClick={() => setOpen(!open)} className="inline-flex items-center gap-1 text-xs font-semibold text-[#56615a] hover:underline"><Flag className="h-3.5 w-3.5" /> Report</button>{open && <form onSubmit={save} className="absolute bottom-full left-0 z-10 mb-2 w-64 rounded-xl border-2 border-[#171717] bg-white p-3"><label className="text-xs font-bold">Why are you reporting this?<input autoFocus className={`${field} mt-1`} minLength={5} maxLength={500} required value={reason} onChange={(event) => setReason(event.target.value)} /></label>{error && <p className="mt-1 text-xs text-red-700">{error}</p>}<button className={`${darkButton} mt-2 !min-h-9`}>Send report</button></form>}</span>;
}

function Discussion({ id, user, profile, categories }) {
  const client = useQueryClient();
  const question = useQuery({ queryKey: ['qa', 'detail', id], queryFn: ({ signal }) => qaCall('qa_detail', { p_id: id }, signal), staleTime: 60_000 });
  const answers = useQuery({ queryKey: ['qa', 'answers', id], queryFn: ({ signal }) => qaCall('qa_answers_list', { p_question: id }, signal), staleTime: 30_000 });
  const [editing, setEditing] = useState(false); const [answerEditor, setAnswerEditor] = useState(null); const [replyTo, setReplyTo] = useState(null); const [reply, setReply] = useState(''); const [error, setError] = useState('');
  const refresh = async () => { await Promise.all([client.invalidateQueries({ queryKey: ['qa', 'detail', id] }), client.invalidateQueries({ queryKey: ['qa', 'answers', id] }), client.invalidateQueries({ queryKey: ['qa', 'feed'] })]); };
  const action = async (name, args) => { setError(''); try { await qaCall(name, args); await refresh(); return true; } catch (failure) { setError(questionError(failure)); return false; } };
  const adminAction = (name, target) => action('qa_admin_action', { p_action: name, p_target: target });
  const sendReply = async (event, answerId) => { event.preventDefault(); if (await action('qa_reply', { p_id: null, p_answer: answerId, p_body: reply.trim() })) { setReply(''); setReplyTo(null); } };
  if (question.isPending) return <div className="mt-7 grid gap-3" aria-label="Loading question"><div className="h-40 animate-pulse rounded-2xl bg-[#e6e3db]" /><div className="h-32 animate-pulse rounded-2xl bg-[#e6e3db]" /></div>;
  if (question.error || !question.data) return <div className={`${box} mt-7 p-6`}><p>Question unavailable.</p><button onClick={() => navigateTo('#questions')} className={`${button} mt-4`}>Back to Questions</button></div>;
  const q = question.data; const isAuthor = q.author_id === user.id;
  return <section className="mt-7"><button onClick={() => navigateTo('#questions')} className="inline-flex items-center gap-2 text-sm font-bold hover:underline"><ArrowLeft className="h-4 w-4" /> All questions</button>
    {editing ? <QuestionEditor initial={q} categories={categories} onDone={() => { setEditing(false); refresh(); }} onCancel={() => setEditing(false)} /> : <article className={`${box} mt-5 p-5 sm:p-7`}><div className="flex flex-wrap items-center gap-2"><Status status={q.status} /><span className="rounded-full bg-[#eee9dc] px-3 py-1 text-xs font-bold">{q.category_name}</span>{q.pinned && <span className="inline-flex items-center gap-1 text-xs font-bold"><Pin className="h-3 w-3" /> Pinned</span>}{q.faq && <span className="text-xs font-black text-[#08726b]">FAQ</span>}</div><h2 className="mt-4 break-words font-malevice text-[clamp(1.7rem,4vw,2.7rem)] font-black leading-tight">{q.title}</h2><p className="mt-2 text-sm text-[#536159]">Asked by <b>{q.author_name}</b>{q.author_admin && <span className="ml-2 rounded-full border border-[#171717] px-2 py-0.5 text-[10px] font-bold">ADMIN</span>} · {when(q.created_at)}{q.edited_at && ' · edited'}</p><div className="mt-5 border-t border-[#171717] pt-5 text-[15px]"><RichText>{q.body}</RichText></div><Attachments paths={q.attachments?.map((item) => item.path)} /><div className="mt-5 flex flex-wrap gap-4">{isAuthor && q.status !== 'locked' && <button onClick={() => setEditing(true)} className="text-xs font-bold text-[#006e70] hover:underline">Edit question</button>}{!isAuthor && <ReportButton type="question" id={q.id} />}</div>{profile.is_admin && <div className="mt-5 flex flex-wrap gap-2 border-t border-[#171717]/30 pt-4">{[[q.pinned ? 'unpin' : 'pin',q.pinned ? 'Unpin' : 'Pin'],[q.faq ? 'unfaq' : 'faq',q.faq ? 'Remove FAQ' : 'Add to FAQ'],['awaiting','Request info'],[q.status === 'resolved' ? 'reopen' : 'resolve',q.status === 'resolved' ? 'Reopen' : 'Resolve'],[q.status === 'locked' ? 'reopen' : 'lock',q.status === 'locked' ? 'Unlock' : 'Lock'],['archive','Archive']].map(([name,label]) => <button key={name} onClick={() => adminAction(name,q.id)} className={button}>{label}</button>)}</div>}</article>}
    <div className="mt-7 flex flex-wrap items-center justify-between gap-3"><h3 className="font-malevice text-2xl font-black">ANSWERS. <span className="font-sans text-base">{q.answer_count}</span></h3>{q.status !== 'locked' && <div className="flex gap-2"><button onClick={() => setAnswerEditor({ official: false })} className={button}><Plus className="h-4 w-4" /> Answer</button>{profile.is_admin && <button onClick={() => setAnswerEditor({ official: true })} className={darkButton}>Official answer</button>}</div>}</div>
    {answerEditor && <AnswerEditor key={answerEditor.initial?.id || String(answerEditor.official)} questionId={id} initial={answerEditor.initial} official={answerEditor.official} onCancel={() => setAnswerEditor(null)} onDone={() => { setAnswerEditor(null); refresh(); }} />}
    {error && <p role="alert" className="mt-3 text-sm font-bold text-[#9e3636]">{error}</p>}
    {answers.isPending ? <div className="mt-4 h-28 animate-pulse rounded-2xl bg-[#e6e3db]" /> : <div className="mt-4 grid gap-3">{(answers.data || []).map((answer) => <article key={answer.id} className={`${box} p-5 sm:p-6 ${answer.official ? '!bg-[#e3f2d9]' : ''}`}><div className="flex flex-wrap items-center gap-2">{answer.official && <Official />}{answer.pinned && <span className="inline-flex items-center gap-1 text-xs font-bold"><Pin className="h-3 w-3" /> Pinned</span>}{q.accepted_answer_id === answer.id && <span className="inline-flex items-center gap-1 rounded-full border border-[#171717] bg-[#c7edbc] px-2.5 py-1 text-xs font-bold"><Check className="h-3 w-3" /> Accepted solution</span>}</div><p className="mt-3 text-sm text-[#536159]"><b>{answer.author_name}</b> · {when(answer.created_at)}{answer.edited_at && ' · edited'}</p><div className="mt-3"><RichText>{answer.body}</RichText></div><div className="mt-4 flex flex-wrap items-center gap-4"><button type="button" disabled={answer.author_id === user.id || q.status === 'locked'} onClick={() => action('qa_vote', { p_answer: answer.id, p_vote: !answer.voted })} aria-label={`${answer.voted ? 'Remove vote from' : 'Upvote'} answer by ${answer.author_name}`} className={`inline-flex items-center gap-1.5 rounded-full border border-[#171717] px-3 py-1.5 text-xs font-bold transition-transform active:scale-95 disabled:opacity-50 ${answer.voted ? 'bg-[#d6e8c4]' : 'bg-white'}`}><ThumbsUp className="h-3.5 w-3.5" /> {answer.vote_count}</button>{isAuthor && q.status !== 'locked' && q.accepted_answer_id !== answer.id && <button onClick={() => action('qa_accept', { p_question: id, p_answer: answer.id })} className="text-xs font-bold text-[#006e70] hover:underline">Accept solution</button>}{answer.author_id === user.id && q.status !== 'locked' && <button onClick={() => setAnswerEditor({ initial: answer, official: answer.official })} className="text-xs font-bold hover:underline">Edit</button>}{!answer.official && answer.author_id !== user.id && <ReportButton type="answer" id={answer.id} />}{q.status !== 'locked' && (answer.replies?.length || 0) < 8 && <button onClick={() => setReplyTo(replyTo === answer.id ? null : answer.id)} className="text-xs font-bold hover:underline">Reply</button>}</div>{profile.is_admin && <div className="mt-4 flex flex-wrap gap-2 border-t border-[#171717]/30 pt-3"><button onClick={() => adminAction(answer.pinned ? 'unpin_answer' : 'pin_answer',answer.id)} className={button}>{answer.pinned ? 'Unpin answer' : 'Pin answer'}</button><button onClick={() => adminAction('hide_answer',answer.id)} className={button}>Hide misleading answer</button></div>}{answer.replies?.length > 0 && <div className="mt-4 grid gap-2 border-t border-[#171717]/30 pt-4">{answer.replies.map((item) => <div key={item.id} className="rounded-xl bg-white/70 p-3 text-sm"><b>{item.author_name}</b> <span className="text-xs text-[#647067]">· {when(item.created_at)}</span><div className="mt-1"><RichText>{item.body}</RichText></div>{item.author_id !== user.id && <ReportButton type="reply" id={item.id} />}{profile.is_admin && <button onClick={() => adminAction('hide_reply',item.id)} className="ml-3 text-xs font-bold underline">Hide reply</button>}</div>)}</div>}{replyTo === answer.id && <form onSubmit={(event) => sendReply(event, answer.id)} className="mt-3 flex flex-wrap gap-2"><input autoFocus className={`${field} flex-1`} placeholder="A short reply…" value={reply} onChange={(event) => setReply(event.target.value)} minLength={2} maxLength={1000} required /><button className={darkButton}><Send className="h-4 w-4" /> Send</button></form>}</article>)}{!answers.isPending && !answers.data?.length && <p className={`${box} p-6 text-sm`}>No answers yet. You can help this builder.</p>}</div>}
  </section>;
}

function PrivateSupport({ ticketId, user }) {
  const client = useQueryClient(); const [subject, setSubject] = useState(''); const [body, setBody] = useState(''); const [images, setImages] = useState([]); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const tickets = useQuery({ queryKey: ['qa', 'support', user.id], queryFn: ({ signal }) => qaCall('qa_support_list', {}, signal), enabled: !ticketId, staleTime: 60_000 });
  const detail = useQuery({ queryKey: ['qa', 'ticket', ticketId], queryFn: ({ signal }) => qaCall('qa_support_detail', { p_id: ticketId }, signal), enabled: Boolean(ticketId), staleTime: 30_000 });
  const send = async (event) => { event.preventDefault(); setBusy(true); setError(''); try { const id = await qaCall('qa_support_send', { p_ticket: ticketId || null, p_subject: subject || null, p_body: body.trim(), p_images: images }); setBody(''); setImages([]); await client.invalidateQueries({ queryKey: ['qa', 'support'] }); await client.invalidateQueries({ queryKey: ['qa', 'ticket', id] }); navigateTo(`#questions/support/${id}`); } catch (failure) { setError(questionError(failure)); } finally { setBusy(false); } };
  const addImages = async (event) => { setBusy(true); setError(''); try { for (const file of [...event.target.files].slice(0, 3 - images.length)) { const path = await uploadQuestionImage(file); setImages((current) => [...current, path]); } } catch (failure) { setError(questionError(failure)); } finally { setBusy(false); event.target.value = ''; } };
  return <section className="mt-7"><button onClick={() => navigateTo('#questions')} className="inline-flex items-center gap-2 text-sm font-bold hover:underline"><ArrowLeft className="h-4 w-4" /> Questions</button><div className={`${box} mt-5 p-5 sm:p-7`}><div className="flex items-center gap-3"><LockKeyhole className="h-6 w-6" /><h2 className="font-malevice text-2xl font-black">PRIVATE SUPPORT.</h2></div><p className="mt-2 text-sm text-[#59645d]">Only you and authorized organizers can read this conversation. You can discuss account or payment issues here. Never send passwords or full card details.</p>
    {ticketId && detail.data && <div className="mt-5"><div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-xl font-black">{detail.data.subject}</h3><Status status={detail.data.status === 'closed' ? 'locked' : 'open'} /></div><div className="mt-4 grid gap-3">{detail.data.messages?.map((message) => <div key={message.id} className={`rounded-xl border border-[#171717] p-4 ${message.author_id === user.id ? 'bg-[#e5f2e0]' : 'bg-white'}`}><p className="text-xs"><b>{message.author_name}</b> · {when(message.created_at)}</p><p className="mt-2 whitespace-pre-wrap break-words text-sm">{message.body}</p></div>)}</div><Attachments paths={detail.data.attachments?.map((item) => item.path)} /></div>}
    {ticketId && detail.error && <p role="alert" className="mt-5 text-sm">Ticket unavailable.</p>}
    {(!ticketId || detail.data?.status !== 'closed') && <form onSubmit={send} className="mt-5 grid gap-3">{!ticketId && <label className="grid gap-1 text-sm font-bold">Subject<input className={field} value={subject} onChange={(event) => setSubject(event.target.value)} minLength={5} maxLength={140} required /></label>}<label className="grid gap-1 text-sm font-bold">Message<textarea className={`${field} min-h-32 resize-y`} value={body} onChange={(event) => setBody(event.target.value)} minLength={3} maxLength={4000} required /></label><div className="flex flex-wrap gap-2"><label className={`${button} w-fit cursor-pointer`}><ImagePlus className="h-4 w-4" /> Add image<input hidden type="file" accept="image/*" multiple disabled={busy || images.length >= 3} onChange={addImages} /></label>{images.map((path, index) => <button type="button" key={path} onClick={() => setImages((current) => current.filter((item) => item !== path))} className={button}>Image {index + 1} <X className="h-3 w-3" /></button>)}</div>{error && <p role="alert" className="text-sm text-red-700">{error}</p>}<button disabled={busy} className={`${darkButton} w-fit`}>{busy ? 'Sending…' : 'Send privately'} <Send className="h-4 w-4" /></button></form>}
  </div>{!ticketId && <div className="mt-7"><h3 className="font-malevice text-xl font-black">YOUR REQUESTS.</h3><div className="mt-3 grid gap-2">{tickets.data?.map((ticket) => <button key={ticket.id} onClick={() => navigateTo(`#questions/support/${ticket.id}`)} className={`${box} flex items-center justify-between gap-3 p-4 text-left font-bold transition-colors hover:bg-white`}>{ticket.subject}<span className="text-xs font-medium">{ticket.status}</span></button>)}{!tickets.isPending && !tickets.data?.length && <p className="text-sm">No private requests yet.</p>}</div></div>}</section>;
}

export default function QuestionsPage({ user, profile, route }) {
  const client = useQueryClient();
  const parts = route.split('/'); const detailId = parts[1] === 'q' ? parts[2] : null; const support = parts[1] === 'support'; const supportId = support ? parts[2] : null;
  const categories = useQuery({ queryKey: ['qa', 'categories'], queryFn: ({ signal }) => qaCall('qa_categories_list', {}, signal), staleTime: 10 * 60_000 });
  const [search, setSearch] = useState(''); const [debounced, setDebounced] = useState(''); const [category, setCategory] = useState(''); const [filter, setFilter] = useState('all'); const [sort, setSort] = useState('latest'); const [create, setCreate] = useState(false);
  useEffect(() => { const timer = setTimeout(() => setDebounced(search.trim()), 350); return () => clearTimeout(timer); }, [search]);
  const feed = useInfiniteQuery({ queryKey: ['qa', 'feed', debounced, category, filter, sort], enabled: !detailId && !support,
    initialPageParam: null, staleTime: 60_000, queryFn: ({ pageParam, signal }) => qaCall('qa_feed', {
      p_search: debounced, p_category: category || null, p_filter: filter, p_sort: sort,
      p_before: pageParam?.time || null, p_before_pinned: pageParam?.pinned ?? null,
      p_before_score: pageParam?.score ?? null, p_before_id: pageParam?.id || null, p_limit: 20,
    }, signal), getNextPageParam: (last) => last?.length === 20 ? {
      time: last[19][sort === 'active' ? 'last_activity_at' : 'created_at'], pinned: last[19].pinned,
      score: sort === 'helpful' ? last[19].helpful_count : 0, id: last[19].id,
    } : undefined });
  const rows = useMemo(() => feed.data?.pages.flat() || [], [feed.data]);
  if (support) return <PrivateSupport ticketId={supportId} user={user} />;
  if (detailId) return <Discussion id={detailId} user={user} profile={profile} categories={categories.data || []} />;
  return <section className="mt-7"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-malevice text-2xl font-black">ASK. ANSWER. BUILD.</h2><p className="mt-1 text-sm text-[#59645d]">Questions from the jam, answers from builders and organizers.</p></div><div className="flex flex-wrap gap-2"><button onClick={() => navigateTo('#questions/support')} className={button}><LockKeyhole className="h-4 w-4" /> Private support</button><button onClick={() => setCreate(!create)} className={darkButton}><Plus className="h-4 w-4" /> Ask a question</button></div></div>
    {create && <QuestionEditor categories={categories.data || []} onCancel={() => setCreate(false)} onDone={(id) => navigateTo(`#questions/q/${id}`)} />}
    <div className="mt-6 grid gap-3 sm:grid-cols-[1fr_auto_auto]"><label className="flex min-h-11 items-center gap-2 rounded-xl border-2 border-[#171717] bg-white px-4"><Search className="h-4 w-4" /><input value={search} onChange={(event) => setSearch(event.target.value)} maxLength={120} placeholder="Search questions" aria-label="Search questions" className="min-w-0 flex-1 bg-transparent text-sm outline-none" /></label><select className={field} aria-label="Filter by category" value={category} onChange={(event) => setCategory(event.target.value)}><option value="">All categories</option>{categories.data?.filter((item) => item.active).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><select className={field} aria-label="Sort questions" value={sort} onChange={(event) => setSort(event.target.value)}><option value="latest">Latest</option><option value="active">Recently active</option><option value="helpful">Most helpful</option><option value="unanswered">Unanswered</option></select></div>
    <div className="mt-4 flex gap-2 overflow-x-auto pb-2" role="group" aria-label="Question filters">{filters.map(([key, label]) => <button key={key} onClick={() => setFilter(key)} aria-pressed={filter === key} className={`shrink-0 rounded-full border-2 border-[#171717] px-4 py-2 text-xs font-bold transition-colors ${filter === key ? 'bg-[#111317] text-white' : 'bg-white hover:bg-[#eee9dc]'}`}>{label}</button>)}</div>
    <div className="mt-5 grid gap-3">{rows.map((q) => <button key={q.id} type="button" onClick={() => navigateTo(`#questions/q/${q.id}`)} className={`${box} w-full p-5 text-left transition-[transform,background-color] duration-200 hover:-translate-y-0.5 hover:bg-white sm:p-6`}><div className="flex flex-wrap items-center gap-2"><Status status={q.status} /><span className="text-xs font-semibold text-[#59645d]">{q.category_name}</span>{q.pinned && <Pin className="h-3.5 w-3.5" aria-label="Pinned" />}{q.official_count > 0 && <span className="rounded-full bg-[#d6e8c4] px-2.5 py-1 text-[11px] font-black">OFFICIAL ANSWER</span>}</div><h3 className="mt-3 break-words font-malevice text-xl font-black sm:text-2xl">{q.title}</h3><p className="mt-1 line-clamp-2 break-words text-sm leading-6 text-[#536159]">{q.excerpt}</p><div className="mt-3 flex flex-wrap items-center gap-3 text-xs font-semibold text-[#59645d]"><span>{q.author_name}</span><span>{when(q.created_at)}</span><span className="inline-flex items-center gap-1"><MessageCircle className="h-3.5 w-3.5" /> {q.answer_count} answers</span><span className="inline-flex items-center gap-1"><ThumbsUp className="h-3.5 w-3.5" /> {q.helpful_count}</span></div></button>)}
      {feed.isPending && [0, 1, 2].map((n) => <div key={n} className="h-32 animate-pulse rounded-[22px] bg-[#e6e3db]" />)}
      {feed.error && <div role="alert" className={`${box} p-5 text-sm`}>Could not load questions. <button onClick={() => feed.refetch()} className="font-bold underline">Retry</button></div>}
      {!feed.isPending && !rows.length && !feed.error && <div className={`${box} p-7 text-center`}><h3 className="font-malevice text-xl font-black">NO QUESTIONS HERE YET.</h3><p className="mt-1 text-sm text-[#59645d]">Try another filter or ask the first one.</p></div>}
      {feed.hasNextPage && <button type="button" onClick={() => feed.fetchNextPage()} disabled={feed.isFetchingNextPage} className={`${button} mx-auto mt-2`}>{feed.isFetchingNextPage ? 'Loading…' : 'Load more'} <ChevronDown className="h-4 w-4" /></button>}
    </div>
  </section>;
}
