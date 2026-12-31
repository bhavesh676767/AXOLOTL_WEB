-- A free registration is distinct from a captured Razorpay payment.
alter table public.registration_payments
  add column coupon_name text,
  add column coupon_redeemed_at timestamptz;

alter table public.registration_payments
  drop constraint registration_payments_status_check,
  add constraint registration_payments_status_check
    check (status in ('pending', 'paid', 'comped')),
  add constraint registration_payments_coupon_check
    check ((status = 'comped') = (coupon_redeemed_at is not null)
      and (coupon_name is null) = (coupon_redeemed_at is null));

-- The Edge Function calls this with its service role. The code lives in Vault.
create function public.redeem_registration_coupon(p_user_id uuid, p_code text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_payment public.registration_payments%rowtype;
declare v_code text;
begin
  if p_user_id is null or p_code is null or length(p_code) > 80 then return false; end if;
  select decrypted_secret into v_code from vault.decrypted_secrets
    where name = 'registration_free_coupon';
  if v_code is null or p_code is distinct from v_code then return false; end if;
  if not exists (select 1 from public.member_profiles where id = p_user_id)
    or not exists (select 1 from public.member_private where user_id = p_user_id) then
    return false;
  end if;
  select * into v_payment from public.registration_payments
    where user_id = p_user_id for update;
  if not found then return false; end if;
  if v_payment.status = 'comped' then return true; end if;
  if v_payment.status <> 'pending' then return false; end if;
  update public.registration_payments
    set status = 'comped', coupon_name = 'launch_pass',
      coupon_redeemed_at = now(), updated_at = now()
    where user_id = p_user_id;
  return true;
end;
$$;
revoke all on function public.redeem_registration_coupon(uuid,text) from public, anon, authenticated;
grant execute on function public.redeem_registration_coupon(uuid,text) to service_role;

-- A payment already in progress may capture after a coupon is redeemed.
-- Record the real payment in that case rather than leaving it unreconciled.
create or replace function public.finalize_registration_payment(p_order_id text, p_payment_id text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_order public.registration_payment_orders%rowtype;
begin
  select * into v_order from public.registration_payment_orders
    where order_id = p_order_id for update;
  if not found or v_order.amount_paise <> 79900 then return false; end if;
  if exists (select 1 from public.registration_payments
    where razorpay_payment_id = p_payment_id and user_id <> v_order.user_id) then
    return false;
  end if;
  update public.registration_payments
    set status = 'paid', razorpay_order_id = p_order_id,
      razorpay_payment_id = p_payment_id, paid_at = coalesce(paid_at, now()),
      coupon_name = null, coupon_redeemed_at = null, updated_at = now()
    where user_id = v_order.user_id
      and (status in ('pending', 'comped') or razorpay_payment_id = p_payment_id);
  if not found then return false; end if;
  update public.registration_payment_orders set paid_at = coalesce(paid_at, now())
    where order_id = p_order_id;
  return true;
end;
$$;
revoke all on function public.finalize_registration_payment(text,text) from public, anon, authenticated;
grant execute on function public.finalize_registration_payment(text,text) to service_role;

create or replace function public.admin_registrations(page_offset integer default 0, page_size integer default 200)
returns table (
  id uuid, email text, full_name text, age smallint, phone text, bio text,
  skill_level text, avatar_path text, social_links text[], profile_color text,
  registered_at timestamptz, email_confirmed_at timestamptz,
  last_sign_in_at timestamptz, profile_updated_at timestamptz,
  referral_code text, referrer_name text, referral_joined_at timestamptz,
  referred_count bigint, is_admin boolean
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or not exists (
    select 1 from public.member_admins where user_id = (select auth.uid())
  ) then raise exception 'Admin access required' using errcode = '42501'; end if;
  return query
  select u.id, u.email::text, p.full_name, d.age, d.phone, p.bio, p.skill_level,
    p.avatar_path, p.social_links, p.profile_color, u.created_at,
    u.email_confirmed_at, u.last_sign_in_at, p.updated_at, p.referral_code,
    parent.full_name, rel.joined_at,
    (select count(*) from public.member_referrals children where children.referrer_id = u.id),
    admin.user_id is not null
  from auth.users u
  join public.member_profiles p on p.id = u.id
  join public.member_private d on d.user_id = u.id
  left join public.registration_payments payment on payment.user_id = u.id
  left join public.member_admins admin on admin.user_id = u.id
  left join public.member_referrals rel on rel.referred_id = u.id
  left join public.member_profiles parent on parent.id = rel.referrer_id
  where (payment.status in ('paid', 'comped') or admin.user_id is not null)
    and u.is_anonymous is not true and u.email is not null and u.email_confirmed_at is not null
  order by u.created_at desc, u.id desc
  offset greatest(coalesce(page_offset, 0), 0)
  limit least(greatest(coalesce(page_size, 200), 1), 200);
end;
$$;
revoke all on function public.admin_registrations(integer,integer) from public, anon, authenticated;
grant execute on function public.admin_registrations(integer,integer) to authenticated;
