-- Supabase secret keys connect as service_role without the legacy JWT claim.

-- EXECUTE grants to service_role remain the authorization boundary.

create or replace function public.record_gateway_payment(
  p_order_id text, p_payment_id text, p_gateway_status text,
  p_amount_paise integer, p_currency text, p_amount_refunded_paise integer default 0,
  p_refund_status text default null
) returns text language plpgsql security definer set search_path = '' as $$
declare v_order public.registration_payment_orders%rowtype;
declare v_primary text; v_result text; v_rows integer;
begin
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

create or replace function public.record_gateway_webhook(
  p_event_id text, p_event_type text, p_order_id text, p_payment_id text,
  p_gateway_status text, p_amount_paise integer, p_currency text,
  p_amount_refunded_paise integer default 0, p_refund_status text default null
) returns text language plpgsql security definer set search_path = '' as $$
declare result text;
begin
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

create or replace function public.record_payment_reconcile_failure(p_order_id text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_order public.registration_payment_orders%rowtype; v_attempts integer;
begin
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

create or replace function public.payment_reconcile_config()
returns text language plpgsql stable security definer set search_path='' as $$
begin
  return (select decrypted_secret from vault.decrypted_secrets
    where name='axolotl_payment_reconcile_key' limit 1);
end;
$$;

create or replace function public.flag_payment_reconcile_exhausted(p_order_id text)
returns void language plpgsql security definer set search_path='' as $$
declare v_order public.registration_payment_orders%rowtype;
begin
  select * into v_order from public.registration_payment_orders where order_id=p_order_id;
  if not found or v_order.paid_at is not null then return; end if;
  insert into public.registration_payment_issues(user_id,order_id,issue_type,detail)
    values(v_order.user_id,p_order_id,'verification_delayed',
      'Automatic reconciliation exhausted its retry budget; administrator review is required')
    on conflict(order_id,issue_type) where payment_id is null do nothing;
end;
$$;

create or replace function public.acquire_payment_creation(p_user_id uuid,p_token uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_rows integer;
begin
  insert into public.registration_payment_creation_claims(user_id,token,expires_at)
    values(p_user_id,p_token,now()+interval '60 seconds')
    on conflict(user_id) do update set token=excluded.token,expires_at=excluded.expires_at
      where public.registration_payment_creation_claims.expires_at<now();
  get diagnostics v_rows = row_count;
  return v_rows=1;
end;
$$;

create or replace function public.release_payment_creation(p_user_id uuid,p_token uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
  delete from public.registration_payment_creation_claims where user_id=p_user_id and token=p_token;
end;
$$;
