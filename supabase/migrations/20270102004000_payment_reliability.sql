-- Gateway attempts and financial transactions are separate from registration eligibility.
-- A late capture on an older order must never be lost when another order is open.
alter table public.registration_payment_orders
  add column gateway_status text not null default 'initiated'
    check (gateway_status in ('initiated','processing','pending','successful','failed','cancelled','expired','verification_pending','unknown','refunded','duplicate')),
  add column last_checked_at timestamptz,
  add column next_check_at timestamptz not null default now(),
  add column check_attempts integer not null default 0,
  add column updated_at timestamptz not null default now();
update public.registration_payment_orders
  set gateway_status = case when paid_at is not null then 'successful' else 'unknown' end;
create index registration_payment_orders_attention_idx
  on public.registration_payment_orders(next_check_at, created_at)
  where paid_at is null and gateway_status not in ('failed','cancelled','expired');

create table public.registration_payment_transactions (
  payment_id text primary key,
  order_id text not null references public.registration_payment_orders(order_id),
  user_id uuid not null references auth.users(id) on delete cascade,
  gateway_status text not null check (gateway_status in ('created','authorized','captured','failed','refunded')),
  amount_paise integer not null check (amount_paise >= 0),
  currency text not null,
  amount_refunded_paise integer not null default 0 check (amount_refunded_paise >= 0),
  refund_status text check (refund_status in ('partial','full')),
  is_duplicate boolean not null default false,
  first_seen_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index registration_payment_transactions_order_idx
  on public.registration_payment_transactions(order_id, updated_at desc);
create index registration_payment_transactions_user_idx
  on public.registration_payment_transactions(user_id, updated_at desc);
alter table public.registration_payment_transactions enable row level security;
revoke all on public.registration_payment_transactions from public, anon, authenticated;

create table public.registration_payment_issues (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  order_id text references public.registration_payment_orders(order_id),
  payment_id text,
  issue_type text not null check (issue_type in ('duplicate_capture','verification_delayed','gateway_unavailable','refund_review')),
  status text not null default 'open' check (status in ('open','reviewing','resolved')),
  detail text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references auth.users(id),
  resolution text,
  unique(payment_id,issue_type)
);
create index registration_payment_issues_open_idx
  on public.registration_payment_issues(created_at desc) where status <> 'resolved';
create unique index registration_payment_issues_order_type_unique
  on public.registration_payment_issues(order_id,issue_type) where payment_id is null;
alter table public.registration_payment_issues enable row level security;
revoke all on public.registration_payment_issues from public, anon, authenticated;

create table public.registration_payment_audit (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id),
  user_id uuid not null references auth.users(id) on delete cascade,
  order_id text,
  payment_id text,
  action text not null,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index registration_payment_audit_user_idx
  on public.registration_payment_audit(user_id, created_at desc);
alter table public.registration_payment_audit enable row level security;
revoke all on public.registration_payment_audit from public, anon, authenticated;

create table public.registration_payment_webhook_events (
  event_id text primary key,
  event_type text not null,
  processed_at timestamptz not null default now()
);
alter table public.registration_payment_webhook_events enable row level security;
revoke all on public.registration_payment_webhook_events from public, anon, authenticated;

-- The Edge Function fetches the transaction from Razorpay using the merchant key
-- before calling this atomic function. No browser role can execute it.
create function public.record_gateway_payment(
  p_order_id text, p_payment_id text, p_gateway_status text,
  p_amount_paise integer, p_currency text, p_amount_refunded_paise integer default 0,
  p_refund_status text default null
) returns text language plpgsql security definer set search_path = '' as $$
declare v_order public.registration_payment_orders%rowtype;
declare v_primary text; v_result text; v_rows integer;
begin
  if current_setting('request.jwt.claim.role',true) is distinct from 'service_role' then
    raise exception 'Service role required' using errcode='42501';
  end if;
  if p_gateway_status not in ('created','authorized','captured','failed','refunded')
    or p_refund_status is not null and p_refund_status not in ('partial','full')
    or p_amount_refunded_paise < 0 or p_amount_refunded_paise > p_amount_paise then
    raise exception 'Invalid gateway state';
  end if;
  select * into v_order from public.registration_payment_orders where order_id=p_order_id for update;
  if not found then return 'unknown_order'; end if;
  if p_amount_paise <> v_order.amount_paise or p_currency <> 'INR' then
    raise exception 'Gateway amount mismatch';
  end if;
  select razorpay_payment_id into v_primary
    from public.registration_payments where user_id=v_order.user_id for update;
  insert into public.registration_payment_transactions(payment_id,order_id,user_id,
    gateway_status,amount_paise,currency,amount_refunded_paise,refund_status)
    values(p_payment_id,p_order_id,v_order.user_id,p_gateway_status,p_amount_paise,
      p_currency,p_amount_refunded_paise,p_refund_status)
    on conflict(payment_id) do update set
      gateway_status=case
        when public.registration_payment_transactions.gateway_status in ('captured','refunded')
          and excluded.gateway_status in ('created','authorized','failed')
          then public.registration_payment_transactions.gateway_status
        else excluded.gateway_status end,
      amount_refunded_paise=greatest(public.registration_payment_transactions.amount_refunded_paise,
        excluded.amount_refunded_paise),
      refund_status=coalesce(excluded.refund_status,public.registration_payment_transactions.refund_status),
      updated_at=now();
  if exists(select 1 from public.registration_payment_transactions
    where payment_id=p_payment_id and (order_id<>p_order_id or user_id<>v_order.user_id)) then
    raise exception 'Payment belongs to a different order';
  end if;
  if p_gateway_status in ('captured','refunded') then
    if p_gateway_status='refunded' and p_amount_refunded_paise>=p_amount_paise
      and v_primary is null then
      update public.registration_payment_orders set gateway_status='refunded',
        updated_at=now() where order_id=p_order_id;
      insert into public.registration_payment_issues(user_id,order_id,payment_id,issue_type,detail)
        values(v_order.user_id,p_order_id,p_payment_id,'refund_review',
          'Fully refunded payment observed without a confirmed capture')
        on conflict(payment_id,issue_type) do nothing;
      insert into public.registration_payment_audit(user_id,order_id,payment_id,action,detail)
        values(v_order.user_id,p_order_id,p_payment_id,'gateway_refunded',
          jsonb_build_object('result','refund_review','amount_refunded_paise',p_amount_refunded_paise));
      return 'refund_review';
    end if;
    if v_primary is null or v_primary=p_payment_id then
      update public.registration_payments set status='paid', razorpay_order_id=p_order_id,
        razorpay_payment_id=p_payment_id, paid_at=coalesce(paid_at,now()),
        coupon_name=null,coupon_redeemed_at=null,updated_at=now()
        where user_id=v_order.user_id and (status in ('pending','comped','paid'))
          and (razorpay_payment_id is null or razorpay_payment_id=p_payment_id);
      get diagnostics v_rows = row_count;
      if v_rows<>1 then raise exception 'Registration payment row missing or inconsistent'; end if;
      v_result := 'paid';
    else
      update public.registration_payment_transactions set is_duplicate=true where payment_id=p_payment_id;
      insert into public.registration_payment_issues(user_id,order_id,payment_id,issue_type,detail)
        values(v_order.user_id,p_order_id,p_payment_id,'duplicate_capture','A second captured payment needs refund review')
        on conflict(payment_id,issue_type) do nothing;
      v_result := 'duplicate';
    end if;
    update public.registration_payment_orders set paid_at=coalesce(paid_at,now()),
      gateway_status=case when v_result='duplicate' then 'duplicate'
        when p_gateway_status='refunded' then 'refunded' else 'successful' end,
      updated_at=now() where order_id=p_order_id;
    if p_gateway_status='refunded' or p_amount_refunded_paise>0 then
      insert into public.registration_payment_issues(user_id,order_id,payment_id,issue_type,detail)
        values(v_order.user_id,p_order_id,p_payment_id,'refund_review','Refund state changed at gateway')
        on conflict(payment_id,issue_type) do nothing;
    end if;
  else
    update public.registration_payment_orders set
      gateway_status=case when paid_at is not null then gateway_status
        when p_gateway_status='failed' then 'failed'
        when p_gateway_status='authorized' then 'processing'
        else 'pending' end,
      updated_at=now() where order_id=p_order_id;
    v_result := p_gateway_status;
  end if;
  insert into public.registration_payment_audit(user_id,order_id,payment_id,action,detail)
    values(v_order.user_id,p_order_id,p_payment_id,'gateway_'||p_gateway_status,
      jsonb_build_object('result',v_result,'refund_status',p_refund_status,
        'amount_refunded_paise',p_amount_refunded_paise));
  return v_result;
end;
$$;
revoke all on function public.record_gateway_payment(text,text,text,integer,text,integer,text)
  from public, anon, authenticated;
grant execute on function public.record_gateway_payment(text,text,text,integer,text,integer,text)
  to service_role;

create function public.record_gateway_webhook(
  p_event_id text, p_event_type text, p_order_id text, p_payment_id text,
  p_gateway_status text, p_amount_paise integer, p_currency text,
  p_amount_refunded_paise integer default 0, p_refund_status text default null
) returns text language plpgsql security definer set search_path = '' as $$
declare result text;
begin
  if current_setting('request.jwt.claim.role',true) is distinct from 'service_role' then
    raise exception 'Service role required' using errcode='42501';
  end if;
  if char_length(p_event_id) not between 4 and 200 then raise exception 'Invalid event id'; end if;
  insert into public.registration_payment_webhook_events(event_id,event_type)
    values(p_event_id,p_event_type) on conflict do nothing;
  if not found then return 'replayed'; end if;
  result := public.record_gateway_payment(p_order_id,p_payment_id,p_gateway_status,
    p_amount_paise,p_currency,p_amount_refunded_paise,p_refund_status);
  if result='unknown_order' then raise exception 'Unknown payment order'; end if;
  return result;
end;
$$;
revoke all on function public.record_gateway_webhook(text,text,text,text,text,integer,text,integer,text)
  from public,anon,authenticated;
grant execute on function public.record_gateway_webhook(text,text,text,text,text,integer,text,integer,text)
  to service_role;

create function public.record_payment_reconcile_failure(p_order_id text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_order public.registration_payment_orders%rowtype; v_attempts integer;
begin
  if current_setting('request.jwt.claim.role',true) is distinct from 'service_role' then
    raise exception 'Service role required' using errcode='42501';
  end if;
  select * into v_order from public.registration_payment_orders where order_id=p_order_id for update;
  if not found or v_order.paid_at is not null then return; end if;
  v_attempts := least(v_order.check_attempts+1,8);
  update public.registration_payment_orders set gateway_status='verification_pending',
    check_attempts=v_attempts,last_checked_at=now(),
    next_check_at=now()+make_interval(mins=>least(60,2^least(v_attempts,6))::integer),
    updated_at=now() where order_id=p_order_id;
  if v_attempts>=3 then
    insert into public.registration_payment_issues(user_id,order_id,issue_type,detail)
      values(v_order.user_id,p_order_id,'gateway_unavailable',
        'Automatic gateway verification could not complete; retry is scheduled')
      on conflict(order_id,issue_type) where payment_id is null do nothing;
  end if;
end;
$$;
revoke all on function public.record_payment_reconcile_failure(text) from public,anon,authenticated;
grant execute on function public.record_payment_reconcile_failure(text) to service_role;

create function public.admin_payment_overview(p_search text default '', p_limit integer default 60)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare actor uuid := (select auth.uid());
begin
  if actor is null or not exists(select 1 from public.member_admins where user_id=actor)
    or not app_private.member_allowed(actor) then
    raise exception 'Admin access required' using errcode='42501';
  end if;
  return jsonb_build_object(
    'issues',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc)
      from (select i.id,i.issue_type,i.status,i.order_id,i.payment_id,i.detail,i.created_at,
        p.full_name,u.email from public.registration_payment_issues i
        join public.member_profiles p on p.id=i.user_id
        join auth.users u on u.id=i.user_id
        where i.status <> 'resolved'
        order by i.created_at desc limit 60) x),'[]'::jsonb),
    'transactions',coalesce((select jsonb_agg(to_jsonb(x) order by x.updated_at desc)
      from (select t.payment_id,t.order_id,t.user_id,t.gateway_status,t.amount_paise,
        t.amount_refunded_paise,t.refund_status,t.is_duplicate,t.updated_at,
        p.full_name,u.email from public.registration_payment_transactions t
        join public.member_profiles p on p.id=t.user_id
        join auth.users u on u.id=t.user_id
        where nullif(trim(p_search),'') is null
          or p.full_name ilike '%'||left(trim(p_search),80)||'%'
          or u.email ilike '%'||left(trim(p_search),80)||'%'
          or t.payment_id=trim(p_search) or t.order_id=trim(p_search)
        order by t.updated_at desc limit least(greatest(p_limit,1),100)) x),'[]'::jsonb),
    'open_orders',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc)
      from (select o.order_id,o.user_id,o.gateway_status,o.created_at,o.last_checked_at,
        p.full_name,u.email from public.registration_payment_orders o
        join public.member_profiles p on p.id=o.user_id
        join auth.users u on u.id=o.user_id
        where o.paid_at is null and o.gateway_status not in ('failed','cancelled','expired')
        order by o.created_at desc limit 60) x),'[]'::jsonb)
  );
