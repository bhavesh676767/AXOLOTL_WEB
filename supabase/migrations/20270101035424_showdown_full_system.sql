-- Showdown extension. This migration only adds schema and tightens access;
-- it does not modify participant, game, or vote records.
alter table public.showdown_schedule add column results_published_at timestamptz;

alter table public.game_submissions
  add column short_description text not null default '',
  add column instructions text not null default '',
  add column categories text[] not null default '{}',
  add column tags text[] not null default '{}',
  add column platforms text[] not null default '{}',
  add column screenshots text[] not null default '{}',
  add column moderation_status text not null default 'active'
    check (moderation_status in ('active','disqualified')),
  add column moderation_reason text,
  add column moderated_at timestamptz;

create table public.showdown_media (
  path text primary key,
  owner_id uuid not null references public.member_profiles(id) on delete cascade,
  kind text not null check (kind in ('cover','screenshot')),
  byte_size integer not null check (byte_size between 1 and 2097152),
  width integer not null check (width between 1 and 8000),
  height integer not null check (height between 1 and 8000),
  created_at timestamptz not null default now(),
  check (path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.webp$')
);
create index showdown_media_owner_idx on public.showdown_media(owner_id, created_at desc);
alter table public.showdown_media enable row level security;
revoke all on public.showdown_media from public, anon, authenticated;
grant select, insert, delete on public.showdown_media to service_role;

create table public.showdown_drafts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.member_profiles(id) on delete cascade,
  team_id uuid references public.jam_teams(id) on delete cascade,
  title text not null default '',
  short_description text not null default '',
  description text not null default '',
  instructions text not null default '',
  itch_url text not null default '',
  github_url text not null default '',
  banner_path text,
  screenshots text[] not null default '{}',
  categories text[] not null default '{}',
  tags text[] not null default '{}',
  platforms text[] not null default '{}',
  updated_at timestamptz not null default now(),
  updated_by uuid not null references public.member_profiles(id)
);
create unique index showdown_drafts_team_unique on public.showdown_drafts(team_id) where team_id is not null;
create unique index showdown_drafts_solo_unique on public.showdown_drafts(owner_id) where team_id is null;
alter table public.showdown_drafts enable row level security;
revoke all on public.showdown_drafts from public, anon, authenticated;

