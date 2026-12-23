import { createClient } from 'jsr:@supabase/supabase-js@2';

const allowedOrigins = new Set([
  'https://www.axolotl.co.in',
  'https://axolotl.co.in',
  'http://localhost:5173',
  'http://localhost:6000',
  ...(Deno.env.get('AXOLOTL_ALLOWED_ORIGINS') || '').split(',').map((value) => value.trim()).filter(Boolean),
]);

function response(origin: string | null, status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'Vary': 'Origin',
      ...(origin ? { 'Access-Control-Allow-Origin': origin } : {}),
    },
  });
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const phone = /^\+?[0-9]{7,15}$/;
const color = /^#[0-9a-f]{6}$/i;
const skills = new Set(['not_him', 'might_be_him', 'knows_ball', 'is_him', 'himothy']);
const actions = new Set(['ban', 'unban', 'mute', 'unmute', 'edit']);

Deno.serve(async (request) => {
  const origin = request.headers.get('origin');
  if (origin && !allowedOrigins.has(origin)) return response(null, 403, { error: 'Origin not allowed.' });
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        ...(origin ? { 'Access-Control-Allow-Origin': origin } : {}),
        'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Max-Age': '600',
        'Vary': 'Origin',
      },
    });
  }
  if (request.method !== 'POST') return response(origin, 405, { error: 'Method not allowed.' });
  if (Number(request.headers.get('content-length') || 0) > 4096) return response(origin, 413, { error: 'Request too large.' });

  const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return response(origin, 401, { error: 'Sign in required.' });
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return response(origin, 503, { error: 'Service unavailable.' });
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  try {
    const { data: identity, error: identityError } = await admin.auth.getUser(token);
    if (identityError || !identity.user) return response(origin, 401, { error: 'Sign in required.' });
    const actorId = identity.user.id;
    const { data: adminRole, error: roleError } = await admin.from('member_admins')
      .select('user_id').eq('user_id', actorId).maybeSingle();
    const { data: access, error: accessError } = await admin.from('member_moderation')
      .select('banned_at').eq('user_id', actorId).maybeSingle();
    if (roleError || accessError || !adminRole || access?.banned_at) {
      return response(origin, 403, { error: 'Admin access required.' });
    }

    let input: Record<string, unknown>;
    try {
      const body = await request.text();
      if (new TextEncoder().encode(body).length > 4096) return response(origin, 413, { error: 'Request too large.' });
      const parsed: unknown = JSON.parse(body);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Invalid body');
      input = parsed as Record<string, unknown>;
    }
    catch { return response(origin, 400, { error: 'Invalid request.' }); }
    const action = input.action;
    const targetId = input.targetId;
    const reason = typeof input.reason === 'string' ? input.reason.trim() : '';
    if (typeof action !== 'string' || !actions.has(action)
      || typeof targetId !== 'string' || !uuid.test(targetId)
      || targetId === actorId || reason.length < 3 || reason.length > 240) {
      return response(origin, 400, { error: 'Check the action and reason.' });
    }
    const [{ data: targetAdmin, error: targetAdminError }, { data: targetProfile, error: targetProfileError }, { data: targetPrivate, error: targetPrivateError }, { data: targetModeration, error: targetModerationError }] = await Promise.all([
      admin.from('member_admins').select('user_id').eq('user_id', targetId).maybeSingle(),
      admin.from('member_profiles').select('id').eq('id', targetId).maybeSingle(),
      admin.from('member_private').select('user_id').eq('user_id', targetId).maybeSingle(),
      admin.from('member_moderation').select('banned_at').eq('user_id', targetId).maybeSingle(),
    ]);
    if (targetAdminError || targetProfileError || targetPrivateError || targetModerationError) {
      return response(origin, 503, { error: 'Could not check this account.' });
    }
    if (targetAdmin || !targetProfile || !targetPrivate) {
      return response(origin, 403, { error: 'This account cannot be moderated.' });
    }

    if (action === 'edit') {
      const fields = input.fields;
      if (!fields || typeof fields !== 'object' || Array.isArray(fields)) return response(origin, 400, { error: 'Invalid profile details.' });
      const values = fields as Record<string, unknown>;
      const fullName = typeof values.fullName === 'string' ? values.fullName.trim() : '';
      const bio = typeof values.bio === 'string' ? values.bio.trim() : '';
      const age = values.age;
      const phoneValue = values.phone;
      const skillLevel = values.skillLevel;
      const profileColor = values.profileColor;
      if (fullName.length < 2 || fullName.length > 80 || bio.length > 240
        || !Number.isInteger(age) || (age as number) < 1 || (age as number) > 120
        || typeof phoneValue !== 'string' || !phone.test(phoneValue)
        || typeof skillLevel !== 'string' || !skills.has(skillLevel)
        || typeof profileColor !== 'string' || !color.test(profileColor)) {
        return response(origin, 400, { error: 'Check the profile details.' });
      }
      const { error } = await admin.rpc('admin_edit_member', {
        actor_id: actorId, target_id: targetId, action_reason: reason,
        new_full_name: fullName, new_age: age, new_phone: phoneValue,
        new_bio: bio, new_skill_level: skillLevel, new_profile_color: profileColor.toLowerCase(),
      });
      return error ? response(origin, 400, { error: 'Could not save profile changes.' })
        : response(origin, 200, { ok: true });
    }

    let muteUntil: string | null = null;
    if (action === 'mute') {
      const hours = Number(input.hours);
      if (![1, 24, 168].includes(hours)) return response(origin, 400, { error: 'Choose a mute duration.' });
      muteUntil = new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
    }
    const wasBanned = Boolean(targetModeration?.banned_at);
    if (action === 'ban' && !wasBanned) {
      const { error } = await admin.auth.admin.updateUserById(targetId, { ban_duration: '876000h' });
      if (error) return response(origin, 503, { error: 'Could not ban this account.' });
    }
    const { error: changeError } = await admin.rpc('admin_apply_moderation', {
      actor_id: actorId, target_id: targetId, action_name: action,
      action_reason: reason, mute_until: muteUntil,
    });
    if (changeError) {
      if (action === 'ban' && !wasBanned) await admin.auth.admin.updateUserById(targetId, { ban_duration: 'none' });
      return response(origin, 503, { error: 'Could not apply moderation.' });
    }
    if (action === 'unban') {
      const { error } = await admin.auth.admin.updateUserById(targetId, { ban_duration: 'none' });
      if (error) {
        await admin.rpc('admin_apply_moderation', {
          actor_id: actorId, target_id: targetId, action_name: 'ban',
          action_reason: 'Rollback after Auth rejected unban', mute_until: null,
        });
        return response(origin, 503, { error: 'Could not lift the ban.' });
      }
    }
    return response(origin, 200, { ok: true });
  } catch {
    return response(origin, 503, { error: 'Service unavailable. Please retry.' });
  }
});
