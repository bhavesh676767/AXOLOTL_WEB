-- Payment state is owned by the server. Clients may read it, never write it.
create table public.registration_payments (
  user_id uuid primary key references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'paid')),
  amount_paise integer not null default 79900 check (amount_paise = 79900),
  currency text not null default 'INR' check (currency = 'INR'),
  razorpay_order_id text unique,
  razorpay_payment_id text unique,
  paid_at timestamptz,
  updated_at timestamptz not null default now(),
  check ((status = 'paid') = (paid_at is not null and razorpay_payment_id is not null))
);
alter table public.registration_payments enable row level security;
create policy "Read own payment state" on public.registration_payments
  for select to authenticated using (user_id = (select auth.uid()));
grant select on public.registration_payments to authenticated;

create function public.start_registration_payment()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.registration_payments(user_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;
create trigger registration_payment_on_profile after insert on public.member_profiles
  for each row execute function public.start_registration_payment();
insert into public.registration_payments(user_id)
  select id from public.member_profiles on conflict do nothing;

create table public.registration_payment_orders (
  order_id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  amount_paise integer not null check (amount_paise = 79900),
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index registration_payment_orders_user_idx on public.registration_payment_orders(user_id, created_at desc);
alter table public.registration_payment_orders enable row level security;
create policy "Read own payment orders" on public.registration_payment_orders
  for select to authenticated using (user_id = (select auth.uid()));
grant select on public.registration_payment_orders to authenticated;

-- Only a service-role caller can finalize. Serializing on the user row makes
-- duplicate callbacks safe and rejects a payment already claimed by another user.
create function public.finalize_registration_payment(p_order_id text, p_payment_id text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_order public.registration_payment_orders%rowtype;
begin
  if current_setting('request.jwt.claim.role', true) is distinct from 'service_role' then
    raise exception 'Service role required' using errcode = '42501';
  end if;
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

create function public.member_payment_states()
returns table(user_id uuid, status text) language sql stable security definer set search_path = '' as $$
  select r.user_id, r.status from public.registration_payments r
  where (select auth.uid()) is not null
    and exists (select 1 from public.member_profiles p where p.id = (select auth.uid()));
$$;
revoke all on function public.member_payment_states() from public, anon;
grant execute on function public.member_payment_states() to authenticated;

-- The admin export must not describe an unpaid profile as a registration.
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
  join public.registration_payments paid on paid.user_id = u.id and paid.status = 'paid'
  left join public.member_admins admin on admin.user_id = u.id
  left join public.member_referrals rel on rel.referred_id = u.id
  left join public.member_profiles parent on parent.id = rel.referrer_id
  where u.is_anonymous is not true and u.email is not null and u.email_confirmed_at is not null
  order by u.created_at desc, u.id desc
  offset greatest(coalesce(page_offset, 0), 0)
  limit least(greatest(coalesce(page_size, 200), 1), 200);
end;
$$;
revoke all on function public.admin_registrations(integer,integer) from public, anon, authenticated;
grant execute on function public.admin_registrations(integer,integer) to authenticated;

-- Only the server's service-role connection may read Razorpay credentials.
-- Values are provisioned separately in Supabase Vault, never in migrations.
create function public.payment_server_config()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_key_id text; v_key_secret text; v_webhook_secret text;
begin
  if current_setting('request.jwt.claim.role', true) is distinct from 'service_role' then
    raise exception 'Service role required' using errcode = '42501';
  end if;
  select decrypted_secret into v_key_id from vault.decrypted_secrets where name = 'razorpay_key_id';
  select decrypted_secret into v_key_secret from vault.decrypted_secrets where name = 'razorpay_key_secret';
  select decrypted_secret into v_webhook_secret from vault.decrypted_secrets where name = 'razorpay_webhook_secret';
  return jsonb_build_object('key_id', v_key_id, 'key_secret', v_key_secret, 'webhook_secret', v_webhook_secret);
end;
$$;
revoke all on function public.payment_server_config() from public, anon, authenticated;
grant execute on function public.payment_server_config() to service_role;
