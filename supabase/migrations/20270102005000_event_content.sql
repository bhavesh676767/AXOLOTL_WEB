-- Drafts never pass through participant-facing RPCs. Publication is evaluated
-- against database time, so scheduled content appears even with no admin online.
create table public.event_prompt_state (
  id boolean primary key default true check (id),
  draft jsonb not null default '{"blocks":[]}'::jsonb,
  appearance jsonb not null default '{}'::jsonb,
  locked_title text not null default 'The prompt is on its way',
  revision integer not null default 0,
  published_version integer,
  publish_at timestamptz,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);
insert into public.event_prompt_state(id) values(true);
alter table public.event_prompt_state enable row level security;
revoke all on public.event_prompt_state from public,anon,authenticated;

create table public.event_prompt_versions (
  version integer generated always as identity primary key,
  document jsonb not null,
  appearance jsonb not null,
  created_at timestamptz not null default now(),
  created_by uuid not null references auth.users(id)
);
alter table public.event_prompt_versions enable row level security;
revoke all on public.event_prompt_versions from public,anon,authenticated;
alter table public.event_prompt_state add constraint event_prompt_published_fkey
  foreign key(published_version) references public.event_prompt_versions(version);

create table public.event_admin_audit (
  id bigint generated always as identity primary key,
  actor_id uuid not null references auth.users(id),
  action text not null,
  target text,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index event_admin_audit_time_idx on public.event_admin_audit(created_at desc);
alter table public.event_admin_audit enable row level security;
revoke all on public.event_admin_audit from public,anon,authenticated;

create table public.event_announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null,
  image_path text,
  link_url text,
  importance text not null default 'normal' check (importance in ('normal','important')),
  publish_at timestamptz,
  expires_at timestamptz,
  archived_at timestamptz,
  revision integer not null default 1,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (publish_at is null or expires_at is not null and
    expires_at > publish_at and expires_at <= publish_at + interval '7 days')
);
create index event_announcements_active_idx
  on public.event_announcements(publish_at, expires_at)
  where archived_at is null and publish_at is not null;
alter table public.event_announcements enable row level security;
revoke all on public.event_announcements from public,anon,authenticated;

