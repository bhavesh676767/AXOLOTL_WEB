import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Crown, Pencil, UserPlus } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { loadMyTeam, teamActionError } from '../lib/teams';
import { navigateTo } from '../utils/navigation';

export default function TeamRoster({ userId, editors = [] }) {
  const queryClient = useQueryClient();
  const teamQuery = useQuery({ queryKey: ['myTeam', userId], queryFn: loadMyTeam, staleTime: 30_000, refetchInterval: 60_000, refetchOnWindowFocus: true });
  const team = teamQuery.data;
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['myTeam', userId] });
    queryClient.invalidateQueries({ queryKey: ['assembly', userId] });
    queryClient.invalidateQueries({ queryKey: ['showdown', userId] });
    queryClient.invalidateQueries({ queryKey: ['teamRequests', userId] });
  };
  const rename = async (event) => {
    event.preventDefault();
    setBusy(true); setMessage('');
    const { error } = await supabase.rpc('rename_jam_team', { p_team_id: team.id, p_name: name.trim() });
    if (error) setMessage(teamActionError(error));
    else { setRenaming(false); refresh(); }
    setBusy(false);
  };
  const changeMember = async (member) => {
    const action = member.id === userId ? 'leave' : 'remove';
    if (!window.confirm(`${action === 'leave' ? 'Leave' : 'Remove ' + member.name + ' from'} this team?`)) return;
    setBusy(true); setMessage('');
    const { error } = await supabase.rpc('manage_jam_team_member', { p_team_id: team.id, p_member_id: member.id, p_action: action });
    if (error) setMessage(teamActionError(error));
    else refresh();
    setBusy(false);
  };
  if (teamQuery.isPending) return null;
  if (teamQuery.isError) return <p role="alert" className="mt-4 text-sm text-[#a33e3e]">Could not load your team. <button onClick={() => teamQuery.refetch()} className="underline">Retry</button></p>;
  if (!team) return null;
  const isLeader = team.leader_id === userId;
  return <section aria-label="Your team" className="mt-5 rounded-[20px] border-2 border-[#171717] bg-[#d6e8c4] p-5 sm:p-6">
    <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><p className="text-sm font-bold">Your team · {team.members.length}/3</p>{renaming ? <form onSubmit={rename} className="mt-2 flex flex-wrap gap-2"><input autoFocus required minLength={2} maxLength={60} value={name} onChange={(event) => setName(event.target.value)} className="min-w-0 rounded-xl border-2 border-[#171717] bg-white px-3 py-2 text-sm" /><button disabled={busy} className="rounded-xl border-2 border-[#171717] bg-white px-3 py-2 text-sm font-bold">Save</button><button type="button" onClick={() => setRenaming(false)} className="px-2 text-sm font-bold">Cancel</button></form> : <h3 className="mt-1 break-words font-malevice text-2xl font-black">{team.name}</h3>}</div>{!renaming && <button type="button" disabled={busy} onClick={() => { setName(team.name); setRenaming(true); }} className="inline-flex items-center gap-1 rounded-xl border-2 border-[#171717] bg-white px-3 py-2 text-xs font-bold transition hover:translate-y-[-1px]"><Pencil className="h-3.5 w-3.5" /> Edit name</button>}</div>
    <div className="mt-4 flex flex-wrap gap-2">{team.members.map((member) => <div key={member.id} className="inline-flex max-w-full items-center gap-2 rounded-full border-2 border-[#171717] bg-[#f8f4eb] px-3 py-2 text-sm"><span className="truncate font-semibold">{member.name}{member.id === userId ? ' (you)' : ''}</span>{member.id === team.leader_id && <Crown className="h-4 w-4 shrink-0 text-[#9d6a00]" aria-label="Team leader" />}{!team.roster_locked && (isLeader ? member.id !== userId : member.id === userId) && <button type="button" disabled={busy} onClick={() => changeMember(member)} className="shrink-0 border-l border-[#999] pl-2 text-xs font-bold text-[#833] hover:underline disabled:opacity-50">{isLeader ? 'Remove' : 'Leave'}</button>}</div>)}</div>
    {isLeader && !team.roster_locked && team.members.length < 3 && <button type="button" onClick={() => navigateTo('#assembly')} className="mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-[#075d5b] hover:underline"><UserPlus className="h-4 w-4" /> Invite a builder</button>}
    {team.roster_locked && <p className="mt-3 text-xs text-[#586459]">The roster is locked after submission or when voting begins.</p>}
    {editors.length > 0 && <p className="mt-2 text-xs font-bold text-[#116d55]">{editors.join(', ')} {editors.length === 1 ? 'is' : 'are'} preparing the entry</p>}
    {message && <p role="alert" className="mt-3 text-sm font-semibold text-[#a33e3e]">{message}</p>}
  </section>;
}
