alter table public.member_profiles
  add column referral_code text not null default pg_catalog.encode(extensions.gen_random_bytes(8), 'hex') unique;

create table public.member_admins (
  user_id uuid primary key references public.member_profiles(id) on delete cascade,
  granted_at timestamptz not null default now()
);
alter table public.member_admins enable row level security;
grant select on public.member_admins to authenticated;
create policy "Members can see admin badges" on public.member_admins
  for select to authenticated using (true);

create table public.member_referrals (
  referred_id uuid primary key references public.member_profiles(id) on delete cascade,
  referrer_id uuid not null references public.member_profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  constraint no_self_referral check (referred_id <> referrer_id)
);
create index member_referrals_referrer_idx on public.member_referrals(referrer_id);
alter table public.member_referrals enable row level security;
grant select on public.member_referrals to authenticated;
create policy "Members can see referral relationships" on public.member_referrals
  for select to authenticated using (true);

create table public.admin_invite_secret (
  id boolean primary key default true check (id),
  secret_hash text not null
);
alter table public.admin_invite_secret enable row level security;
revoke all on public.admin_invite_secret from public, anon, authenticated;
create table public.admin_claim_attempts (
  user_id uuid not null references auth.users(id) on delete cascade,
  attempted_at timestamptz not null default now()
);
create index admin_claim_attempts_user_time_idx on public.admin_claim_attempts(user_id, attempted_at desc);
alter table public.admin_claim_attempts enable row level security;
revoke all on public.admin_claim_attempts from public, anon, authenticated;

create function public.claim_admin_invite(invite_code text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare member_id uuid := (select auth.uid());
declare saved_hash text;
begin
  if member_id is null or not exists (select 1 from public.member_profiles where id=member_id) then
    return false;
  end if;
  if exists (select 1 from public.member_admins where user_id=member_id) then return true; end if;
  if (select count(*) from public.admin_claim_attempts where user_id=member_id and attempted_at > now()-interval '1 day') >= 5 then
    return false;
  end if;
  insert into public.admin_claim_attempts(user_id) values(member_id);
  select secret_hash into saved_hash from public.admin_invite_secret where id=true;
  if saved_hash is not null and pg_catalog.length(invite_code) <= 100
     and extensions.crypt(invite_code,saved_hash)=saved_hash then
    insert into public.member_admins(user_id) values(member_id) on conflict do nothing;
    return true;
  end if;
  return false;
end;
$$;
revoke all on function public.claim_admin_invite(text) from public, anon;
grant execute on function public.claim_admin_invite(text) to authenticated;

create function public.claim_member_referral(invite_code text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare member_id uuid := (select auth.uid());
declare referrer uuid;
begin
  if member_id is null or not exists (select 1 from public.member_profiles where id=member_id) then return false; end if;
  if exists (select 1 from public.member_referrals where referred_id=member_id) then return false; end if;
  select id into referrer from public.member_profiles where referral_code=pg_catalog.lower(pg_catalog.btrim(invite_code));
  if referrer is null or referrer=member_id then return false; end if;
  insert into public.member_referrals(referred_id,referrer_id) values(member_id,referrer) on conflict do nothing;
  return true;
end;
$$;
revoke all on function public.claim_member_referral(text) from public, anon;
grant execute on function public.claim_member_referral(text) to authenticated;

drop function public.assembly_directory(integer,integer);
create function public.assembly_directory(page_offset integer default 0, page_size integer default 200)
returns table (id uuid, full_name text, bio text, skill_level text, avatar_path text,
  social_links text[], profile_color text, created_at timestamptz, age smallint,
  email_display text, phone_display text, is_admin boolean, referrer_name text,
  referral_count bigint)
language sql stable security definer set search_path = ''
as $$
  select p.id,p.full_name,p.bio,p.skill_level,p.avatar_path,p.social_links,p.profile_color,p.created_at,d.age,
    case when p.id=(select auth.uid()) or exists(select 1 from public.member_admins a where a.user_id=(select auth.uid())) then u.email::text
         when d.show_contact_preview then left(u.email,1)||'••••@••••' else null end,
    case when p.id=(select auth.uid()) or exists(select 1 from public.member_admins a where a.user_id=(select auth.uid())) then d.phone
         when d.show_contact_preview then '••••••••'||right(d.phone,2) else null end,
    exists(select 1 from public.member_admins a where a.user_id=p.id),
    parent.full_name,
    (select count(*) from public.member_referrals children where children.referrer_id=p.id)
  from public.member_profiles p
  join public.member_private d on d.user_id=p.id
  join auth.users u on u.id=p.id
  left join public.member_referrals rel on rel.referred_id=p.id
  left join public.member_profiles parent on parent.id=rel.referrer_id
  where (select auth.uid()) is not null
    and exists(select 1 from public.member_profiles own where own.id=(select auth.uid()))
  order by p.created_at desc,p.id desc
  offset greatest(page_offset,0) limit least(greatest(page_size,1),200);
$$;
revoke all on function public.assembly_directory(integer,integer) from public, anon;
grant execute on function public.assembly_directory(integer,integer) to authenticated;
