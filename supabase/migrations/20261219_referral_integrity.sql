create function public.lock_member_referral_code()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.referral_code := pg_catalog.encode(extensions.gen_random_bytes(8), 'hex');
  else
    new.referral_code := old.referral_code;
  end if;
  return new;
end;
$$;
create trigger lock_member_referral_code
before insert or update on public.member_profiles
for each row execute function public.lock_member_referral_code();

create or replace function public.claim_member_referral(invite_code text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare member_id uuid := (select auth.uid());
declare referrer uuid;
begin
  if member_id is null or not exists
    (select 1 from public.member_profiles where id=member_id and created_at > now() - interval '7 days')
  then return false; end if;
  if exists (select 1 from public.member_referrals where referred_id=member_id) then return false; end if;
  select id into referrer from public.member_profiles where referral_code=pg_catalog.lower(pg_catalog.btrim(invite_code));
  if referrer is null or referrer=member_id then return false; end if;
  insert into public.member_referrals(referred_id,referrer_id) values(member_id,referrer) on conflict do nothing;
  return true;
end;
$$;

drop function public.assembly_directory(integer,integer);
create function public.assembly_directory(page_offset integer default 0, page_size integer default 200)
returns table (id uuid, full_name text, bio text, skill_level text, avatar_path text,
  social_links text[], profile_color text, created_at timestamptz, age smallint,
  email_display text, phone_display text, is_admin boolean, referrer_name text,
  referral_count bigint, referral_joined_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select p.id,p.full_name,p.bio,p.skill_level,p.avatar_path,p.social_links,p.profile_color,p.created_at,d.age,
    case when p.id=(select auth.uid()) or exists(select 1 from public.member_admins a where a.user_id=(select auth.uid())) then u.email::text
         when d.show_contact_preview then left(u.email,1)||'••••@••••' else null end,
    case when p.id=(select auth.uid()) or exists(select 1 from public.member_admins a where a.user_id=(select auth.uid())) then d.phone
         when d.show_contact_preview then '••••••••'||right(d.phone,2) else null end,
    exists(select 1 from public.member_admins a where a.user_id=p.id),
    parent.full_name,
    (select count(*) from public.member_referrals children where children.referrer_id=p.id),
    rel.joined_at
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
