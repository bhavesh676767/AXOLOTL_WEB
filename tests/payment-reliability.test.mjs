import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { isUnattemptedOrder, paymentPriority } from '../supabase/functions/registration-payment/reconcile.js';

test('only a matching, never-attempted gateway order can be released', () => {
  const order = { id: 'order_abc', amount: 79900, currency: 'INR', status: 'created', attempts: 0 };
  assert.equal(isUnattemptedOrder(order, 'order_abc', 79900), true);
  assert.equal(isUnattemptedOrder({ ...order, status: 'attempted', attempts: 1 }, 'order_abc', 79900), false);
  assert.equal(isUnattemptedOrder({ ...order, status: 'paid' }, 'order_abc', 79900), false);
  assert.equal(isUnattemptedOrder({ ...order, amount: 100 }, 'order_abc', 79900), false);
  assert.equal(isUnattemptedOrder({ ...order, id: 'order_other' }, 'order_abc', 79900), false);
  assert.ok(paymentPriority('authorized') > paymentPriority('failed'));
  assert.ok(paymentPriority('captured') > paymentPriority('authorized'));
});

test('captured, replayed, duplicate and refunded payments retain an auditable record', async () => {
  const db = new PGlite();
  const user = '00000000-0000-4000-8000-000000000001';
  const admin = '00000000-0000-4000-8000-000000000002';
  try {
    await db.exec(`
      create role authenticated; create role anon; create role service_role;
      create schema auth; create schema app_private;
      create function auth.uid() returns uuid language sql stable as
        $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      create table auth.users(id uuid primary key,email text);
      create table public.member_profiles(id uuid primary key,full_name text);
      create table public.member_admins(user_id uuid primary key);
      create function app_private.member_allowed(p_id uuid) returns boolean language sql stable as
        $$select exists(select 1 from public.member_profiles where id=p_id)$$;
      create table public.registration_payments(
        user_id uuid primary key references auth.users(id),
        status text not null default 'pending',
        razorpay_order_id text,razorpay_payment_id text unique,paid_at timestamptz,
        coupon_name text,coupon_redeemed_at timestamptz,updated_at timestamptz default now(),
        check ((status='paid')=(paid_at is not null and razorpay_payment_id is not null)),
        check ((status='comped')=(coupon_redeemed_at is not null))
      );
      create table public.registration_payment_orders(
        order_id text primary key,user_id uuid references auth.users(id),
        amount_paise integer not null,created_at timestamptz default now(),paid_at timestamptz);
      insert into auth.users values ('${user}','user@example.test'),('${admin}','admin@example.test');
      insert into public.member_profiles values ('${user}','Test Member'),('${admin}','Test Admin');
      insert into public.member_admins values ('${admin}');
      insert into public.registration_payments(user_id) values ('${user}');
      insert into public.registration_payment_orders(order_id,user_id,amount_paise)
        values ('order_first','${user}',79900),('order_second','${user}',79900),('order_cancelled','${user}',79900);
    `);
    await db.exec(await readFile(new URL('../supabase/migrations/20270102004000_payment_reliability.sql', import.meta.url), 'utf8'));
    await db.exec(await readFile(new URL('../supabase/migrations/20270102008000_payment_creation_claim.sql', import.meta.url), 'utf8'));
    await db.exec(await readFile(new URL('../supabase/migrations/20270102009000_payment_service_role_claim_compat.sql', import.meta.url), 'utf8'));
    await db.exec(await readFile(new URL('../supabase/migrations/20270103004000_payment_cancel_recovery.sql', import.meta.url), 'utf8'));
    await db.exec('set role service_role;');
    assert.equal((await db.query("select public.confirm_unattempted_payment_order('order_cancelled') as result")).rows[0].result, 'cancelled');
    await db.query("select public.record_payment_reconcile_failure('order_cancelled')");
    await db.exec('reset role;');
    assert.equal((await db.query("select gateway_status from public.registration_payment_orders where order_id='order_cancelled'")).rows[0].gateway_status, 'cancelled');
    await db.exec('set role service_role;');
    await db.query("select public.record_gateway_payment('order_second','pay_second','authorized',79900,'INR',0,null)");
    assert.equal((await db.query("select public.confirm_unattempted_payment_order('order_second') as result")).rows[0].result, 'has_attempts');
    const tokenA = '00000000-0000-4000-8000-000000000011';
    const tokenB = '00000000-0000-4000-8000-000000000012';
    assert.equal((await db.query('select public.acquire_payment_creation($1,$2) as acquired', [user, tokenA])).rows[0].acquired, true);
    assert.equal((await db.query('select public.acquire_payment_creation($1,$2) as acquired', [user, tokenB])).rows[0].acquired, false);
    await db.query('select public.release_payment_creation($1,$2)', [user, tokenB]);
    assert.equal((await db.query('select public.acquire_payment_creation($1,$2) as acquired', [user, tokenB])).rows[0].acquired, false);
    await db.query('select public.release_payment_creation($1,$2)', [user, tokenA]);
    assert.equal((await db.query('select public.acquire_payment_creation($1,$2) as acquired', [user, tokenB])).rows[0].acquired, true);
    await db.query('select public.release_payment_creation($1,$2)', [user, tokenB]);
    const capture = await db.query("select public.record_gateway_payment('order_first','pay_first','captured',79900,'INR',0,null) as result");
    assert.equal(capture.rows[0].result, 'paid');
    assert.equal((await db.query("select public.confirm_unattempted_payment_order('order_first') as result")).rows[0].result, 'complete');
    const replay = await db.query("select public.record_gateway_webhook('event_test_1','payment.captured','order_first','pay_first','captured',79900,'INR',0,null) as result");
    assert.equal(replay.rows[0].result, 'paid');
    const secondReplay = await db.query("select public.record_gateway_webhook('event_test_1','payment.captured','order_first','pay_first','captured',79900,'INR',0,null) as result");
    assert.equal(secondReplay.rows[0].result, 'replayed');
    const duplicate = await db.query("select public.record_gateway_payment('order_second','pay_second','captured',79900,'INR',0,null) as result");
    assert.equal(duplicate.rows[0].result, 'duplicate');
    const refund = await db.query("select public.record_gateway_payment('order_first','pay_first','refunded',79900,'INR',79900,'full') as result");
    assert.equal(refund.rows[0].result, 'paid');
    await db.exec('reset role;');
    const records = await db.query('select payment_id,is_duplicate,refund_status from public.registration_payment_transactions order by payment_id');
    assert.equal(records.rows.length, 2);
    assert.equal(records.rows[0].refund_status, 'full');
    assert.equal(records.rows[1].is_duplicate, true);
    const issues = await db.query('select issue_type from public.registration_payment_issues order by issue_type');
    assert.deepEqual(issues.rows.map((row) => row.issue_type), ['duplicate_capture', 'refund_review']);
    const owner = await db.query('select razorpay_payment_id from public.registration_payments');
    assert.equal(owner.rows[0].razorpay_payment_id, 'pay_first');
    await db.exec('set role service_role;');
    await assert.rejects(db.query("select public.record_gateway_payment('order_first','pay_wrong','captured',100,'INR',0,null)"), /amount mismatch/);
    await db.exec("reset role; set request.jwt.claim.role='authenticated'; set role authenticated;");
    await assert.rejects(db.query("select public.record_gateway_payment('order_first','pay_wrong','captured',79900,'INR',0,null)"), /permission denied/);
    await assert.rejects(db.query("select public.confirm_unattempted_payment_order('order_cancelled')"), /permission denied/);
    await db.exec(`set request.jwt.claim.sub='${admin}';`);
    const overview = await db.query("select public.admin_payment_overview('',60) as result");
    assert.equal(overview.rows[0].result.transactions.length, 2);
    const issueId = overview.rows[0].result.issues[0].id;
    await db.query('select public.resolve_payment_issue($1,$2)', [issueId, 'Verified refund state in Razorpay dashboard']);
    await db.exec('reset role;');
    const audit = await db.query("select action from public.registration_payment_audit where action='issue_resolved'");
    assert.equal(audit.rows.length, 1);
    await db.exec('set role authenticated;');
    await db.exec(`set request.jwt.claim.sub='${user}';`);
    await assert.rejects(db.query("select public.admin_payment_overview('',60)"), /Admin access required/);
  } finally { await db.close(); }
});