create table public.event_announcement_reads (
  announcement_id uuid not null references public.event_announcements(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  read_at timestamptz,
  dismissed_at timestamptz,
  primary key(announcement_id,user_id)
);
alter table public.event_announcement_reads enable row level security;
revoke all on public.event_announcement_reads from public,anon,authenticated;

create table public.event_media (
  path text primary key,
  owner_id uuid not null references auth.users(id),
  visible_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.event_media enable row level security;
revoke all on public.event_media from public,anon,authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
  values('event-media','event-media',false,2097152,array['image/webp'])
  on conflict(id) do update set public=false,file_size_limit=2097152,allowed_mime_types=array['image/webp'];

create function app_private.event_is_admin(p_actor uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select p_actor is not null and app_private.member_allowed(p_actor)
    and exists(select 1 from public.member_admins where user_id=p_actor);
$$;
revoke all on function app_private.event_is_admin(uuid) from public,anon,authenticated;

create function app_private.event_media_allowed(p_path text,p_actor uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select app_private.event_is_admin(p_actor) or
    (app_private.member_allowed(p_actor) and exists(
      select 1 from public.event_media m where m.path=p_path) and (
      exists(select 1 from public.event_prompt_state s
        join public.event_prompt_versions v on v.version=s.published_version
        where s.publish_at<=now() and (v.appearance->>'cover_path'=p_path
          or v.appearance->>'background_path'=p_path
          or exists(select 1 from jsonb_array_elements(v.document->'blocks') b
            where b->>'type'='image' and b->>'path'=p_path)))
      or exists(select 1 from public.event_announcements a where a.image_path=p_path
        and a.publish_at<=now() and a.expires_at>now() and a.archived_at is null)));
$$;
revoke all on function app_private.event_media_allowed(text,uuid) from public,anon,authenticated;

create policy "Admins upload event media" on storage.objects for insert to authenticated
  with check(bucket_id='event-media' and app_private.event_is_admin((select auth.uid()))
    and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy "Published event media and admins can view" on storage.objects for select to authenticated
  using(bucket_id='event-media' and app_private.event_media_allowed(name,(select auth.uid())));

create function public.register_event_media(p_path text)
returns void language plpgsql security definer set search_path='' as $$
declare actor uuid := (select auth.uid());
begin
  if not app_private.event_is_admin(actor) then raise exception 'Admin access required' using errcode='42501'; end if;
  if p_path !~ ('^'||actor::text||'/[0-9a-f-]{36}[.]webp$')
    or not exists(select 1 from storage.objects where bucket_id='event-media' and name=p_path) then
    raise exception 'Valid uploaded event image required';
  end if;
  insert into public.event_media(path,owner_id) values(p_path,actor) on conflict do nothing;
end;
$$;
revoke all on function public.register_event_media(text) from public,anon,authenticated;
grant execute on function public.register_event_media(text) to authenticated;

create function app_private.event_validate_document(p_document jsonb)
returns boolean language sql immutable set search_path='' as $$
  select jsonb_typeof(p_document)='object'
    and jsonb_typeof(p_document->'blocks')='array'
    and jsonb_array_length(p_document->'blocks')<=80
    and length(p_document::text)<=50000
    and not exists(select 1 from jsonb_array_elements(p_document->'blocks') b
      where jsonb_typeof(b)<>'object'
        or b->>'type' not in ('heading','paragraph','bullets','numbers','checklist','divider','image','link','table')
        or length(coalesce(b->>'text',''))>4000
        or length(coalesce(b->>'url',''))>500
        or (b->>'type'='link' and coalesce(b->>'url','') !~* '^https://[^[:space:]<>]+$')
        or (b->>'type'='image' and coalesce(b->>'path','') !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}[.]webp$'));
$$;
revoke all on function app_private.event_validate_document(jsonb) from public,anon,authenticated;

create function public.event_public_snapshot()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid := (select auth.uid()); s public.event_prompt_state%rowtype;
begin
  if not app_private.member_allowed(actor) then raise exception 'Member access required' using errcode='42501'; end if;
  select * into s from public.event_prompt_state where id;
  return jsonb_build_object(
    'server_now',now(),'locked_title',s.locked_title,
    'reveal_at',s.publish_at,
    'prompt',case when s.published_version is not null and s.publish_at<=now()
      then (select jsonb_build_object('version',v.version,
        'title',v.document->>'title','subtitle',v.document->>'subtitle',
        'appearance',v.appearance,'published_at',s.publish_at)
        from public.event_prompt_versions v where v.version=s.published_version)
      else null end,
    'announcements',coalesce((select jsonb_agg(to_jsonb(x) order by x.publish_at desc)
      from (select a.id,a.title,a.description,a.image_path,a.link_url,a.importance,
        a.publish_at,a.expires_at,r.read_at,r.dismissed_at
        from public.event_announcements a
        left join public.event_announcement_reads r on r.announcement_id=a.id and r.user_id=actor
        where a.publish_at<=now() and a.expires_at>now() and a.archived_at is null
        order by a.publish_at desc limit 30) x),'[]'::jsonb)
  );
end;
$$;
revoke all on function public.event_public_snapshot() from public,anon,authenticated;
grant execute on function public.event_public_snapshot() to authenticated;

create function public.event_prompt_document()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid := (select auth.uid()); s public.event_prompt_state%rowtype;
begin
  if not app_private.member_allowed(actor) then raise exception 'Member access required' using errcode='42501'; end if;
  select * into s from public.event_prompt_state where id;
  if s.published_version is null or s.publish_at>now() then return null; end if;
  return (select jsonb_build_object('version',v.version,'document',v.document,
    'appearance',v.appearance,'published_at',s.publish_at)
    from public.event_prompt_versions v where v.version=s.published_version);
end;
$$;
revoke all on function public.event_prompt_document() from public,anon,authenticated;
grant execute on function public.event_prompt_document() to authenticated;

create function public.event_admin_state()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid := (select auth.uid());
begin
  if not app_private.event_is_admin(actor) then raise exception 'Admin access required' using errcode='42501'; end if;
  return jsonb_build_object(
    'prompt',(select to_jsonb(s) from public.event_prompt_state s where id),
    'versions',coalesce((select jsonb_agg(to_jsonb(v) order by v.version desc)
      from (select * from public.event_prompt_versions order by version desc limit 20) v),'[]'::jsonb),
    'announcements',coalesce((select jsonb_agg(to_jsonb(a) order by a.created_at desc)
      from (select * from public.event_announcements order by created_at desc limit 100) a),'[]'::jsonb),
    'audit',coalesce((select jsonb_agg(to_jsonb(a) order by a.created_at desc)
      from (select * from public.event_admin_audit order by created_at desc limit 100) a),'[]'::jsonb)
  );
end;
$$;
revoke all on function public.event_admin_state() from public,anon,authenticated;
grant execute on function public.event_admin_state() to authenticated;

create function public.save_event_prompt_draft(
  p_document jsonb,p_appearance jsonb,p_locked_title text,p_expected_revision integer
) returns integer language plpgsql security definer set search_path='' as $$
declare actor uuid := (select auth.uid()); new_revision integer;
begin
  if not app_private.event_is_admin(actor) then raise exception 'Admin access required' using errcode='42501'; end if;
  if not app_private.event_validate_document(p_document)
    or length(coalesce(p_document->>'title','')) not between 2 and 120
    or length(coalesce(p_document->>'subtitle',''))>240
    or jsonb_typeof(p_appearance)<>'object' or length(p_appearance::text)>3000
    or length(trim(coalesce(p_locked_title,''))) not between 2 and 100 then
    raise exception 'Invalid prompt document';
  end if;
  update public.event_prompt_state set draft=p_document,appearance=p_appearance,
    locked_title=trim(p_locked_title),revision=revision+1,updated_at=now(),updated_by=actor
    where id and revision=p_expected_revision returning revision into new_revision;
  if new_revision is null then raise exception 'Prompt changed in another session. Reload before saving.'; end if;
  insert into public.event_admin_audit(actor_id,action,detail)
    values(actor,'prompt_draft_saved',jsonb_build_object('revision',new_revision));
  return new_revision;
end;
$$;
revoke all on function public.save_event_prompt_draft(jsonb,jsonb,text,integer) from public,anon,authenticated;
grant execute on function public.save_event_prompt_draft(jsonb,jsonb,text,integer) to authenticated;

create function public.manage_event_prompt(p_action text,p_publish_at timestamptz default null)
returns integer language plpgsql security definer set search_path='' as $$
declare actor uuid := (select auth.uid()); state public.event_prompt_state%rowtype; new_version integer;
begin
  if not app_private.event_is_admin(actor) then raise exception 'Admin access required' using errcode='42501'; end if;
  select * into state from public.event_prompt_state where id for update;
  if p_action in ('publish','schedule') then
    if not app_private.event_validate_document(state.draft)
      or length(coalesce(state.draft->>'title',''))<2 then raise exception 'Save a valid draft first'; end if;
    if p_action='schedule' and (p_publish_at is null or p_publish_at<=now()) then
      raise exception 'Choose a future publication time'; end if;
    if exists(select 1 from jsonb_array_elements(state.draft->'blocks') b
      where b->>'type'='image' and not exists(select 1 from public.event_media where path=b->>'path'))
      or exists(select 1 from (values(state.appearance->>'cover_path'),
        (state.appearance->>'background_path')) images(path)
        where nullif(images.path,'') is not null
          and not exists(select 1 from public.event_media where path=images.path)) then
      raise exception 'Upload all prompt images first';
    end if;
    insert into public.event_prompt_versions(document,appearance,created_by)
      values(state.draft,state.appearance,actor) returning version into new_version;
    update public.event_prompt_state set published_version=new_version,
      publish_at=case when p_action='publish' then now() else p_publish_at end,
      revision=revision+1,updated_at=now(),updated_by=actor where id;
  elsif p_action in ('cancel','unpublish') then
    update public.event_prompt_state set published_version=null,publish_at=null,
      revision=revision+1,updated_at=now(),updated_by=actor where id;
  else raise exception 'Unknown prompt action'; end if;
  insert into public.event_admin_audit(actor_id,action,detail)
    values(actor,'prompt_'||p_action,jsonb_build_object('version',new_version,'publish_at',p_publish_at));
  return new_version;
end;
$$;
revoke all on function public.manage_event_prompt(text,timestamptz) from public,anon,authenticated;
grant execute on function public.manage_event_prompt(text,timestamptz) to authenticated;

create function public.manage_event_announcement(p_action text,p_id uuid,p_entry jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid := (select auth.uid()); result uuid; announced_at timestamptz;
declare expiry timestamptz; image text; link text;
begin
  if not app_private.event_is_admin(actor) then raise exception 'Admin access required' using errcode='42501'; end if;
  if p_action='archive' then
    update public.event_announcements set archived_at=now(),updated_at=now()
      where id=p_id returning id into result;
  elsif p_action in ('save','publish','schedule') then
    if length(trim(coalesce(p_entry->>'title',''))) not between 2 and 120
      or length(trim(coalesce(p_entry->>'description',''))) not between 2 and 2000
      or coalesce(p_entry->>'importance','normal') not in ('normal','important') then
      raise exception 'Invalid announcement';
    end if;
    image := nullif(p_entry->>'image_path','');
    link := nullif(p_entry->>'link_url','');
    if image is not null and not exists(select 1 from public.event_media where path=image) then
      raise exception 'Upload the announcement image first'; end if;
    if link is not null and link !~* '^https://[^[:space:]<>]+$' then raise exception 'Use a secure link'; end if;
    announced_at := case when p_action='publish' then now()
      when p_action='schedule' then (p_entry->>'publish_at')::timestamptz else null end;
    if p_action='schedule' and (announced_at is null or announced_at<=now()) then
      raise exception 'Choose a future announcement time'; end if;
    expiry := case when announced_at is null then null else
      least(announced_at+interval '7 days',
        coalesce((p_entry->>'expires_at')::timestamptz,announced_at+interval '7 days')) end;
    if expiry is not null and expiry<=announced_at then raise exception 'Expiry must follow publication'; end if;
    if p_id is null then
      insert into public.event_announcements(title,description,image_path,link_url,importance,
        publish_at,expires_at,created_by)
        values(trim(p_entry->>'title'),trim(p_entry->>'description'),image,link,
          coalesce(p_entry->>'importance','normal'),announced_at,expiry,actor)
        returning id into result;
    else
      update public.event_announcements set title=trim(p_entry->>'title'),
        description=trim(p_entry->>'description'),image_path=image,link_url=link,
        importance=coalesce(p_entry->>'importance','normal'),publish_at=announced_at,
        expires_at=expiry,archived_at=null,revision=revision+1,updated_at=now()
        where id=p_id returning id into result;
    end if;
  else raise exception 'Unknown announcement action'; end if;
  if result is null then raise exception 'Announcement not found'; end if;
  insert into public.event_admin_audit(actor_id,action,target,detail)
    values(actor,'announcement_'||p_action,result::text,jsonb_build_object('publish_at',announced_at));
  return result;
end;
$$;
revoke all on function public.manage_event_announcement(text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.manage_event_announcement(text,uuid,jsonb) to authenticated;

create function public.mark_event_announcements(p_ids uuid[],p_dismiss boolean default false)
returns void language plpgsql security definer set search_path='' as $$
declare actor uuid := (select auth.uid());
begin
  if not app_private.member_allowed(actor) then raise exception 'Member access required' using errcode='42501'; end if;
  if cardinality(p_ids)>30 then raise exception 'Too many announcements'; end if;
  insert into public.event_announcement_reads(announcement_id,user_id,read_at,dismissed_at)
    select a.id,actor,now(),case when p_dismiss then now() else null end
    from public.event_announcements a where a.id=any(p_ids)
      and a.publish_at<=now() and a.expires_at>now() and a.archived_at is null
    on conflict(announcement_id,user_id) do update
      set read_at=coalesce(public.event_announcement_reads.read_at,now()),
        dismissed_at=case when p_dismiss then now()
          else public.event_announcement_reads.dismissed_at end;
end;
$$;
revoke all on function public.mark_event_announcements(uuid[],boolean) from public,anon,authenticated;
grant execute on function public.mark_event_announcements(uuid[],boolean) to authenticated;
