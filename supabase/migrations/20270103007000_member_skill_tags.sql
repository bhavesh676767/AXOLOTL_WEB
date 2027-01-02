-- Old skill_level values remain for compatibility with historical records and
-- existing admin exports. New profiles use explicit, user-entered skills.
alter table public.member_profiles
  add column skills text[],
  alter column skill_level set default 'not_him';

create function public.validate_member_skills()
returns trigger language plpgsql set search_path = '' as $$
declare item text; cleaned text[] := '{}'::text[];
begin
  if new.skills is null or cardinality(new.skills) not between 5 and 12 then
    raise exception 'Add between 5 and 12 skills';
  end if;
  foreach item in array new.skills loop
    item := pg_catalog.btrim(item);
    if item is null or char_length(item) not between 2 and 32
      or item ~ '[[:cntrl:]<>]' or item !~ '[[:alnum:]]' then
      raise exception 'Each skill must be 2 to 32 readable characters';
    end if;
    if exists (select 1 from unnest(cleaned) as value where lower(value) = lower(item)) then
      raise exception 'Skills must be unique';
    end if;
    cleaned := array_append(cleaned,item);
  end loop;
  new.skills := cleaned;
  return new;
end;
$$;
create trigger validate_member_skills_before_write
  before insert or update of skills on public.member_profiles
  for each row execute function public.validate_member_skills();
revoke all on function public.validate_member_skills() from public,anon,authenticated;

-- The directory function below has the existing masking and membership rules,
-- with skills appended to its return shape. Existing clients keep using v1.

create function public.assembly_directory_activity_v2(
  p_offset integer default 0, p_page_size integer default 24,
  p_search text default '', p_sort text default 'active'
)
returns table (id uuid, full_name text, bio text, skill_level text, avatar_path text,
  social_links text[], profile_color text, created_at timestamptz, age smallint,
  email_display text, phone_display text, is_admin boolean, referrer_name text,
  referral_count bigint, referral_joined_at timestamptz, referred_members jsonb,
  registration_status text, team_name text, last_active_at timestamptz, skills text[])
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
    rel.joined_at,
    coalesce((select jsonb_agg(jsonb_build_object('name',child_profile.full_name,'joined_at',child_rel.joined_at) order by child_rel.joined_at desc)
      from public.member_referrals child_rel
      join public.member_profiles child_profile on child_profile.id=child_rel.referred_id
      where child_rel.referrer_id=p.id and app_private.member_allowed(child_profile.id)),'[]'::jsonb),
    case when exists(select 1 from public.member_admins a where a.user_id=p.id) then 'exempt'
         else coalesce(pay.status, 'pending') end,
    team.name,
    activity.last_active_at,
    p.skills
  from public.member_profiles p
  join public.member_private d on d.user_id=p.id
  join auth.users u on u.id=p.id
  left join public.member_referrals rel on rel.referred_id=p.id
  left join public.member_profiles parent on parent.id=rel.referrer_id
  left join public.registration_payments pay on pay.user_id=p.id
  left join public.jam_team_members tm on tm.user_id=p.id
  left join public.jam_teams team on team.id=tm.team_id
  left join public.member_activity activity on activity.user_id=p.id
  where app_private.member_allowed((select auth.uid()))
    and exists(select 1 from public.member_profiles own where own.id=(select auth.uid()))
    and app_private.member_allowed(p.id)
    and (nullif(trim(p_search),'') is null or position(lower(trim(left(p_search,80))) in lower(p.full_name)) > 0)
  order by
    case when p_sort='name' then lower(p.full_name) end asc nulls last,
    case when p_sort='newest' then p.created_at end desc nulls last,
    case when p_sort in ('active','recent') then activity.last_active_at end desc nulls last,
    p.created_at desc,p.id desc
  offset least(greatest(p_offset,0),100000) limit least(greatest(p_page_size,1),40);
$$;
revoke all on function public.assembly_directory_activity_v2(integer,integer,text,text) from public, anon, authenticated;
grant execute on function public.assembly_directory_activity_v2(integer,integer,text,text) to authenticated;
