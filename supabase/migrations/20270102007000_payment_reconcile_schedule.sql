-- A narrowly scoped secret lets pg_cron trigger bounded recovery without
-- exposing the Razorpay key or the Supabase service role key to the HTTP queue.
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

select vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),
  'axolotl_payment_reconcile_key');

create function public.payment_reconcile_config()
returns text language plpgsql stable security definer set search_path='' as $$
begin
  if current_setting('request.jwt.claim.role',true) is distinct from 'service_role' then
    raise exception 'Service role required' using errcode='42501';
  end if;
  return (select decrypted_secret from vault.decrypted_secrets
    where name='axolotl_payment_reconcile_key' limit 1);
end;
$$;
revoke all on function public.payment_reconcile_config() from public,anon,authenticated;
grant execute on function public.payment_reconcile_config() to service_role;

create function public.flag_payment_reconcile_exhausted(p_order_id text)
returns void language plpgsql security definer set search_path='' as $$
declare v_order public.registration_payment_orders%rowtype;
begin
  if current_setting('request.jwt.claim.role',true) is distinct from 'service_role' then
    raise exception 'Service role required' using errcode='42501';
  end if;
  select * into v_order from public.registration_payment_orders where order_id=p_order_id;
  if not found or v_order.paid_at is not null then return; end if;
  insert into public.registration_payment_issues(user_id,order_id,issue_type,detail)
    values(v_order.user_id,p_order_id,'verification_delayed',
      'Automatic reconciliation exhausted its retry budget; administrator review is required')
    on conflict(order_id,issue_type) where payment_id is null do nothing;
end;
$$;
revoke all on function public.flag_payment_reconcile_exhausted(text) from public,anon,authenticated;
grant execute on function public.flag_payment_reconcile_exhausted(text) to service_role;

select cron.schedule('axolotl-payment-reconcile','* * * * *',$job$
  select net.http_post(
    url:='https://fpdbwplgjoydoakwpsqb.supabase.co/functions/v1/registration-payment?action=reconcile_batch',
    headers:=jsonb_build_object('content-type','application/json','x-reconcile-secret',
      (select decrypted_secret from vault.decrypted_secrets
       where name='axolotl_payment_reconcile_key' limit 1)),
    body:='{}'::jsonb,
    timeout_milliseconds:=20000
  );
$job$);
