-- Admin accounts cannot be targets of another admin's moderation actions.
create or replace function public.admin_apply_moderation(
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

create or replace function public.admin_edit_member(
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