create table public.showdown_reports (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.game_submissions(id) on delete cascade,
  reporter_id uuid not null references public.member_profiles(id) on delete cascade,
  reason text not null check (char_length(trim(reason)) between 10 and 500),
  status text not null default 'open' check (status in ('open','resolved','dismissed')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.member_admins(user_id),
  resolution text,
  unique(game_id, reporter_id)
);
create index showdown_reports_status_idx on public.showdown_reports(status, created_at);
alter table public.showdown_reports enable row level security;
revoke all on public.showdown_reports from public, anon, authenticated;

create table public.showdown_admin_audit (
  id bigint generated always as identity primary key,
  actor_id uuid not null references public.member_admins(user_id),
  action text not null,
  target_id uuid,
  reason text not null,
  before_state jsonb,
  after_state jsonb,
  created_at timestamptz not null default now()
);
create index showdown_admin_audit_created_idx on public.showdown_admin_audit(created_at desc);
alter table public.showdown_admin_audit enable row level security;
revoke all on public.showdown_admin_audit from public, anon, authenticated;

-- Media is publicly viewable by opaque path, never enumerable. Uploads only
-- go through the signature-checking Edge Function using its service role.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('showdown-media','showdown-media',true,2097152,array['image/webp'])
on conflict(id) do nothing;
drop policy if exists "Confirmed members upload own game banners" on storage.objects;
drop policy if exists "Members may remove own game banners" on storage.objects;

-- The old five-field RPC cannot create entries that meet the new schema.
revoke all on function public.save_showdown_game(text,text,text,text,text) from public, anon, authenticated;

create function app_private.showdown_clean_array(p_value jsonb, p_max_items integer, p_max_chars integer)
returns text[] language plpgsql immutable set search_path = '' as $$
declare result text[];
begin
  if p_value is null then return '{}'::text[]; end if;
  if jsonb_typeof(p_value) <> 'array' or jsonb_array_length(p_value) > p_max_items then
    raise exception 'Invalid list';
  end if;
  select coalesce(array_agg(lower(trim(value)) order by ordinal), '{}'::text[]) into result
  from jsonb_array_elements_text(p_value) with ordinality as items(value, ordinal);
  if exists(select 1 from unnest(result) as item where char_length(item) not between 1 and p_max_chars
    or item !~ '^[a-z0-9][a-z0-9 -]*$')
    or (select count(distinct item) from unnest(result) as item) <> cardinality(result) then
    raise exception 'Invalid list';
  end if;
  return result;
end;
$$;
revoke all on function app_private.showdown_clean_array(jsonb,integer,integer) from public, anon, authenticated;

create function app_private.showdown_paths(p_value jsonb)
returns text[] language plpgsql immutable set search_path = '' as $$
declare result text[];
begin
  if p_value is null then return '{}'::text[]; end if;
  if jsonb_typeof(p_value) <> 'array' or jsonb_array_length(p_value) > 4 then raise exception 'Invalid screenshots'; end if;
  select coalesce(array_agg(value order by ordinal),'{}'::text[]) into result
  from jsonb_array_elements_text(p_value) with ordinality as items(value,ordinal);
  if exists(select 1 from unnest(result) as path where path !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.webp$')
    or (select count(distinct path) from unnest(result) as path) <> cardinality(result) then
    raise exception 'Invalid screenshots';
  end if;
  return result;
end;
$$;
revoke all on function app_private.showdown_paths(jsonb) from public, anon, authenticated;

create function app_private.showdown_media_ok(p_path text, p_kind text, p_actor uuid, p_team uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_path is not null and exists (
    select 1 from public.showdown_media m where m.path = p_path and m.kind = p_kind
      and (m.owner_id = p_actor or (p_team is not null and exists(
        select 1 from public.jam_team_members tm where tm.team_id = p_team and tm.user_id = m.owner_id)))
      and exists(select 1 from storage.objects o where o.bucket_id = 'showdown-media' and o.name = m.path)
  );
$$;
revoke all on function app_private.showdown_media_ok(text,text,uuid,uuid) from public, anon, authenticated;

create function public.showdown_media_upload_allowed()
returns boolean language sql stable security definer set search_path = '' as $$
  select app_private.showdown_eligible((select auth.uid()))
    and public.showdown_phase() = 'submissions'
    and (select count(*) from public.showdown_media where owner_id = (select auth.uid())) < 60;
$$;
revoke all on function public.showdown_media_upload_allowed() from public, anon;
grant execute on function public.showdown_media_upload_allowed() to authenticated;

create function public.save_showdown_draft(p_entry jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare actor uuid := (select auth.uid()); my_team uuid; current_draft public.showdown_drafts%rowtype;
declare v_title text := trim(coalesce(p_entry->>'title',''));
declare v_short text := trim(coalesce(p_entry->>'short_description',''));
declare v_description text := trim(coalesce(p_entry->>'description',''));
declare v_instructions text := trim(coalesce(p_entry->>'instructions',''));
declare v_itch text := trim(coalesce(p_entry->>'itch_url',''));
declare v_github text := trim(coalesce(p_entry->>'github_url',''));
declare v_cover text := nullif(trim(coalesce(p_entry->>'banner_path','')),'');
declare v_screens text[]; v_categories text[]; v_tags text[]; v_platforms text[];
begin
  if not app_private.showdown_eligible(actor) or public.showdown_phase() <> 'submissions' then
    raise exception 'Drafts are unavailable' using errcode = '42501';
  end if;
  if p_entry is null or jsonb_typeof(p_entry) <> 'object'
    or char_length(v_title) > 100 or char_length(v_short) > 240
    or char_length(v_description) > 2000 or char_length(v_instructions) > 2000
    or char_length(v_itch) > 500 or char_length(v_github) > 500 then
    raise exception 'Draft details are too long';
  end if;
  v_screens := app_private.showdown_paths(p_entry->'screenshots');
  v_categories := app_private.showdown_clean_array(p_entry->'categories',3,24);
  v_tags := app_private.showdown_clean_array(p_entry->'tags',8,24);
  v_platforms := app_private.showdown_clean_array(p_entry->'platforms',5,20);
  if v_cover is not null and not app_private.showdown_media_ok(v_cover,'cover',actor,
    (select team_id from public.jam_team_members where user_id = actor)) then
    raise exception 'Invalid cover image';
  end if;
  if exists(select 1 from unnest(v_screens) path where not app_private.showdown_media_ok(path,'screenshot',actor,
    (select team_id from public.jam_team_members where user_id = actor))) then
    raise exception 'Invalid screenshot';
  end if;
  select team_id into my_team from public.jam_team_members where user_id = actor;
  perform pg_advisory_xact_lock(hashtextextended(coalesce(my_team,actor)::text, 0));
  select * into current_draft from public.showdown_drafts
    where (my_team is not null and team_id = my_team)
      or (my_team is null and team_id is null and owner_id = actor) for update;
  if found then
    update public.showdown_drafts set title=v_title,short_description=v_short,description=v_description,
      instructions=v_instructions,itch_url=v_itch,github_url=v_github,banner_path=v_cover,
      screenshots=v_screens,categories=v_categories,tags=v_tags,platforms=v_platforms,
      updated_at=now(),updated_by=actor where id=current_draft.id;
    return jsonb_build_object('id',current_draft.id,'saved_at',now());
  end if;
  insert into public.showdown_drafts(owner_id,team_id,title,short_description,description,
    instructions,itch_url,github_url,banner_path,screenshots,categories,tags,platforms,updated_by)
    values(actor,my_team,v_title,v_short,v_description,v_instructions,v_itch,v_github,v_cover,
      v_screens,v_categories,v_tags,v_platforms,actor) returning * into current_draft;
  return jsonb_build_object('id',current_draft.id,'saved_at',current_draft.updated_at);
end;
$$;
revoke all on function public.save_showdown_draft(jsonb) from public, anon;
grant execute on function public.save_showdown_draft(jsonb) to authenticated;

create function public.submit_showdown_game(p_entry jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare actor uuid := (select auth.uid()); my_team uuid; current_game public.game_submissions%rowtype;
declare v_title text := trim(coalesce(p_entry->>'title',''));
declare v_short text := trim(coalesce(p_entry->>'short_description',''));
declare v_description text := trim(coalesce(p_entry->>'description',''));
declare v_instructions text := trim(coalesce(p_entry->>'instructions',''));
declare v_itch text := trim(coalesce(p_entry->>'itch_url',''));
declare v_github text := trim(coalesce(p_entry->>'github_url',''));
declare v_cover text := trim(coalesce(p_entry->>'banner_path',''));
declare v_screens text[]; v_categories text[]; v_tags text[]; v_platforms text[];
begin
  if not app_private.showdown_eligible(actor) or public.showdown_phase() <> 'submissions' then
    raise exception 'Submissions are closed or your place is not confirmed' using errcode = '42501';
  end if;
  if p_entry is null or jsonb_typeof(p_entry) <> 'object'
    or char_length(v_title) not between 2 and 100
    or char_length(v_short) not between 10 and 240
    or char_length(v_description) not between 20 and 2000
    or char_length(v_instructions) not between 10 and 2000
    or char_length(v_itch) > 500 or char_length(v_github) > 500
    or v_itch !~* '^https://([a-z0-9-]+\.)*itch\.io(/[a-z0-9._~/%?=&+#-]*)?$'
    or v_github !~* '^https://(www\.)?github\.com/[a-z0-9_.-]+/[a-z0-9_.-]+/?$'
    then raise exception 'Check the required game details';
  end if;
  v_screens := app_private.showdown_paths(p_entry->'screenshots');
  v_categories := app_private.showdown_clean_array(p_entry->'categories',3,24);
  v_tags := app_private.showdown_clean_array(p_entry->'tags',8,24);
  v_platforms := app_private.showdown_clean_array(p_entry->'platforms',5,20);
  if cardinality(v_screens) < 1 or cardinality(v_categories) < 1 or cardinality(v_platforms) < 1
    or exists(select 1 from unnest(v_categories) item where item not in
      ('action','adventure','arcade','experimental','narrative','puzzle','simulation','strategy','other'))
    or exists(select 1 from unnest(v_platforms) item where item not in
      ('browser','windows','macos','linux','android','ios','other')) then
    raise exception 'Choose a category and platform';
  end if;
  select team_id into my_team from public.jam_team_members where user_id = actor;
  if not app_private.showdown_media_ok(v_cover,'cover',actor,my_team)
    or exists(select 1 from unnest(v_screens) path where not app_private.showdown_media_ok(path,'screenshot',actor,my_team)) then
    raise exception 'Cover or screenshot is not a verified Showdown image';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(coalesce(my_team,actor)::text,0));
  select * into current_game from public.game_submissions
    where (my_team is not null and team_id = my_team)
      or (my_team is null and team_id is null and submitter_id = actor) for update;
  if found and current_game.moderation_status <> 'active' then
    raise exception 'This game is under review';
  end if;
  if found then
    update public.game_submissions set title=v_title,short_description=v_short,
      description=v_description,instructions=v_instructions,itch_url=v_itch,
      github_url=v_github,banner_path=v_cover,screenshots=v_screens,categories=v_categories,
      tags=v_tags,platforms=v_platforms,updated_at=now(),updated_by=actor
      where id=current_game.id returning * into current_game;
  else
    insert into public.game_submissions(team_id,submitter_id,title,short_description,
      description,instructions,itch_url,github_url,banner_path,screenshots,categories,
      tags,platforms,updated_by)
      values(my_team,actor,v_title,v_short,v_description,v_instructions,v_itch,v_github,
        v_cover,v_screens,v_categories,v_tags,v_platforms,actor)
      returning * into current_game;
  end if;
  delete from public.showdown_drafts where (my_team is not null and team_id = my_team)
    or (my_team is null and team_id is null and owner_id = actor);
  return jsonb_build_object('id',current_game.id,'submitted_at',current_game.created_at,
    'updated_at',current_game.updated_at,'status','submitted');
end;
$$;
revoke all on function public.submit_showdown_game(jsonb) from public, anon;
grant execute on function public.submit_showdown_game(jsonb) to authenticated;

-- Replays for the same choice are safe. A different choice is immutable.
create or replace function public.cast_showdown_vote(p_game_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare actor uuid := (select auth.uid()); existing uuid; game public.game_submissions%rowtype;
begin
  if actor is null then raise exception 'Sign in to vote' using errcode = '42501'; end if;
  select game_id into existing from public.showdown_votes where voter_id = actor;
  if existing is not null then
    if existing = p_game_id then return; end if;
    raise exception 'Your vote is final';
  end if;
  if not app_private.showdown_eligible(actor) or public.showdown_phase() <> 'voting' then
    raise exception 'Voting is not open for this account' using errcode = '42501';
  end if;
  select * into game from public.game_submissions where id = p_game_id and moderation_status = 'active';
  if not found then raise exception 'Game not available'; end if;
  if game.submitter_id = actor or (game.team_id is not null and exists(
    select 1 from public.jam_team_members where team_id = game.team_id and user_id = actor)) then
    raise exception 'You cannot vote for your own game or team';
  end if;
  insert into public.showdown_votes(voter_id,game_id) values(actor,p_game_id) on conflict(voter_id) do nothing;
  select game_id into existing from public.showdown_votes where voter_id = actor;
  if existing is distinct from p_game_id then raise exception 'Your vote is final'; end if;
end;
$$;

revoke all on public.showdown_votes, public.game_submissions, public.jam_teams,
  public.jam_team_members, public.showdown_schedule from public, anon, authenticated;

create function public.assembly_team_directory()
returns table(user_id uuid, team_name text) language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or not app_private.member_allowed((select auth.uid())) then return; end if;
  return query select m.user_id,t.name from public.jam_team_members m
    join public.jam_teams t on t.id=m.team_id
    join public.member_profiles p on p.id=m.user_id
    where app_private.member_allowed(p.id);
end;
$$;
revoke all on function public.assembly_team_directory() from public, anon;
grant execute on function public.assembly_team_directory() to authenticated;

create or replace function public.showdown_results()
returns table(game_id uuid, votes bigint) language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or not app_private.member_allowed((select auth.uid()))
    or not exists(select 1 from public.showdown_schedule where results_published_at is not null) then return; end if;
  return query select s.id,count(v.voter_id) from public.game_submissions s
    left join public.showdown_votes v on v.game_id=s.id
    where s.moderation_status='active' group by s.id;
end;
$$;

create function public.showdown_snapshot(p_offset integer default 0, p_page_size integer default 24,
  p_search text default '', p_category text default '', p_platform text default '')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare actor uuid := (select auth.uid()); my_team uuid; published boolean; result jsonb;
begin
  if actor is null or not app_private.member_allowed(actor) then
    raise exception 'Sign in to see Showdown' using errcode='42501';
  end if;
  if char_length(coalesce(p_search,'')) > 80 or p_offset < 0 or p_page_size not between 1 and 48 then
    raise exception 'Invalid list request';
  end if;
  select team_id into my_team from public.jam_team_members where user_id=actor;
  select results_published_at is not null into published from public.showdown_schedule where id;
  select jsonb_build_object(
    'schedule', (select jsonb_build_object('submissions_start_at',submissions_start_at,
      'submissions_end_at',submissions_end_at,'voting_start_at',voting_start_at,
      'voting_end_at',voting_end_at,'results_published_at',results_published_at)
      from public.showdown_schedule where id),
    'eligible',app_private.showdown_eligible(actor),
    'my_team',(select jsonb_build_object('id',t.id,'name',t.name,'members',coalesce((
      select jsonb_agg(jsonb_build_object('id',m.user_id,'name',p.full_name) order by m.joined_at)
      from public.jam_team_members m join public.member_profiles p on p.id=m.user_id
      where m.team_id=t.id),'[]'::jsonb)) from public.jam_teams t where t.id=my_team),
    'my_draft',(select jsonb_build_object('title',d.title,'short_description',d.short_description,
      'description',d.description,'instructions',d.instructions,'itch_url',d.itch_url,
      'github_url',d.github_url,'banner_path',d.banner_path,'screenshots',d.screenshots,
      'categories',d.categories,'tags',d.tags,'platforms',d.platforms,'updated_at',d.updated_at,
      'updated_by_name',(select full_name from public.member_profiles where id=d.updated_by))
      from public.showdown_drafts d where app_private.showdown_eligible(actor)
        and ((my_team is not null and d.team_id=my_team)
        or (my_team is null and d.team_id is null and d.owner_id=actor))),
    'my_game',(select jsonb_build_object('id',g.id,'title',g.title,'short_description',g.short_description,
      'description',g.description,'instructions',g.instructions,'itch_url',g.itch_url,
      'github_url',g.github_url,'banner_path',g.banner_path,'screenshots',g.screenshots,
      'categories',g.categories,'tags',g.tags,'platforms',g.platforms,
      'moderation_status',g.moderation_status,'moderation_reason',g.moderation_reason,
      'created_at',g.created_at,'updated_at',g.updated_at,
      'updated_by_name',(select full_name from public.member_profiles where id=g.updated_by))
      from public.game_submissions g where (my_team is not null and g.team_id=my_team)
        or (my_team is null and g.team_id is null and g.submitter_id=actor)),
    'my_vote',(select game_id from public.showdown_votes where voter_id=actor),
    'results_published',published,
    'total',(select count(*) from public.game_submissions g where g.moderation_status='active'
      and (coalesce(p_search,'')='' or g.title ilike '%'||p_search||'%' or g.short_description ilike '%'||p_search||'%')
      and (coalesce(p_category,'')='' or p_category=any(g.categories))
      and (coalesce(p_platform,'')='' or p_platform=any(g.platforms))),
    'games',coalesce((select jsonb_agg(to_jsonb(listed) order by listed.created_at,listed.id)
      from (select g.id,g.title,g.short_description,g.description,g.instructions,g.itch_url,g.github_url,
        g.banner_path,g.screenshots,g.categories,g.tags,g.platforms,g.created_at,g.team_id,
        t.name as team_name,g.submitter_id,p.full_name as submitted_by,
        coalesce((select jsonb_agg(pm.full_name order by tm.joined_at)
          from public.jam_team_members tm join public.member_profiles pm on pm.id=tm.user_id
          where tm.team_id=g.team_id),jsonb_build_array(p.full_name)) as contributors,
        case when published then (select count(*) from public.showdown_votes v where v.game_id=g.id) else null end as votes
      from public.game_submissions g join public.member_profiles p on p.id=g.submitter_id
      left join public.jam_teams t on t.id=g.team_id
      where g.moderation_status='active'
        and (coalesce(p_search,'')='' or g.title ilike '%'||p_search||'%' or g.short_description ilike '%'||p_search||'%')
        and (coalesce(p_category,'')='' or p_category=any(g.categories))
        and (coalesce(p_platform,'')='' or p_platform=any(g.platforms))
      order by g.created_at,g.id offset p_offset limit p_page_size) listed),'[]'::jsonb)
  ) into result;
  return result;
end;
$$;
revoke all on function public.showdown_snapshot(integer,integer,text,text,text) from public, anon;
grant execute on function public.showdown_snapshot(integer,integer,text,text,text) to authenticated;

create function public.report_showdown_game(p_game_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare actor uuid := (select auth.uid());
begin
  if not app_private.showdown_eligible(actor) then raise exception 'Registration confirmation required' using errcode='42501'; end if;
  if char_length(trim(coalesce(p_reason,''))) not between 10 and 500 then raise exception 'Give a reason between 10 and 500 characters'; end if;
  if not exists(select 1 from public.game_submissions where id=p_game_id and moderation_status='active') then raise exception 'Game not available'; end if;
  if (select count(*) from public.showdown_reports where reporter_id=actor and created_at>now()-interval '1 day') >= 5 then
    raise exception 'Report limit reached for today';
  end if;
  insert into public.showdown_reports(game_id,reporter_id,reason) values(p_game_id,actor,trim(p_reason))
    on conflict(game_id,reporter_id) do nothing;
end;
$$;
revoke all on function public.report_showdown_game(uuid,text) from public,anon;
grant execute on function public.report_showdown_game(uuid,text) to authenticated;

create function public.showdown_admin_overview()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare actor uuid := (select auth.uid());
begin
  if actor is null or not app_private.member_allowed(actor)
    or not exists(select 1 from public.member_admins where user_id=actor) then
    raise exception 'Admin access required' using errcode='42501';
  end if;
  return jsonb_build_object(
    'games',coalesce((select jsonb_agg(jsonb_build_object('id',g.id,'title',g.title,
      'status',g.moderation_status,'reason',g.moderation_reason,'team_name',t.name,
      'submitted_by',p.full_name,'submitted_at',g.created_at,
      'votes',(select count(*) from public.showdown_votes v where v.game_id=g.id)) order by g.created_at)
      from public.game_submissions g join public.member_profiles p on p.id=g.submitter_id
      left join public.jam_teams t on t.id=g.team_id),'[]'::jsonb),
    'reports',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'game_id',r.game_id,
      'game_title',g.title,'reason',r.reason,'status',r.status,'created_at',r.created_at,
      'resolution',r.resolution) order by r.created_at desc)
      from public.showdown_reports r join public.game_submissions g on g.id=r.game_id),'[]'::jsonb),
    'audit',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'action',a.action,
      'target_id',a.target_id,'reason',a.reason,'actor_name',p.full_name,
      'created_at',a.created_at) order by a.created_at desc)
      from (select * from public.showdown_admin_audit order by created_at desc limit 100) a
      join public.member_profiles p on p.id=a.actor_id),'[]'::jsonb)
  );
