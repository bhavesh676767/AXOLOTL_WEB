create table public.registration_invite_claims (
  user_id uuid primary key references public.member_profiles(id) on delete cascade,
  claimed_at timestamptz not null default now()
);
alter table public.registration_invite_claims enable row level security;
revoke all on public.registration_invite_claims from public, anon, authenticated;

create or replace function public.lock_member_referral_code()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.referral_code := pg_catalog.encode(extensions.gen_random_bytes(8), 'hex');
  else
    new.created_at := old.created_at;
    new.referral_code := old.referral_code;
    new.updated_at := now();
  end if;
  return new;
end;
$$;

create function public.claim_registration_invite(admin_code text default null, referral_code text default null)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  member_id uuid := (select auth.uid());
  saved_hash text;
  referrer uuid;
  admin_granted boolean := false;
  referral_recorded boolean := false;
  has_code boolean := nullif(pg_catalog.btrim(admin_code), '') is not null
    or nullif(pg_catalog.btrim(referral_code), '') is not null;
begin
  if member_id is null or not exists (
    select 1 from public.member_profiles
    where id = member_id and created_at > now() - interval '30 minutes'
  ) then
    return 'closed';
  end if;

  insert into public.registration_invite_claims(user_id)
  values (member_id) on conflict do nothing;
  if not found then return 'closed'; end if;

  if nullif(pg_catalog.btrim(admin_code), '') is not null and pg_catalog.length(admin_code) <= 100 then
    select secret_hash into saved_hash from public.admin_invite_secret where id = true;
    if saved_hash is not null and extensions.crypt(admin_code, saved_hash) = saved_hash then
      insert into public.member_admins(user_id) values (member_id) on conflict do nothing;
      admin_granted := true;
    end if;
  end if;

  if pg_catalog.lower(pg_catalog.btrim(referral_code)) ~ '^[a-f0-9]{16}$' then
    select p.id into referrer from public.member_profiles p
    where p.referral_code = pg_catalog.lower(pg_catalog.btrim(referral_code));
    if referrer is not null and referrer <> member_id then
      insert into public.member_referrals(referred_id, referrer_id)
      values (member_id, referrer) on conflict do nothing;
      referral_recorded := found;
    end if;
  end if;

  if admin_granted then return 'admin'; end if;
  if referral_recorded then return 'referral'; end if;
  if has_code then return 'invalid'; end if;
  return 'none';
end;
$$;

revoke all on function public.claim_registration_invite(text, text) from public, anon, authenticated;
grant execute on function public.claim_registration_invite(text, text) to authenticated;
revoke all on function public.claim_admin_invite(text) from public, anon, authenticated;
revoke all on function public.claim_member_referral(text) from public, anon, authenticated;
