import { createClient } from 'jsr:@supabase/supabase-js@2';
import { isUnattemptedOrder, paymentPriority } from './reconcile.js';

const origins = new Set(['https://www.axolotl.co.in', 'https://axolotl.co.in', 'http://localhost:5173']);
const amount = 79900;
const encoder = new TextEncoder();
const url = Deno.env.get('SUPABASE_URL') || '';
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
let keyId = '';
let keySecret = '';
let webhookSecret = '';

async function loadConfig() {
  const { data, error } = await admin.rpc('payment_server_config');
  if (error || !data?.key_id || !data?.key_secret) {
    console.error('Payment configuration unavailable', error?.code || 'missing_credentials');
    return false;
  }
  keyId = data.key_id;
  keySecret = data.key_secret;
  webhookSecret = data.webhook_secret || '';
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
  const response = await fetch(`https://api.razorpay.com/v1/${path}`, {
    method, signal: AbortSignal.timeout(8000),
    headers: { authorization: `Basic ${btoa(`${keyId}:${keySecret}`)}`, 'content-type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) throw new Error(`Gateway request failed: ${response.status}`);
  return response.json();
}
type GatewayPayment = {
  id: string; order_id: string; status: string; amount: number; currency: string;
  amount_refunded?: number; refund_status?: string | null;
};
async function recordPayment(orderId: string, paymentId: string, event?: { id: string; type: string }) {
  const payment: GatewayPayment = await razorpay(`payments/${encodeURIComponent(paymentId)}`);
  if (payment.id !== paymentId || payment.order_id !== orderId || payment.amount !== amount || payment.currency !== 'INR'
    || !['created', 'authorized', 'captured', 'failed', 'refunded'].includes(payment.status)) {
    throw new Error('Gateway payment details did not match this registration');
  }
  const args = {
    p_order_id: orderId, p_payment_id: paymentId, p_gateway_status: payment.status,
    p_amount_paise: payment.amount, p_currency: payment.currency,
    p_amount_refunded_paise: payment.amount_refunded || 0,
    p_refund_status: payment.refund_status === 'partial' || payment.refund_status === 'full'
      ? payment.refund_status : null,
  };
  const { data, error } = event
    ? await admin.rpc('record_gateway_webhook', { ...args, p_event_id: event.id, p_event_type: event.type })
    : await admin.rpc('record_gateway_payment', args);
  if (error) throw error;
  if (data === 'unknown_order') throw new Error('Unknown registration order');
  return data as string;
}
async function reconcileOrder(order: { order_id: string; check_attempts?: number }) {
  const response = await razorpay(`orders/${encodeURIComponent(order.order_id)}/payments`);
  if (!Array.isArray(response.items)) throw new Error('Invalid gateway payments response');
  const items: GatewayPayment[] = response.items;
  if (items.length > 20) throw new Error('Order has too many payment attempts; manual review required');
  let result = 'initiated';
  if (items.length === 0) {
    const gatewayOrder = await razorpay(`orders/${encodeURIComponent(order.order_id)}`);
    if (isUnattemptedOrder(gatewayOrder, order.order_id, amount)) {
      const { data, error } = await admin.rpc('confirm_unattempted_payment_order', { p_order_id: order.order_id });
      if (error) throw error;
      result = data === 'cancelled' ? 'cancelled' : data === 'complete' ? 'paid' : 'unknown';
    } else result = 'unknown';
  }
  for (const item of [...items].sort((a, b) => paymentPriority(a.status) - paymentPriority(b.status))) {
    if (typeof item.id !== 'string') continue;
    const observed = await recordPayment(order.order_id, item.id);
    if (observed === 'paid' || observed === 'duplicate') result = observed;
    else if (result !== 'paid' && result !== 'duplicate') result = observed;
  }
  const attempts = Math.min((order.check_attempts || 0) + 1, 8);
  const nextMinutes = result === 'paid' ? 60 : Math.min(15, 2 ** Math.max(0, attempts - 1));
  const { error } = await admin.from('registration_payment_orders').update({
    last_checked_at: new Date().toISOString(), check_attempts: attempts,
    next_check_at: new Date(Date.now() + nextMinutes * 60_000).toISOString(),
    updated_at: new Date().toISOString(),
    ...(result === 'unknown' ? { gateway_status: 'unknown' } : {}),
  }).eq('order_id', order.order_id).is('paid_at', null);
  if (error) throw error;
  if (attempts >= 8 && ['processing', 'verification_pending', 'unknown'].includes(result)) {
    const { error: reviewError } = await admin.rpc('flag_payment_reconcile_exhausted', { p_order_id: order.order_id });
    if (reviewError) throw reviewError;
  }
  return result;
}
async function paymentState(userId: string, refresh: boolean) {
  const { data: registration, error: paymentError } = await admin.from('registration_payments')
    .select('status,razorpay_order_id,razorpay_payment_id,paid_at').eq('user_id', userId).maybeSingle();
  if (paymentError) throw paymentError;
  if (registration?.status === 'paid') return {
    status: 'paid', state: 'successful', canPay: false,
    orderId: registration.razorpay_order_id, paymentId: registration.razorpay_payment_id,
    paidAt: registration.paid_at, amount, currency: 'INR',
  };
  if (registration?.status === 'comped') return { status: 'comped', state: 'successful', canPay: false };
  const { data: orders, error: ordersError } = await admin.from('registration_payment_orders')
    .select('order_id,gateway_status,last_checked_at,next_check_at,check_attempts,created_at')
    .eq('user_id', userId).is('paid_at', null).order('created_at', { ascending: false }).limit(3);
  if (ordersError) throw ordersError;
  let checkingError = false;
  for (const order of orders || []) {
    const due = !order.last_checked_at || Date.parse(order.next_check_at) <= Date.now();
    const manualAllowed = !order.last_checked_at || Date.now() - Date.parse(order.last_checked_at) >= 20_000;
    if (!due && (!refresh || !manualAllowed)) continue;
    try {
      const observed = await reconcileOrder(order);
      if (observed === 'paid') return paymentState(userId, false);
    } catch (error) {
      console.error('Payment reconciliation delayed', order.order_id, error);
      const { error: recordError } = await admin.rpc('record_payment_reconcile_failure', { p_order_id: order.order_id });
      if (recordError) throw recordError;
      checkingError = true;
    }
  }
  const latest = orders?.find((order) => ['processing', 'verification_pending', 'unknown'].includes(order.gateway_status)) || orders?.[0];
  const { data: updated } = latest ? await admin.from('registration_payment_orders')
    .select('gateway_status,last_checked_at').eq('order_id', latest.order_id).single() : { data: null };
  const state = checkingError ? 'verification_pending' : updated?.gateway_status || 'not_initiated';
  return {
    status: 'pending', state, checkoutEnabled: true,
    canPay: !checkingError && ['not_initiated', 'initiated', 'failed', 'cancelled', 'expired'].includes(state),
    orderId: latest?.order_id || null, amount, currency: 'INR',
    lastCheckedAt: updated?.last_checked_at || null,
  };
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
  if (encoder.encode(raw).length > 65_536) return reply(origin, 413, { error: 'Request too large.' });
  try {
    const endpoint = new URL(request.url).searchParams.get('action');
    if (endpoint === 'webhook') {
      if (!await loadConfig()) return reply(null, 503, { error: 'Payments are unavailable.' });
      if (!webhookSecret || !equal(await hmac(webhookSecret, raw), request.headers.get('x-razorpay-signature') || ''))
        return reply(null, 401, { error: 'Invalid signature.' });
      const event = JSON.parse(raw);
      const eventId = request.headers.get('x-razorpay-event-id');
      if (!eventId) return reply(null, 400, { error: 'Missing event id.' });
      const payment = event.payload?.payment?.entity;
      const refund = event.payload?.refund?.entity;
      const paymentId = payment?.id || refund?.payment_id;
      let orderId = payment?.order_id || event.payload?.order?.entity?.id;
      if (!orderId && paymentId && refund) {
        const source = await razorpay(`payments/${encodeURIComponent(paymentId)}`);
        orderId = source.order_id;
      }
      if (paymentId && orderId) {
        await recordPayment(orderId, paymentId, { id: eventId, type: event.event });
      } else if (event.event === 'order.paid' && orderId) {
        const payments = await razorpay(`orders/${encodeURIComponent(orderId)}/payments`);
        const captured = (payments.items || []).find((item: GatewayPayment) => item.status === 'captured');
        if (!captured?.id) return reply(null, 409, { error: 'Capture not available yet.' });
        await recordPayment(orderId, captured.id, { id: eventId, type: event.event });
      }
      return reply(null, 200, { ok: true });
    }
    if (endpoint === 'reconcile_batch') {
      const { data: cronSecret, error: cronError } = await admin.rpc('payment_reconcile_config');
      if (cronError) console.error('Payment reconcile configuration unavailable', cronError.code, cronError.message);
      if (cronError || !cronSecret || !equal(cronSecret, request.headers.get('x-reconcile-secret') || ''))
        return reply(null, 401, { error: 'Unauthorized.' });
      if (!await loadConfig()) return reply(null, 503, { error: 'Payments are unavailable.' });
      const { data: due, error: dueError } = await admin.from('registration_payment_orders')
        .select('order_id,check_attempts').is('paid_at', null)
        .in('gateway_status', ['initiated', 'pending', 'processing', 'verification_pending', 'unknown'])
        .lt('check_attempts', 8).lte('next_check_at', new Date().toISOString())
        .order('next_check_at', { ascending: true }).limit(10);
      if (dueError) throw dueError;
      const results = await Promise.allSettled((due || []).map(async (order) => {
        try { return await reconcileOrder(order); }
        catch (error) {
          console.error('Scheduled payment reconciliation delayed', order.order_id, error);
          const { error: recordError } = await admin.rpc('record_payment_reconcile_failure', { p_order_id: order.order_id });
          if (recordError) throw recordError;
          return 'verification_pending';
        }
      }));
      const errors = results.filter((result) => result.status === 'rejected').length;
      return reply(null, errors ? 503 : 200, { checked: results.length, errors });
    }
    const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
    if (!token) return reply(origin, 401, { error: 'Sign in required.' });
    const { data: identity, error: authError } = await admin.auth.getUser(token);
    if (authError || !identity.user) return reply(origin, 401, { error: 'Sign in required.' });
    const userId = identity.user.id;
    const { data: profile } = await admin.from('member_profiles').select('id').eq('id', userId).maybeSingle();
    const { data: privateDetails } = await admin.from('member_private').select('user_id').eq('user_id', userId).maybeSingle();
    if (!profile || !privateDetails) return reply(origin, 403, { error: 'Complete your profile first.' });
    const { data: adminRole, error: adminError } = await admin.from('member_admins').select('user_id').eq('user_id', userId).maybeSingle();
    if (adminError) throw adminError;
    if (adminRole && endpoint !== 'admin_reconcile') return reply(origin, 200, { status: 'exempt', state: 'successful', canPay: false });
    if (!await loadConfig()) return reply(origin, 503, { error: 'Payments are unavailable.' });
    if (endpoint === 'admin_reconcile') {
      if (!adminRole) return reply(origin, 403, { error: 'Admin access required.' });
      const input = JSON.parse(raw || '{}');
      if (typeof input.orderId !== 'string' || input.orderId.length > 150) return reply(origin, 400, { error: 'Invalid order.' });
      const { data: target } = await admin.from('registration_payment_orders').select('order_id,user_id,check_attempts,last_checked_at')
        .eq('order_id', input.orderId).maybeSingle();
      if (!target) return reply(origin, 404, { error: 'Order not found.' });
      if (target.last_checked_at && Date.now() - Date.parse(target.last_checked_at) < 20_000)
        return reply(origin, 429, { error: 'Checked recently. Wait a moment.' });
      const result = await reconcileOrder(target);
      await admin.from('registration_payment_audit').insert({
        actor_id: userId, user_id: target.user_id, order_id: target.order_id,
        action: 'admin_reconcile', detail: { result },
      });
      return reply(origin, 200, { result });
    }
    if (endpoint === 'status' || endpoint === 'refresh') return reply(origin, 200, await paymentState(userId, endpoint === 'refresh'));
    if (endpoint === 'verify') {
      const input = JSON.parse(raw || '{}');
      const { orderId, paymentId, signature } = input;
      if (![orderId, paymentId, signature].every((value) => typeof value === 'string' && value.length < 150))
        return reply(origin, 400, { error: 'Invalid payment response.' });
      const { data: owned } = await admin.from('registration_payment_orders').select('user_id').eq('order_id', orderId).maybeSingle();
      if (owned?.user_id !== userId || !equal(await hmac(keySecret, `${orderId}|${paymentId}`), signature))
        return reply(origin, 403, { error: 'Payment could not be verified.' });
      await recordPayment(orderId, paymentId);
      return reply(origin, 200, await paymentState(userId, false));
    }
    if (endpoint === 'redeem') {
      const code = JSON.parse(raw || '{}')?.code;
      if (typeof code !== 'string' || code.length < 1 || code.length > 80)
        return reply(origin, 400, { error: 'Enter a valid code.' });
      const before = await paymentState(userId, false);
      if (!before.canPay) return reply(origin, 409, { error: 'A payment is being checked. Please wait before applying a code.' });
      const { data, error } = await admin.rpc('redeem_registration_coupon', { p_user_id: userId, p_code: code });
      if (error) throw error;
      return data ? reply(origin, 200, { status: 'comped', state: 'successful' })
        : reply(origin, 400, { error: 'That code is not valid.' });
    }
    if (endpoint !== 'create') return reply(origin, 404, { error: 'Unknown action.' });
    const state = await paymentState(userId, false);
    if (state.status === 'paid' || state.status === 'comped') return reply(origin, 200, state);
    if (!state.canPay) return reply(origin, 409, { error: 'A transaction may still be processing. Check payment status before trying again.' });
    if (state.orderId) return reply(origin, 200, { keyId, orderId: state.orderId, amount, currency: 'INR' });
    const claimToken = crypto.randomUUID();
    const { data: acquired, error: claimError } = await admin.rpc('acquire_payment_creation', {
      p_user_id: userId, p_token: claimToken,
    });
    if (claimError) throw claimError;
    if (!acquired) return reply(origin, 409, { error: 'Checkout is being prepared on this account. Please wait a moment.' });
    try {
      const latest = await paymentState(userId, false);
      if (latest.status === 'paid' || latest.status === 'comped') return reply(origin, 200, latest);
      if (!latest.canPay) return reply(origin, 409, { error: 'A transaction may still be processing. Check payment status before trying again.' });
      if (latest.orderId) return reply(origin, 200, { keyId, orderId: latest.orderId, amount, currency: 'INR' });
      const order = await razorpay('orders', 'POST', {
        amount, currency: 'INR', receipt: crypto.randomUUID(), notes: { purpose: 'AXOLOTL registration' },
      });
      if (order.amount !== amount || order.currency !== 'INR' || !order.id) throw new Error('Invalid order response');
      const { error: insertError } = await admin.from('registration_payment_orders').insert({
        order_id: order.id, user_id: userId, amount_paise: amount,
      });
      if (insertError) throw insertError;
      return reply(origin, 200, { keyId, orderId: order.id, amount, currency: 'INR' });
    } finally {
      const { error: releaseError } = await admin.rpc('release_payment_creation', {
        p_user_id: userId, p_token: claimToken,
      });
      if (releaseError) console.error('Payment creation claim release delayed', releaseError);
    }
  } catch (error) {
    console.error('Payment function error', error);
    return reply(origin, 503, { error: 'Payment status could not be confirmed. Please check again shortly; do not pay again if money was deducted.' });
  }
});
