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
  const isReferralCode = /^[a-f0-9]{16}$/i.test(code);
  const referral = locked || (isReferralCode ? code.toLowerCase() : '');
  const { data, error } = await supabase.rpc('claim_registration_invite', {
    admin_code: code && !isReferralCode ? code : null,
    referral_code: referral || null,
  });
  if (error) throw new Error('Could not check the invite code. Please retry.');
  if (data === 'referral' && referral && !locked) localStorage.setItem(refKey, referral);
  localStorage.removeItem(pendingKey);
  return data;
}

export function referralUrl(code) {
  return `${window.location.origin}/?ref=${encodeURIComponent(code)}#register`;
}
