-- Moderation state is private. A ban takes effect in RLS immediately, including
-- for access tokens that were issued before Supabase Auth applies its ban.
create table public.member_moderation (
  user_id uuid primary key references auth.users(id) on delete cascade,
  banned_at timestamptz,
  muted_until timestamptz,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);
alter table public.member_moderation enable row level security;
revoke all on public.member_moderation from public, anon, authenticated;

create table public.member_moderation_audit (
  id bigint generated always as identity primary key,
  actor_id uuid not null references auth.users(id),
  target_id uuid not null references auth.users(id),
  action text not null check (action in ('ban', 'unban', 'mute', 'unmute', 'edit')),
  reason text not null check (char_length(trim(reason)) between 3 and 240),
  created_at timestamptz not null default now()
);
create index member_moderation_audit_created_idx on public.member_moderation_audit(created_at desc);
alter table public.member_moderation_audit enable row level security;
revoke all on public.member_moderation_audit from public, anon, authenticated;

create schema if not exists app_private;
revoke all on schema app_private from public, anon, authenticated;
grant usage on schema app_private to authenticated;

create function app_private.member_allowed(member_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select member_id is not null and not exists (
    select 1 from public.member_moderation m
    where m.user_id = member_id and m.banned_at is not null
  );
$$;
revoke all on function app_private.member_allowed(uuid) from public, anon, authenticated;
grant execute on function app_private.member_allowed(uuid) to authenticated;

create function app_private.member_can_chat(member_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select app_private.member_allowed(member_id) and not exists (
    select 1 from public.member_moderation m
    where m.user_id = member_id and m.muted_until > now()
  );
$$;
revoke all on function app_private.member_can_chat(uuid) from public, anon, authenticated;
grant execute on function app_private.member_can_chat(uuid) to authenticated;

create policy "Banned members cannot access profiles" on public.member_profiles
  as restrictive for all to authenticated
  using ((select app_private.member_allowed((select auth.uid()))))
  with check ((select app_private.member_allowed((select auth.uid()))));
create policy "Banned members cannot access private details" on public.member_private
  as restrictive for all to authenticated
  using ((select app_private.member_allowed((select auth.uid()))))
  with check ((select app_private.member_allowed((select auth.uid()))));
create policy "Banned members cannot access admin badges" on public.member_admins
  as restrictive for all to authenticated
  using ((select app_private.member_allowed((select auth.uid()))));
create policy "Banned members cannot access referrals" on public.member_referrals
  as restrictive for all to authenticated
  using ((select app_private.member_allowed((select auth.uid()))));
create policy "Banned members cannot access team requests" on public.team_requests
  as restrictive for all to authenticated
  using ((select app_private.member_allowed((select auth.uid()))))
  with check ((select app_private.member_allowed((select auth.uid()))));
create policy "Banned members cannot access chat" on public.assembly_messages
  as restrictive for all to authenticated
  using ((select app_private.member_allowed((select auth.uid()))))
  with check ((select app_private.member_allowed((select auth.uid()))));
create policy "Banned members cannot access uploads" on storage.objects
  as restrictive for all to authenticated
  using ((select app_private.member_allowed((select auth.uid()))))
  with check ((select app_private.member_allowed((select auth.uid()))));

create function public.my_access_status()
returns table (banned boolean, muted_until timestamptz)
language sql stable security definer set search_path = ''
as $$
  select m.banned_at is not null, m.muted_until
  from (select auth.uid() as id) caller
  left join public.member_moderation m on m.user_id = caller.id
  where caller.id is not null;
$$;
revoke all on function public.my_access_status() from public, anon, authenticated;
grant execute on function public.my_access_status() to authenticated;

create function public.admin_moderation_status()
returns table (user_id uuid, banned_at timestamptz, muted_until timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.member_admins a
    where a.user_id = (select auth.uid())
      and app_private.member_allowed(a.user_id)
  ) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  return query select m.user_id, m.banned_at, m.muted_until
    from public.member_moderation m;
end;
$$;
revoke all on function public.admin_moderation_status() from public, anon, authenticated;
grant execute on function public.admin_moderation_status() to authenticated;

-- Only the trusted server function uses these writes. An authenticated browser
-- cannot execute either RPC, even if it knows the function name and arguments.
create function public.admin_apply_moderation(
  actor_id uuid, target_id uuid, action_name text, action_reason text,
  mute_until timestamptz default null
)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if actor_id is null or target_id is null or actor_id = target_id
    or not exists (select 1 from public.member_admins where user_id = actor_id)
    or not app_private.member_allowed(actor_id)
    or exists (select 1 from public.member_admins where user_id = target_id)
    or not exists (select 1 from public.member_profiles where id = target_id)
    or action_name not in ('ban', 'unban', 'mute', 'unmute')
    or char_length(btrim(action_reason)) not between 3 and 240
    or (action_name = 'mute' and (mute_until is null or mute_until <= now() or mute_until > now() + interval '30 days'))
  then raise exception 'Moderation action denied' using errcode = '42501'; end if;

  insert into public.member_moderation(user_id, banned_at, muted_until, updated_at, updated_by)
  values (
    target_id,
    case when action_name = 'ban' then now() else null end,
    case when action_name = 'mute' then mute_until else null end,
    now(), actor_id
  )
  on conflict (user_id) do update set
    banned_at = case when action_name = 'ban' then now()
      when action_name = 'unban' then null else public.member_moderation.banned_at end,
    muted_until = case when action_name = 'mute' then mute_until
      when action_name = 'unmute' then null else public.member_moderation.muted_until end,
    updated_at = now(), updated_by = actor_id;

  insert into public.member_moderation_audit(actor_id,target_id,action,reason)
  values (actor_id,target_id,action_name,btrim(action_reason));
end;
$$;
revoke all on function public.admin_apply_moderation(uuid,uuid,text,text,timestamptz) from public, anon, authenticated;
grant execute on function public.admin_apply_moderation(uuid,uuid,text,text,timestamptz) to service_role;

create function public.admin_edit_member(
  actor_id uuid, target_id uuid, action_reason text,
  new_full_name text, new_age smallint, new_phone text,
  new_bio text, new_skill_level text, new_profile_color text
)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if actor_id is null or target_id is null or actor_id = target_id
    or not exists (select 1 from public.member_admins where user_id = actor_id)
    or not app_private.member_allowed(actor_id)
    or exists (select 1 from public.member_admins where user_id = target_id)
    or not exists (select 1 from public.member_profiles where id = target_id)
    or char_length(btrim(action_reason)) not between 3 and 240
  then raise exception 'Edit denied' using errcode = '42501'; end if;

  update public.member_profiles set
    full_name = btrim(new_full_name), bio = btrim(new_bio),
    skill_level = new_skill_level, profile_color = new_profile_color,
    updated_at = now()
  where id = target_id;
  update public.member_private set
    age = new_age, phone = new_phone, updated_at = now()
  where user_id = target_id;
  if not found then raise exception 'Member details are incomplete'; end if;
  insert into public.member_moderation_audit(actor_id,target_id,action,reason)
  values (actor_id,target_id,'edit',btrim(action_reason));
end;
$$;
revoke all on function public.admin_edit_member(uuid,uuid,text,text,smallint,text,text,text,text) from public, anon, authenticated;
grant execute on function public.admin_edit_member(uuid,uuid,text,text,smallint,text,text,text,text) to service_role;

-- This definer RPC previously bypassed RLS for any signed-in account.
-- Keep its contact masking, while denying banned callers and omitting banned members.
create or replace function public.assembly_directory(page_offset integer default 0, page_size integer default 200)
returns table (id uuid, full_name text, bio text, skill_level text, avatar_path text,
  social_links text[], profile_color text, created_at timestamptz, age smallint,
  email_display text, phone_display text, is_admin boolean, referrer_name text,
  referral_count bigint, referral_joined_at timestamptz, referred_members jsonb)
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
      where child_rel.referrer_id=p.id and app_private.member_allowed(child_profile.id)),'[]'::jsonb)
  from public.member_profiles p
  join public.member_private d on d.user_id=p.id
  join auth.users u on u.id=p.id
  left join public.member_referrals rel on rel.referred_id=p.id
  left join public.member_profiles parent on parent.id=rel.referrer_id
  where app_private.member_allowed((select auth.uid()))
    and exists(select 1 from public.member_profiles own where own.id=(select auth.uid()))
    and app_private.member_allowed(p.id)
  order by p.created_at desc,p.id desc
  offset greatest(page_offset,0) limit least(greatest(page_size,1),200);
