import { supabase } from './supabase';

export async function loadTeamRequests(userId) {
  const { data, error } = await supabase.from('team_requests')
    .select('id,sender_id,recipient_id,note,status,created_at,responded_at')
    .or(`sender_id.eq.${userId},recipient_id.eq.${userId}`)
    .order('created_at', { ascending: false }).limit(100);
  if (error) throw new Error('Team requests could not load.');
  const ids = [...new Set(data.flatMap((request) => [request.sender_id, request.recipient_id]))];
  if (!ids.length) return { requests: [], people: {} };
  const { data: profiles, error: profilesError } = await supabase.from('member_profiles')
    .select('id,full_name,avatar_path,profile_color').in('id', ids);
  if (profilesError) throw new Error('Team requests could not load.');
  return { requests: data, people: Object.fromEntries(profiles.map((profile) => [profile.id, profile])) };
}

export async function sendTeamRequest(senderId, recipientId, note) {
  const cleanNote = note.trim();
  if (senderId === recipientId) throw new Error('Choose another builder.');
  if (!cleanNote || cleanNote.length > 300) throw new Error('Write a note under 300 characters.');
  const { data, error } = await supabase.from('team_requests')
    .insert({ sender_id: senderId, recipient_id: recipientId, note: cleanNote })
    .select('id,sender_id,recipient_id,note,status,created_at,responded_at').single();
  if (error) throw new Error(error.code === '23505' ? 'A team request is already pending between you.' : 'Could not send your request. Please try again.');
  return data;
}

export async function respondToTeamRequest(id, status) {
  if (!['accepted', 'declined', 'cancelled'].includes(status)) throw new Error('Invalid response.');
  const { data, error } = await supabase.from('team_requests')
    .update({ status }).eq('id', id)
    .select('id,sender_id,recipient_id,note,status,created_at,responded_at').single();
  if (error) throw new Error('Could not update the request. Please refresh and try again.');
  return data;
}
