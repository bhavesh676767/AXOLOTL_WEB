import { supabase } from './supabase';

export async function loadMyTeam() {
  const { data, error } = await supabase.rpc('my_jam_team');
  if (error) throw new Error('Could not load your team.');
  return data;
}

export function teamActionError(error) {
  const message = error?.message || '';
  if (/leader|three members|already on a team|rosters are locked|not on (this|the) team|Confirm your registration/i.test(message)) return message;
  return 'Could not update the team. Please refresh and try again.';
}
