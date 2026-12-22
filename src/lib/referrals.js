import { supabase } from './supabase';

const refKey = 'axolotl.referral.locked';
const pendingKey = 'axolotl.invite.pending';

export function captureReferralLink() {
  const code = new URLSearchParams(window.location.search).get('ref')?.toLowerCase();
  if (/^[a-f0-9]{16}$/.test(code || '') && !localStorage.getItem(refKey)) localStorage.setItem(refKey, code);
}

export function savePendingInvite(code) {
  const trimmed = code.trim();
  if (!trimmed) { localStorage.removeItem(pendingKey); return; }
  localStorage.setItem(pendingKey, JSON.stringify({ code: trimmed, until: Date.now() + 24 * 60 * 60 * 1000 }));
}

export async function claimPendingInvite() {
  const locked = localStorage.getItem(refKey);
  let pending = null;
  try { pending = JSON.parse(localStorage.getItem(pendingKey) || 'null'); } catch { /* ignore invalid device state */ }
  const code = pending?.until > Date.now() ? pending.code : '';
  let isAdmin = false;
  if (code && !/^[a-f0-9]{16}$/i.test(code)) {
    const { data, error } = await supabase.rpc('claim_admin_invite', { invite_code: code });
    if (error) throw new Error('Could not check the invite code.');
    isAdmin = Boolean(data);
  }
  const referral = locked || (/^[a-f0-9]{16}$/i.test(code) ? code.toLowerCase() : '');
  if (!referral) { localStorage.removeItem(pendingKey); return isAdmin ? 'admin' : code ? 'invalid' : 'none'; }
  const { data, error } = await supabase.rpc('claim_member_referral', { invite_code: referral });
  if (error) throw new Error('Could not record the referral.');
  if (data && !locked) localStorage.setItem(refKey, referral);
  localStorage.removeItem(pendingKey);
  return isAdmin ? 'admin' : data ? 'referral' : code && !locked ? 'invalid' : 'none';
}

export function referralUrl(code) {
  return `${window.location.origin}/?ref=${encodeURIComponent(code)}#register`;
}
