-- Called only after the server has fetched the Razorpay order and verified it
-- is still "created" with zero attempts. Never infer this from a browser dismiss.
create function public.confirm_unattempted_payment_order(p_order_id text)
returns text language plpgsql security definer set search_path='' as $$
declare v_order public.registration_payment_orders%rowtype; v_status text;
begin
  select * into v_order from public.registration_payment_orders where order_id=p_order_id for update;
  if not found then return 'unknown_order'; end if;
  select status into v_status from public.registration_payments where user_id=v_order.user_id for update;
  if v_order.paid_at is not null or v_status in ('paid','comped') then return 'complete'; end if;
  if exists(select 1 from public.registration_payment_transactions where order_id=p_order_id) then
    return 'has_attempts';
  end if;
  if v_order.gateway_status<>'cancelled' then
    update public.registration_payment_orders set gateway_status='cancelled',updated_at=now()
      where order_id=p_order_id and paid_at is null;
    insert into public.registration_payment_audit(user_id,order_id,action,detail)
      values(v_order.user_id,p_order_id,'gateway_unattempted',
        jsonb_build_object('previous_status',v_order.gateway_status));
  end if;
  return 'cancelled';
end; $$;
revoke all on function public.confirm_unattempted_payment_order(text) from public,anon,authenticated;
grant execute on function public.confirm_unattempted_payment_order(text) to service_role;

-- A later transient fetch failure must not re-lock a safely released order.
create or replace function public.record_payment_reconcile_failure(p_order_id text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_order public.registration_payment_orders%rowtype; v_attempts integer;
begin
  select * into v_order from public.registration_payment_orders where order_id=p_order_id for update;
  if not found or v_order.paid_at is not null
    or v_order.gateway_status in ('cancelled','failed','expired') then return; end if;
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
end; $$;
