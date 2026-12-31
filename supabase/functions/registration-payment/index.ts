import { createClient } from 'jsr:@supabase/supabase-js@2';

const origins = new Set(['https://www.axolotl.co.in', 'https://axolotl.co.in', 'http://localhost:5173']);
const amount = 79900;
const checkoutEnabled = true;
const encoder = new TextEncoder();
const url = Deno.env.get('SUPABASE_URL') || '';
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
let keyId = '';
let keySecret = '';
let webhookSecret = '';
const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

async function loadConfig() {
  const { data: config, error } = await admin.rpc('payment_server_config');
  if (error) console.error('Payment configuration error', error.code, error.message);
  if (error || !config?.key_id || !config?.key_secret) return false;
  keyId = config.key_id;
  keySecret = config.key_secret;
  webhookSecret = config.webhook_secret || '';
  return true;
}

function reply(origin: string | null, status: number, body: object) {
  return new Response(JSON.stringify(body), { status, headers: {
    'content-type': 'application/json', 'cache-control': 'no-store', 'vary': 'Origin',
    ...(origin && origins.has(origin) ? { 'access-control-allow-origin': origin } : {}),
  } });
}
async function hmac(secret: string, message: string) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(message)))].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function equal(a: string, b: string) {
  if (!/^[0-9a-f]{64}$/i.test(a) || !/^[0-9a-f]{64}$/i.test(b)) return false;
  let difference = 0;
  for (let i = 0; i < 64; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}
async function razorpay(path: string, method = 'GET', body?: object) {
  const response = await fetch(`https://api.razorpay.com/v1/${path}`, { method,
    headers: { authorization: `Basic ${btoa(`${keyId}:${keySecret}`)}`, 'content-type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) throw new Error(`Razorpay returned ${response.status}`);
  return response.json();
}
async function confirm(orderId: string, paymentId: string) {
  const { data: orderRow, error } = await admin.from('registration_payment_orders').select('user_id,amount_paise').eq('order_id', orderId).maybeSingle();
  if (error || !orderRow || orderRow.amount_paise !== amount) return false;
  const payment = await razorpay(`payments/${encodeURIComponent(paymentId)}`);
  if (payment.id !== paymentId || payment.order_id !== orderId || payment.status !== 'captured' || payment.amount !== amount || payment.currency !== 'INR') return false;
  const { data, error: finalizeError } = await admin.rpc('finalize_registration_payment', { p_order_id: orderId, p_payment_id: paymentId });
  if (finalizeError) throw finalizeError;
  return data === true;
}

Deno.serve(async (request) => {
  if (!url || !serviceKey) return reply(null, 503, { error: 'Payments are unavailable.' });
  const origin = request.headers.get('origin');
  if (origin && !origins.has(origin)) return reply(null, 403, { error: 'Origin not allowed.' });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: {
    'access-control-allow-origin': origin || '', 'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info, x-razorpay-signature',
    'access-control-allow-methods': 'POST, OPTIONS', 'vary': 'Origin',
  } });
  if (request.method !== 'POST') return reply(origin, 405, { error: 'Method not allowed.' });
  const raw = await request.text();
  if (encoder.encode(raw).length > 8192) return reply(origin, 413, { error: 'Request too large.' });
  try {
    const endpoint = new URL(request.url).searchParams.get('action');
    if (endpoint === 'webhook') {
      if (!await loadConfig()) return reply(null, 503, { error: 'Payments are unavailable.' });
      if (!webhookSecret || !equal(await hmac(webhookSecret, raw), request.headers.get('x-razorpay-signature') || '')) return reply(null, 401, { error: 'Invalid signature.' });
      const event = JSON.parse(raw);
      if (event.event === 'payment.captured' || event.event === 'order.paid') {
        const payment = event.payload?.payment?.entity;
        if (payment?.id && payment?.order_id && !(await confirm(payment.order_id, payment.id))) return reply(null, 409, { error: 'Payment not reconciled.' });
        if (event.event === 'order.paid' && !payment?.id) {
          const orderId = event.payload?.order?.entity?.id;
          if (typeof orderId === 'string') {
            const payments = await razorpay(`orders/${encodeURIComponent(orderId)}/payments`);
            for (const item of payments.items || []) if (item.status === 'captured' && await confirm(orderId, item.id)) return reply(null, 200, { ok: true });
            return reply(null, 409, { error: 'Payment not reconciled.' });
          }
        }
      }
      return reply(null, 200, { ok: true });
    }
    const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
    if (!token) return reply(origin, 401, { error: 'Sign in required.' });
    const { data: identity, error: authError } = await admin.auth.getUser(token);
    if (authError || !identity.user) return reply(origin, 401, { error: 'Sign in required.' });
    const userId = identity.user.id;
    const { data: profile } = await admin.from('member_profiles').select('id').eq('id', userId).maybeSingle();
    const { data: privateDetails } = await admin.from('member_private').select('user_id').eq('user_id', userId).maybeSingle();
    if (!profile || !privateDetails) return reply(origin, 403, { error: 'Complete your profile first.' });
    const { data: adminRole, error: adminRoleError } = await admin.from('member_admins').select('user_id').eq('user_id', userId).maybeSingle();
    if (adminRoleError) throw adminRoleError;
    if (adminRole) return reply(origin, 200, { status: 'exempt' });
    if (!await loadConfig()) return reply(origin, 503, { error: 'Payments are unavailable.' });
    const { data: current, error: currentError } = await admin.from('registration_payments').select('status').eq('user_id', userId).maybeSingle();
    if (currentError) throw currentError;
    if (current?.status === 'paid') return reply(origin, 200, { status: 'paid' });
    if (current?.status === 'comped' && (endpoint === 'create' || endpoint === 'redeem')) return reply(origin, 200, { status: 'comped' });
    if (endpoint === 'redeem') {
      const code = JSON.parse(raw)?.code;
      if (typeof code !== 'string' || code.length < 1 || code.length > 80) return reply(origin, 400, { error: 'Enter a valid code.' });
      const { data: redeemed, error: redeemError } = await admin.rpc('redeem_registration_coupon', { p_user_id: userId, p_code: code });
      if (redeemError) throw redeemError;
      return redeemed ? reply(origin, 200, { status: 'comped' }) : reply(origin, 400, { error: 'That code is not valid.' });
    }
    if (endpoint === 'status') {
      const { data: orders } = await admin.from('registration_payment_orders').select('order_id').eq('user_id', userId).is('paid_at', null).order('created_at', { ascending: false }).limit(100);
      for (const row of orders || []) {
        const payments = await razorpay(`orders/${encodeURIComponent(row.order_id)}/payments`);
        for (const payment of payments.items || []) if (payment.status === 'captured' && await confirm(row.order_id, payment.id)) return reply(origin, 200, { status: 'paid' });
      }
      return reply(origin, 200, { status: current?.status === 'comped' ? 'comped' : 'pending', checkoutEnabled });
    }
    if (endpoint === 'verify') {
      const input = JSON.parse(raw);
      const { orderId, paymentId, signature } = input;
      if (![orderId, paymentId, signature].every((value) => typeof value === 'string' && value.length < 150)) return reply(origin, 400, { error: 'Invalid payment response.' });
      const { data: owned } = await admin.from('registration_payment_orders').select('user_id').eq('order_id', orderId).maybeSingle();
      if (owned?.user_id !== userId || !equal(await hmac(keySecret, `${orderId}|${paymentId}`), signature)) return reply(origin, 403, { error: 'Payment could not be verified.' });
      return reply(origin, await confirm(orderId, paymentId) ? 200 : 202, { status: (await admin.from('registration_payments').select('status').eq('user_id', userId).single()).data?.status || 'pending' });
    }
    if (endpoint !== 'create') return reply(origin, 404, { error: 'Unknown action.' });
    if (!checkoutEnabled) return reply(origin, 503, { error: 'Payments are opening soon.' });
    const { data: recent } = await admin.from('registration_payment_orders').select('order_id,created_at').eq('user_id', userId).is('paid_at', null).order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (recent && Date.now() - new Date(recent.created_at).getTime() < 15 * 60_000) return reply(origin, 200, { keyId, orderId: recent.order_id, amount, currency: 'INR' });
    const order = await razorpay('orders', 'POST', { amount, currency: 'INR', receipt: crypto.randomUUID(), notes: { purpose: 'AXOLOTL registration' } });
    if (order.amount !== amount || order.currency !== 'INR' || !order.id) throw new Error('Invalid order response');
    const { error: insertError } = await admin.from('registration_payment_orders').insert({ order_id: order.id, user_id: userId, amount_paise: amount });
    if (insertError) throw insertError;
    return reply(origin, 200, { keyId, orderId: order.id, amount, currency: 'INR' });
  } catch (error) {
    console.error('Payment function error', error);
    return reply(origin, 503, { error: 'Payment is still pending. Please try again shortly.' });
  }
});
