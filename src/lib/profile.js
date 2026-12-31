import { supabase } from './supabase';
import { normalizeSocialUrl } from './socialLinks';
import { defaultProfileColor } from './profileColor';

export const skillLevels = [
  { value: 'not_him', label: 'Bro Is NOT Him', tone: 'slate', icon: 'circle' },
  { value: 'might_be_him', label: 'Bro Might Be Him', tone: 'blue', icon: 'sparkles' },
  { value: 'knows_ball', label: 'Bro Knows Ball', tone: 'teal', icon: 'target' },
  { value: 'is_him', label: 'Bro Is Him', tone: 'orange', icon: 'flame' },
  { value: 'himothy', label: 'HIMothy', tone: 'purple', icon: 'crown' },
];

export function avatarUrl(path) {
  if (/^preset:(0[1-9]|1[0-4])$/.test(path || '')) return `/assets/pfp-presets/preset-${path.slice(-2)}.png`;
  if (!path || !supabase) return '';
  return supabase.storage.from('member-avatars').getPublicUrl(path).data.publicUrl;
}

export async function loadMyProfile(userId) {
  const [publicResult, privateResult, adminResult, accessResult, paymentResult] = await Promise.all([
    supabase.from('member_profiles').select('id,full_name,bio,skill_level,avatar_path,social_links,profile_color,referral_code,created_at').eq('id', userId).maybeSingle(),
    supabase.from('member_private').select('age,phone,dashboard_intro_seen,show_contact_preview').eq('user_id', userId).maybeSingle(),
    supabase.from('member_admins').select('user_id').eq('user_id', userId).maybeSingle(),
    supabase.rpc('my_access_status'),
    supabase.from('registration_payments').select('status,paid_at').eq('user_id', userId).maybeSingle(),
  ]);
  if (accessResult.data?.[0]?.banned) throw new Error('This account is banned. Contact the AXOLOTL team if you think this is a mistake.');
  const accessUnavailable = accessResult.error?.code === 'PGRST202';
  if (publicResult.error || privateResult.error || adminResult.error || paymentResult.error || (accessResult.error && !accessUnavailable)) throw new Error('Could not load your profile. Please retry.');
  return { profile: publicResult.data ? { ...publicResult.data, is_admin: Boolean(adminResult.data) } : null, privateDetails: privateResult.data, payment: adminResult.data ? { status: 'exempt' } : paymentResult.data };
}

export async function markDashboardIntroSeen(userId) {
  const { error } = await supabase.from('member_private')
    .update({ dashboard_intro_seen: true }).eq('user_id', userId);
  if (error) throw new Error('Could not save dashboard tips.');
}

export async function loadAssembly() {
  const members = [];
  const pageSize = 200;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase.rpc('assembly_directory', { page_offset: offset, page_size: pageSize });
    if (error) throw new Error('Could not load the Assembly. Please retry.');
    members.push(...data);
    if (data.length < pageSize) {
      const { data: states, error: statesError } = await supabase.rpc('member_payment_states');
      if (statesError) throw new Error('Could not load registration status. Please retry.');
      const byId = new Map((states || []).map((row) => [row.user_id, row.status]));
      return members.map((member) => ({ ...member, registration_status: byId.get(member.id) || 'pending' }));
    }
  }
}

let assemblyCache = null;
let assemblyFetchedAt = 0;
let assemblyRequest = null;

export function loadAssemblyCached() {
  if (assemblyCache && Date.now() - assemblyFetchedAt < 60_000) return Promise.resolve(assemblyCache);
  if (assemblyRequest) return assemblyRequest;
  assemblyRequest = loadAssembly().then((members) => {
    assemblyCache = members;
    assemblyFetchedAt = Date.now();
    return members;
  }).finally(() => { assemblyRequest = null; });
  return assemblyRequest;
}

export async function saveMemberProfile(userId, values, previousAvatarPath) {
  const fullName = values.fullName.trim();
  const bio = values.bio.trim();
  const age = Number(values.age);
  const phone = values.phone.replace(/[\s()\-]/g, '');
  if (fullName.length < 2 || fullName.length > 80) throw new Error('Use a name between 2 and 80 characters.');
  if (!Number.isInteger(age) || age < 1 || age > 120) throw new Error('Enter a valid age.');
  if (!/^\+?[0-9]{7,15}$/.test(phone)) throw new Error('Enter a valid phone number with country code.');
  if (bio.length > 240) throw new Error('Keep your bio under 240 characters.');
  if (!skillLevels.some((option) => option.value === values.skillLevel)) throw new Error('Choose a skill level.');
  const socialLinks = (values.socialLinks || []).map(normalizeSocialUrl);
  if (socialLinks.length > 12 || new Set(socialLinks).size !== socialLinks.length) throw new Error('Add up to 12 different links.');
  const profileColor = values.profileColor || defaultProfileColor(userId);
  if (!/^#[0-9a-f]{6}$/i.test(profileColor)) throw new Error('Choose a valid profile color.');

  let avatarPath = values.avatarRemove ? null : values.avatarPreset || previousAvatarPath || null;
  let uploadedPath = null;
  if (values.avatarBlob) {
    uploadedPath = `${userId}/${crypto.randomUUID()}.webp`;
    const { error } = await supabase.storage.from('member-avatars').upload(uploadedPath, values.avatarBlob, {
      contentType: 'image/webp', cacheControl: '3600', upsert: false,
    });
    if (error) throw new Error('Could not upload your photo. Please try again.');
    avatarPath = uploadedPath;
  }

  const { error: privateError } = await supabase.from('member_private').upsert({ user_id: userId, age, phone, dashboard_intro_seen: Boolean(values.dashboardIntroSeen), show_contact_preview: Boolean(values.showContactPreview), updated_at: new Date().toISOString() });
  const { error: profileError } = privateError ? { error: privateError } : await supabase.from('member_profiles').upsert({
    id: userId, full_name: fullName, bio, skill_level: values.skillLevel,
    avatar_path: avatarPath, social_links: socialLinks, profile_color: profileColor.toLowerCase(), updated_at: new Date().toISOString(),
  });
  if (profileError) {
    if (uploadedPath) await supabase.storage.from('member-avatars').remove([uploadedPath]);
    throw new Error('Could not save your profile. Please try again.');
  }
  if (avatarPath !== previousAvatarPath && previousAvatarPath?.startsWith(`${userId}/`)) {
    await supabase.storage.from('member-avatars').remove([previousAvatarPath]);
  }
  return loadMyProfile(userId);
}
