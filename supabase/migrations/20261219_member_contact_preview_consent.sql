alter table public.member_private add column show_contact_preview boolean not null default false;

create or replace function public.assembly_directory(page_offset integer default 0, page_size integer default 200)
returns table (id uuid, full_name text, bio text, skill_level text, avatar_path text,
  social_links text[], profile_color text, created_at timestamptz, age smallint,
  email_display text, phone_display text)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.full_name, p.bio, p.skill_level, p.avatar_path, p.social_links,
         p.profile_color, p.created_at, d.age,
         case when p.id = (select auth.uid()) then u.email::text
              when d.show_contact_preview then left(u.email,1)||'••••@••••'
              else null end,
         case when p.id = (select auth.uid()) then d.phone
              when d.show_contact_preview then '••••••••'||right(d.phone,2)
              else null end
  from public.member_profiles p
  join public.member_private d on d.user_id=p.id
  join auth.users u on u.id=p.id
  where (select auth.uid()) is not null
    and exists (select 1 from public.member_profiles own where own.id=(select auth.uid()))
  order by p.created_at desc,p.id desc
  offset greatest(page_offset,0) limit least(greatest(page_size,1),200);
$$;