end;
$$;
revoke all on function public.showdown_admin_overview() from public,anon;
grant execute on function public.showdown_admin_overview() to authenticated;

create function public.moderate_showdown(p_action text, p_target uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare actor uuid := (select auth.uid()); before_row jsonb; after_row jsonb;
begin
  if actor is null or not app_private.member_allowed(actor)
    or not exists(select 1 from public.member_admins where user_id=actor) then
    raise exception 'Admin access required' using errcode='42501';
  end if;
  if char_length(trim(coalesce(p_reason,''))) not between 10 and 500 then
    raise exception 'Document a reason between 10 and 500 characters';
  end if;
  if p_action in ('disqualify','reinstate') then
    select jsonb_build_object('status',moderation_status,'reason',moderation_reason)
      into before_row from public.game_submissions where id=p_target for update;
    if before_row is null then raise exception 'Game not found'; end if;
    update public.game_submissions set moderation_status=case when p_action='disqualify' then 'disqualified' else 'active' end,
      moderation_reason=case when p_action='disqualify' then trim(p_reason) else null end,
      moderated_at=now() where id=p_target;
    select jsonb_build_object('status',moderation_status,'reason',moderation_reason)
      into after_row from public.game_submissions where id=p_target;
  elsif p_action in ('resolve_report','dismiss_report') then
    select jsonb_build_object('status',status) into before_row
      from public.showdown_reports where id=p_target for update;
    if before_row is null then raise exception 'Report not found'; end if;
    update public.showdown_reports set status=case when p_action='resolve_report' then 'resolved' else 'dismissed' end,
      reviewed_at=now(),reviewed_by=actor,resolution=trim(p_reason) where id=p_target;
    select jsonb_build_object('status',status,'resolution',resolution) into after_row
      from public.showdown_reports where id=p_target;
  else raise exception 'Unknown action'; end if;
  insert into public.showdown_admin_audit(actor_id,action,target_id,reason,before_state,after_state)
    values(actor,p_action,p_target,trim(p_reason),before_row,after_row);
end;
$$;
revoke all on function public.moderate_showdown(text,uuid,text) from public,anon;
grant execute on function public.moderate_showdown(text,uuid,text) to authenticated;

create function public.publish_showdown_results(p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare actor uuid := (select auth.uid()); current_schedule public.showdown_schedule%rowtype;
begin
  if actor is null or not app_private.member_allowed(actor)
    or not exists(select 1 from public.member_admins where user_id=actor) then
    raise exception 'Admin access required' using errcode='42501';
  end if;
  if char_length(trim(coalesce(p_reason,''))) not between 10 and 500 then
    raise exception 'Document a reason between 10 and 500 characters';
  end if;
  select * into current_schedule from public.showdown_schedule where id for update;
  if current_schedule.results_published_at is not null then return; end if;
  if current_schedule.voting_end_at is null or current_schedule.voting_end_at > now() then
    raise exception 'Voting must end before results can be published';
  end if;
  update public.showdown_schedule set results_published_at=now(),updated_at=now(),updated_by=actor where id;
  insert into public.showdown_admin_audit(actor_id,action,reason,after_state)
    values(actor,'publish_results',trim(p_reason),jsonb_build_object('published_at',now()));
end;
$$;
revoke all on function public.publish_showdown_results(text) from public,anon;
grant execute on function public.publish_showdown_results(text) to authenticated;

revoke all on function public.set_showdown_schedule(timestamptz,timestamptz,timestamptz,timestamptz)
  from public,anon,authenticated;

create function public.manage_showdown_schedule(
  p_submissions_start_at timestamptz, p_submissions_end_at timestamptz,
  p_voting_start_at timestamptz, p_voting_end_at timestamptz, p_reason text
) returns void language plpgsql security definer set search_path = '' as $$
declare actor uuid := (select auth.uid()); old public.showdown_schedule%rowtype;
begin
  if actor is null or not app_private.member_allowed(actor)
    or not exists(select 1 from public.member_admins where user_id=actor) then
    raise exception 'Admin access required' using errcode='42501';
  end if;
  if char_length(trim(coalesce(p_reason,''))) not between 10 and 500 then
    raise exception 'Document a reason between 10 and 500 characters';
  end if;
  select * into old from public.showdown_schedule where id for update;
  if old.results_published_at is not null then raise exception 'Results are published; the schedule is locked'; end if;
  if p_submissions_end_at is not null and (p_submissions_start_at is null or p_submissions_end_at <= p_submissions_start_at)
    or p_voting_start_at is not null and (p_submissions_end_at is null or p_voting_start_at < p_submissions_end_at)
    or p_voting_end_at is not null and (p_voting_start_at is null or p_voting_end_at <= p_voting_start_at) then
    raise exception 'Check the Showdown dates';
  end if;
  if exists(select 1 from public.game_submissions)
    and p_submissions_start_at is distinct from old.submissions_start_at then
    raise exception 'Submission start is locked after the first game';
  end if;
  if (old.voting_start_at <= now() or exists(select 1 from public.showdown_votes))
    and (p_submissions_start_at is distinct from old.submissions_start_at
      or p_submissions_end_at is distinct from old.submissions_end_at
      or p_voting_start_at is distinct from old.voting_start_at) then
    raise exception 'Submission and voting start times are locked after voting begins';
  end if;
  update public.showdown_schedule set submissions_start_at=p_submissions_start_at,
    submissions_end_at=p_submissions_end_at,voting_start_at=p_voting_start_at,
    voting_end_at=p_voting_end_at,updated_at=now(),updated_by=actor where id;
  insert into public.showdown_admin_audit(actor_id,action,reason,before_state,after_state)
    values(actor,'schedule',trim(p_reason),
      jsonb_build_object('submissions_start_at',old.submissions_start_at,
        'submissions_end_at',old.submissions_end_at,'voting_start_at',old.voting_start_at,
        'voting_end_at',old.voting_end_at),
      jsonb_build_object('submissions_start_at',p_submissions_start_at,
        'submissions_end_at',p_submissions_end_at,'voting_start_at',p_voting_start_at,
        'voting_end_at',p_voting_end_at));
end;
$$;
revoke all on function public.manage_showdown_schedule(timestamptz,timestamptz,timestamptz,timestamptz,text)
  from public,anon;
grant execute on function public.manage_showdown_schedule(timestamptz,timestamptz,timestamptz,timestamptz,text)
  to authenticated;
