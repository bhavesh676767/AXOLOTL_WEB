import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createPortal } from 'react-dom';
import { Maximize2, Minimize2, Send, UsersRound } from 'lucide-react';
import { supabase } from '../lib/supabase';

const COOLDOWN_MS = 4000;

async function loadRecentMessages() {
  const { data, error } = await supabase.from('assembly_messages')
    .select('id,author_id,body,created_at').order('id', { ascending: false }).limit(60);
  if (error) throw new Error('Chat could not load. Please retry.');
  return data.reverse();
}

function mergeMessages(current, incoming) {
  const byId = new Map(current.map((message) => [message.id, message]));
  incoming.forEach((message) => byId.set(message.id, message));
  return [...byId.values()].sort((a, b) => a.id - b.id).slice(-60);
}

export default function AssemblyChat({ user, members, activeBuilders = 1 }) {
  const queryClient = useQueryClient();
  const chatKey = ['assemblyChat', user.id];
  const chatQuery = useQuery({ queryKey: chatKey, queryFn: loadRecentMessages, staleTime: 15_000, refetchOnWindowFocus: true });
  const messages = chatQuery.data || [];
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const loading = chatQuery.isPending;
  const [sending, setSending] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [expanded, setExpanded] = useState(false);
  const [closing, setClosing] = useState(false);
  const scrollRef = useRef(null);
  const panelRef = useRef(null);
  const expandButtonRef = useRef(null);
  const closeTimerRef = useRef(null);
  const keepBottomRef = useRef(true);
  const lastOwnMessage = [...messages].reverse().find((message) => message.author_id === user.id);
  const remaining = lastOwnMessage ? Math.max(0, COOLDOWN_MS - (now - new Date(lastOwnMessage.created_at).getTime())) : 0;
  const knownIds = new Set(members.map((member) => member.id));
  const missingAuthorIds = [...new Set(messages.map((message) => message.author_id))].filter((id) => !knownIds.has(id)).sort();
  const authorQuery = useQuery({ queryKey: ['chatAuthors', user.id, missingAuthorIds], enabled: missingAuthorIds.length > 0, staleTime: 5 * 60_000,
    queryFn: async () => { const { data, error } = await supabase.from('member_profiles').select('id,full_name').in('id', missingAuthorIds); if (error) throw error; return data || []; } });
  const memberById = new Map([...members, ...(authorQuery.data || [])].map((member) => [member.id, member]));
  const closeChat = () => {
    if (!expanded || closing) return;
    setClosing(true);
    closeTimerRef.current = window.setTimeout(() => { setExpanded(false); setClosing(false); }, 260);
  };

  useEffect(() => {
    if (!expanded) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event) => {
      if (event.key === 'Escape') closeChat();
      if (event.key !== 'Tab') return;
      const controls = [...(panelRef.current?.querySelectorAll('button:not([disabled]), textarea:not([disabled]), input:not([disabled]), a[href]') ?? [])];
      if (!controls.length) return;
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = previousOverflow; window.removeEventListener('keydown', onKey); };
  }, [expanded, closing]);
  useEffect(() => () => window.clearTimeout(closeTimerRef.current), []);
  useEffect(() => {
    if (!expanded) return undefined;
    const previouslyFocused = document.activeElement;
    const frame = window.requestAnimationFrame(() => panelRef.current?.querySelector('[aria-label="Collapse chat"]')?.focus());
    return () => {
      window.cancelAnimationFrame(frame);
      window.requestAnimationFrame(() => {
        if (previouslyFocused?.isConnected) previouslyFocused.focus();
        else expandButtonRef.current?.focus();
      });
    };
  }, [expanded]);

  useEffect(() => {
    const channel = supabase.channel('assembly-chat')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'assembly_messages' }, (payload) => {
        if (payload.new?.id) queryClient.setQueryData(chatKey, (current) => mergeMessages(current || [], [payload.new]));
      }).subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [queryClient, user.id]);

  useEffect(() => {
    if (!lastOwnMessage) return undefined;
    const left = COOLDOWN_MS - (Date.now() - new Date(lastOwnMessage.created_at).getTime());
    if (left <= 0) return undefined;
    const ticker = window.setInterval(() => setNow(Date.now()), 250);
    const stop = window.setTimeout(() => { window.clearInterval(ticker); setNow(Date.now()); }, left + 50);
    return () => { window.clearInterval(ticker); window.clearTimeout(stop); };
  }, [lastOwnMessage?.created_at]);

  useEffect(() => {
    if (keepBottomRef.current && scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages]);

  const send = async (event) => {
    event.preventDefault();
    const body = draft.trim();
    if (!body || body.length > 500 || sending || remaining > 0) return;
    setSending(true);
    setError('');
    const { data, error: sendError } = await supabase.from('assembly_messages')
      .insert({ author_id: user.id, body }).select('id,author_id,body,created_at').single();
    setSending(false);
    if (sendError) {
      setError(sendError.message?.includes('Wait 4 seconds') ? 'Give it 4 seconds between messages.' : 'Message could not be sent. Please try again.');
      queryClient.invalidateQueries({ queryKey: chatKey });
      return;
    }
    queryClient.setQueryData(chatKey, (current) => mergeMessages(current || [], [data]));
    setDraft('');
    setNow(Date.now());
    keepBottomRef.current = true;
  };

  const chatPanel = <section ref={panelRef} role={expanded ? 'dialog' : undefined} aria-modal={expanded ? 'true' : undefined} className={`flex ${expanded ? 'min-h-0' : 'min-h-[400px]'} flex-col overflow-hidden border-[2px] border-[#171717] bg-[#fffdf8] ${expanded ? `fixed inset-0 z-[71] rounded-none sm:inset-5 sm:rounded-[1.5rem] xl:inset-x-[12vw] xl:inset-y-[6vh] ${closing ? 'chat-panel-out' : 'chat-panel-in'}` : 'rounded-[1.5rem]'}`} aria-label="Assembly public chat">
    <div className="flex shrink-0 items-center justify-between border-b-[2px] border-[#171717] px-5 py-4"><h2 className="text-lg font-black tracking-tight">Assembly chat</h2><div className="flex items-center gap-2"><span title={`${activeBuilders} active on the dashboard`} aria-label={`${activeBuilders} active on the dashboard`} className="inline-flex items-center gap-1.5 rounded-full border border-[#171717] px-2.5 py-1 text-[11px] font-extrabold text-[#171717]"><UsersRound className="h-3.5 w-3.5" />{activeBuilders}</span><button ref={expandButtonRef} type="button" onClick={() => expanded ? closeChat() : setExpanded(true)} aria-label={expanded ? 'Collapse chat' : 'Expand chat'} aria-expanded={expanded} className="flex h-9 w-9 items-center justify-center rounded-full text-[#171717] transition hover:bg-[#f0eee7]">{expanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}</button></div></div>
    <div ref={scrollRef} onScroll={(event) => { const target = event.currentTarget; keepBottomRef.current = target.scrollHeight - target.scrollTop - target.clientHeight < 60; }} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-5" style={{ maxHeight: expanded ? 'none' : 'min(55vh, 560px)' }}>
      {loading && <p className="text-center text-xs text-[#77847e]">Loading chat…</p>}
      {!loading && !messages.length && <p className="pt-14 text-center text-sm text-[#77847e]">Say hello to the Assembly.</p>}
      {messages.map((message) => {
        const own = message.author_id === user.id;
        const name = memberById.get(message.author_id)?.full_name || (own ? 'You' : 'Builder');
        return <div key={message.id} className={`flex ${own ? 'justify-end' : 'justify-start'}`}><div className={`max-w-[88%] rounded-[16px] border border-[#171717] px-3.5 py-2.5 ${own ? 'rounded-br-[4px] bg-[#d8f0e1]' : 'rounded-bl-[4px] bg-white'}`}><div className="mb-1 flex items-baseline gap-2"><span className="max-w-40 truncate text-[11px] font-extrabold text-[#171717]">{own ? 'You' : name}</span><time className="text-[10px] text-[#65716a]" dateTime={message.created_at}>{new Date(message.created_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</time></div><p className="whitespace-pre-wrap break-words text-sm leading-5 text-[#171717]">{message.body}</p></div></div>;
      })}
    </div>
    <form onSubmit={send} className="shrink-0 border-t-[2px] border-[#171717] p-3 sm:p-4"><div className="flex items-end gap-2"><textarea rows="1" maxLength="500" value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} placeholder="Message the Assembly…" aria-label="Message the Assembly" className="max-h-28 min-h-11 min-w-0 flex-1 resize-none rounded-xl border border-[#171717] bg-white px-3.5 py-3 text-sm outline-none focus:border-[#0b807b]" /><button type="submit" disabled={!draft.trim() || sending || remaining > 0} aria-label="Send message" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#171717] bg-[#0c6c68] text-white transition hover:bg-[#095450] disabled:cursor-not-allowed disabled:opacity-45"><Send className="h-4 w-4" /></button></div>{remaining > 0 && <div className="mt-1.5 text-right text-[10px] text-[#6b756e]">Next message in {(remaining / 1000).toFixed(1)}s</div>}{(error || chatQuery.error) && <p role="alert" className="mt-2 text-xs font-semibold text-[#a33e3e]">{error || chatQuery.error?.message} {chatQuery.error && <button type="button" onClick={() => chatQuery.refetch()} className="underline">Retry</button>}</p>}</form>
  </section>;

  return expanded ? createPortal(<>
    <button type="button" aria-label="Close expanded chat" onClick={closeChat} className={`fixed inset-0 z-[70] bg-[#0a1112]/65 backdrop-blur-[3px] ${closing ? 'chat-backdrop-out' : 'chat-backdrop-in'}`} />
    {chatPanel}
  </>, document.body) : chatPanel;
}
