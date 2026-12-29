-- New Supabase secret keys can have a service-role database identity without
-- populating the legacy request.jwt.claim.role setting. EXECUTE grants are
-- the authorization boundary for these privileged functions.
create or replace function public.payment_server_config()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'key_id', (select decrypted_secret from vault.decrypted_secrets where name = 'razorpay_key_id'),
    'key_secret', (select decrypted_secret from vault.decrypted_secrets where name = 'razorpay_key_secret'),
    'webhook_secret', (select decrypted_secret from vault.decrypted_secrets where name = 'razorpay_webhook_secret')
  );
$$;
revoke all on function public.payment_server_config() from public, anon, authenticated;
grant execute on function public.payment_server_config() to service_role;

create or replace function public.finalize_registration_payment(p_order_id text, p_payment_id text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_order public.registration_payment_orders%rowtype;
begin
  select * into v_order from public.registration_payment_orders where order_id = p_order_id for update;
  if not found then return false; end if;
  if v_order.amount_paise <> 79900 then return false; end if;
  if exists (select 1 from public.registration_payments where razorpay_payment_id = p_payment_id and user_id <> v_order.user_id) then return false; end if;
  update public.registration_payments set status = 'paid', razorpay_order_id = p_order_id,
    razorpay_payment_id = p_payment_id, paid_at = coalesce(paid_at, now()), updated_at = now()
    where user_id = v_order.user_id and (status = 'pending' or razorpay_payment_id = p_payment_id);
  if not found then return false; end if;
  update public.registration_payment_orders set paid_at = coalesce(paid_at, now()) where order_id = p_order_id;
  return true;
end;
$$;
revoke all on function public.finalize_registration_payment(text,text) from public, anon, authenticated;
grant execute on function public.finalize_registration_payment(text,text) to service_role;
