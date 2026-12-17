import { supabase } from './supabase';

export const skillLevels = [
  { value: 'not_him', label: 'Bro Is NOT Him', tone: 'slate', icon: 'circle' },
  { value: 'might_be_him', label: 'Bro Might Be Him', tone: 'blue', icon: 'sparkles' },
  { value: 'knows_ball', label: 'Bro Knows Ball', tone: 'teal', icon: 'target' },
  { value: 'is_him', label: 'Bro Is Him', tone: 'orange', icon: 'flame' },
  { value: 'himothy', label: 'HIMothy', tone: 'purple', icon: 'crown' },
];

export function avatarUrl(path) {
  if (!path || !supabase) return '';
  return supabase.storage.from('member-avatars').getPublicUrl(path).data.publicUrl;
}

export async function loadMyProfile(userId) {
  const [publicResult, privateResult] = await Promise.all([
    supabase.from('member_profiles').select('id,full_name,bio,skill_level,avatar_path,created_at').eq('id', userId).maybeSingle(),
    supabase.from('member_private').select('age,phone').eq('user_id', userId).maybeSingle(),
  ]);
  if (publicResult.error || privateResult.error) throw new Error('Could not load your profile. Please retry.');
  return { profile: publicResult.data, privateDetails: privateResult.data };
}

export async function loadAssembly() {
  const members = [];
  const pageSize = 200;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase.from('member_profiles')
      .select('id,full_name,bio,skill_level,avatar_path,created_at')
      .order('created_at', { ascending: false }).order('id', { ascending: false })
      .range(offset, offset + pageSize - 1);
    if (error) throw new Error('Could not load the Assembly. Please retry.');
    members.push(...data);
    if (data.length < pageSize) return members;
  }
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

  let avatarPath = previousAvatarPath || null;
  let uploadedPath = null;
  if (values.avatarBlob) {
    uploadedPath = `${userId}/${crypto.randomUUID()}.webp`;
    const { error } = await supabase.storage.from('member-avatars').upload(uploadedPath, values.avatarBlob, {
      contentType: 'image/webp', cacheControl: '3600', upsert: false,
    });
    if (error) throw new Error('Could not upload your photo. Please try again.');
    avatarPath = uploadedPath;
  }

  const { error: privateError } = await supabase.from('member_private').upsert({ user_id: userId, age, phone, updated_at: new Date().toISOString() });
  const { error: profileError } = privateError ? { error: privateError } : await supabase.from('member_profiles').upsert({
    id: userId, full_name: fullName, bio, skill_level: values.skillLevel,
    avatar_path: avatarPath, updated_at: new Date().toISOString(),
  });
  if (profileError) {
    if (uploadedPath) await supabase.storage.from('member-avatars').remove([uploadedPath]);
    throw new Error('Could not save your profile. Please try again.');
  }
  if (uploadedPath && previousAvatarPath && previousAvatarPath.startsWith(`${userId}/`)) {
    await supabase.storage.from('member-avatars').remove([previousAvatarPath]);
  }
  return loadMyProfile(userId);
}
