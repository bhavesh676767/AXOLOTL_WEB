create or replace function public.admin_registrations(page_offset integer default 0, page_size integer default 200)
returns table (
  id uuid,
  email text,
  full_name text,
  age smallint,
  phone text,
  bio text,
  skill_level text,
  avatar_path text,
  social_links text[],
  profile_color text,
  registered_at timestamptz,
  email_confirmed_at timestamptz,
  last_sign_in_at timestamptz,
  profile_updated_at timestamptz,
  referral_code text,
  referrer_name text,
  referral_joined_at timestamptz,
  referred_count bigint,
  is_admin boolean
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not exists (
    select 1 from public.member_admins where user_id = (select auth.uid())
  ) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  return query
  select
    u.id,
    u.email::text,
    p.full_name,
    d.age,
    d.phone,
    p.bio,
    p.skill_level,
    p.avatar_path,
    p.social_links,
    p.profile_color,
    u.created_at,
    u.email_confirmed_at,
    u.last_sign_in_at,
    p.updated_at,
    p.referral_code,
    parent.full_name,
    rel.joined_at,
    (select count(*) from public.member_referrals children where children.referrer_id = u.id),
    admin.user_id is not null
  from auth.users u
  join public.member_profiles p on p.id = u.id
  join public.member_private d on d.user_id = u.id
  left join public.member_admins admin on admin.user_id = u.id
  left join public.member_referrals rel on rel.referred_id = u.id
  left join public.member_profiles parent on parent.id = rel.referrer_id
  where u.is_anonymous is not true
    and u.email is not null
    and u.email_confirmed_at is not null
  order by u.created_at desc, u.id desc
  offset greatest(coalesce(page_offset, 0), 0)
  limit least(greatest(coalesce(page_size, 200), 1), 200);
end;
$$;

revoke all on function public.admin_registrations(integer, integer) from public, anon, authenticated;
grant execute on function public.admin_registrations(integer, integer) to authenticated;