end;
$$;
revoke all on function public.admin_payment_overview(text,integer) from public,anon,authenticated;
grant execute on function public.admin_payment_overview(text,integer) to authenticated;

create function public.resolve_payment_issue(p_issue_id bigint, p_resolution text)
returns void language plpgsql security definer set search_path = '' as $$
declare actor uuid := (select auth.uid()); issue public.registration_payment_issues%rowtype;
begin
  if actor is null or not exists(select 1 from public.member_admins where user_id=actor)
    or not app_private.member_allowed(actor) then
    raise exception 'Admin access required' using errcode='42501';
  end if;
  if char_length(trim(coalesce(p_resolution,''))) not between 15 and 500 then
    raise exception 'Document the provider evidence and resolution (15–500 characters)';
  end if;
  select * into issue from public.registration_payment_issues where id=p_issue_id for update;
  if not found then raise exception 'Issue not found'; end if;
  update public.registration_payment_issues set status='resolved',resolved_at=now(),
    resolved_by=actor,resolution=trim(p_resolution) where id=p_issue_id;
  insert into public.registration_payment_audit(actor_id,user_id,order_id,payment_id,action,detail)
    values(actor,issue.user_id,issue.order_id,issue.payment_id,'issue_resolved',
      jsonb_build_object('issue_id',issue.id,'resolution',trim(p_resolution)));
end;
$$;
revoke all on function public.resolve_payment_issue(bigint,text) from public,anon,authenticated;
grant execute on function public.resolve_payment_issue(bigint,text) to authenticated;
