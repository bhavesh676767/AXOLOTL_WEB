import { createClient } from 'jsr:@supabase/supabase-js@2';
import { webpDimensions } from './webp.js';

const origins = new Set([
  'https://www.axolotl.co.in', 'https://axolotl.co.in', 'http://localhost:5173',
  ...(Deno.env.get('AXOLOTL_ALLOWED_ORIGINS') || '').split(',').map((value) => value.trim()).filter(Boolean),
]);
const maximum = 2 * 1024 * 1024;
const url = Deno.env.get('SUPABASE_URL') || '';
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || '';

function reply(origin: string | null, status: number, data: object) {
  return new Response(JSON.stringify(data), { status, headers: {
    'Content-Type': 'application/json', 'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff', 'Vary': 'Origin',
    ...(origin ? { 'Access-Control-Allow-Origin': origin } : {}),
  } });
}

async function readLimited(request: Request) {
  if (!request.body) return null;
  const reader = request.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maximum) { await reader.cancel(); return null; }
      parts.push(value);
    }
  } finally { reader.releaseLock(); }
  const result = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) { result.set(part, offset); offset += part.length; }
  return result;
}

Deno.serve(async (request) => {
  const requestOrigin = request.headers.get('origin');
  const origin = requestOrigin && origins.has(requestOrigin) ? requestOrigin : null;
  if (requestOrigin && !origin) return reply(null, 403, { error: 'Origin not allowed.' });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: {
    ...(origin ? { 'Access-Control-Allow-Origin': origin } : {}),
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Vary': 'Origin',
  } });
  if (request.method !== 'POST') return reply(origin, 405, { error: 'Method not allowed.' });
  if (!url || !serviceKey || !anonKey) return reply(origin, 503, { error: 'Upload unavailable.' });
  const kind = new URL(request.url).searchParams.get('kind');
  if (kind !== 'cover' && kind !== 'screenshot') return reply(origin, 400, { error: 'Choose a valid image type.' });
  if (Number(request.headers.get('content-length') || 0) > maximum) return reply(origin, 413, { error: 'Image is over 2 MB.' });
  const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return reply(origin, 401, { error: 'Sign in required.' });
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: identity, error: identityError } = await admin.auth.getUser(token);
  if (identityError || !identity.user) return reply(origin, 401, { error: 'Sign in required.' });
  const member = createClient(url, anonKey, { global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false } });
  const { data: allowed, error: accessError } = await member.rpc('showdown_media_upload_allowed');
  if (accessError || !allowed) return reply(origin, 403, { error: 'Uploads are closed for this account.' });

  try {
    const bytes = await readLimited(request);
    if (!bytes || bytes.length < 30) return reply(origin, 413, { error: 'Choose a WebP image under 2 MB.' });
    const dimensions = webpDimensions(bytes);
    if (!dimensions) return reply(origin, 400, { error: 'This is not a valid WebP image.' });
    if (kind === 'cover' && (dimensions.width !== 1200 || dimensions.height !== 675))
      return reply(origin, 400, { error: 'Cover must be 1200 × 675 pixels.' });
    if (kind === 'screenshot' && (dimensions.width < 320 || dimensions.height < 180
      || dimensions.width > 1920 || dimensions.height > 1080))
      return reply(origin, 400, { error: 'Screenshot dimensions must be between 320 × 180 and 1920 × 1080.' });
    const path = `${identity.user.id}/${crypto.randomUUID()}.webp`;
    const upload = await admin.storage.from('showdown-media').upload(path, bytes, {
      contentType: 'image/webp', upsert: false, cacheControl: '3600',
    });
    if (upload.error) return reply(origin, 503, { error: 'Upload failed. Please retry.' });
    const record = await admin.from('showdown_media').insert({ path, owner_id: identity.user.id,
      kind, byte_size: bytes.length, width: dimensions.width, height: dimensions.height });
    if (record.error) {
      await admin.storage.from('showdown-media').remove([path]);
      return reply(origin, 503, { error: 'Upload failed. Please retry.' });
    }
    return reply(origin, 200, { path, width: dimensions.width, height: dimensions.height });
  } catch {
    return reply(origin, 503, { error: 'Upload failed. Please retry.' });
  }
});