$$;
revoke all on function public.assembly_directory(integer,integer) from public, anon, authenticated;
grant execute on function public.assembly_directory(integer,integer) to authenticated;

-- Enforce a mute in the database, so direct REST requests cannot bypass the UI.
create or replace function public.enforce_assembly_message()
returns trigger language plpgsql security invoker set search_path = ''
as $$
declare member_id uuid := (select auth.uid());
begin
  if member_id is null or new.author_id is distinct from member_id then
    raise exception 'Sign in to chat';
  end if;
  if not app_private.member_can_chat(member_id) then
    raise exception 'Chat is unavailable for this account';
  end if;
  new.body := pg_catalog.btrim(new.body);
  new.created_at := pg_catalog.now();
  if new.body is null or pg_catalog.char_length(new.body) < 1 or pg_catalog.char_length(new.body) > 500 then
    raise exception 'Message must be between 1 and 500 characters';
  end if;
  if not exists (select 1 from public.member_profiles where id = member_id) then
    raise exception 'Complete your profile before chatting';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(member_id::text));
  if exists (
    select 1 from public.assembly_messages
    where author_id = member_id and created_at > pg_catalog.now() - interval '4 seconds'
  ) then raise exception 'Wait 4 seconds before sending another message'; end if;
  return new;
end;
$$;
