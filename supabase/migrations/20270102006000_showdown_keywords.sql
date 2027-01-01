-- One canonical keyword per spelling. Only the submission RPC can associate one
-- with a game; no client receives direct table-write privileges.
create table public.showdown_keywords (
  id bigint generated always as identity primary key,
  name text not null,
  normalized text not null unique,
  created_at timestamptz not null default now()
);
create table public.showdown_game_keywords (
  game_id uuid not null references public.game_submissions(id) on delete cascade,
  keyword_id bigint not null references public.showdown_keywords(id),
  primary key(game_id,keyword_id)
);
create index showdown_game_keywords_filter_idx on public.showdown_game_keywords(keyword_id,game_id);
alter table public.showdown_keywords enable row level security;
alter table public.showdown_game_keywords enable row level security;
revoke all on public.showdown_keywords,public.showdown_game_keywords from public,anon,authenticated;

insert into public.showdown_keywords(name,normalized)
  select label,lower(label) from unnest(array['Puzzle','Horror','Platformer','Pixel Art','Strategy',
    'Story Rich','Adventure','Multiplayer','Exploration','Rhythm','Roguelike','Physics Based',
    'Arcade','Co-op','Simulation','Mystery','Comedy','Action','Narrative']) label
  on conflict(normalized) do nothing;

create function app_private.normalize_showdown_keywords(p_value jsonb,p_required boolean)
returns text[] language plpgsql immutable set search_path='' as $$
declare result text[]; item text;
begin
  if jsonb_typeof(p_value)<>'array' or jsonb_array_length(p_value)>8 then
    raise exception 'Choose up to eight keywords';
  end if;
  select coalesce(array_agg(lower(regexp_replace(trim(value),'[[:space:]]+',' ','g'))),'{}'::text[])
    into result from jsonb_array_elements_text(p_value) value;
  if p_required and cardinality(result)<3 then raise exception 'Choose at least three keywords'; end if;
  if (select count(distinct word) from unnest(result) word)<>cardinality(result) then
    raise exception 'Keywords must be unique';
  end if;
  foreach item in array result loop
    if length(item) not between 2 and 24
      or item !~ '^[[:alnum:]][[:alnum:] &+''-]*$'
      or item in ('game','fun','cool','new','other','best','good') then
      raise exception 'Use meaningful keywords between 2 and 24 characters';
    end if;
  end loop;
  return result;
end;
$$;
revoke all on function app_private.normalize_showdown_keywords(jsonb,boolean) from public,anon,authenticated;

create function public.save_showdown_keyword_draft(p_entry jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare words text[];
begin
  words := app_private.normalize_showdown_keywords(coalesce(p_entry->'keywords','[]'::jsonb),false);
  return public.save_showdown_draft(jsonb_set(
    jsonb_set(jsonb_set(p_entry,'{tags}',to_jsonb(words)),'{categories}','[]'::jsonb),
    '{platforms}','[]'::jsonb));
end;
$$;
revoke all on function public.save_showdown_keyword_draft(jsonb) from public,anon,authenticated;
grant execute on function public.save_showdown_keyword_draft(jsonb) to authenticated;

create function public.submit_showdown_keyword_game(p_entry jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid := (select auth.uid()); my_team uuid; current_game public.game_submissions%rowtype;
declare v_title text := trim(coalesce(p_entry->>'title',''));
declare v_short text := trim(coalesce(p_entry->>'short_description',''));
declare v_description text := trim(coalesce(p_entry->>'description',''));
declare v_instructions text := trim(coalesce(p_entry->>'instructions',''));
declare v_itch text := trim(coalesce(p_entry->>'itch_url',''));
declare v_github text := trim(coalesce(p_entry->>'github_url',''));
declare v_cover text := trim(coalesce(p_entry->>'banner_path',''));
declare v_screens text[]; v_words text[]; word text; word_id bigint;
begin
  if not app_private.showdown_eligible(actor) or public.showdown_phase()<>'submissions' then
    raise exception 'Submissions are closed or registration is unconfirmed' using errcode='42501';
  end if;
  if jsonb_typeof(p_entry)<>'object' or length(v_title) not between 2 and 100
    or length(v_short) not between 10 and 240
    or length(v_description) not between 20 and 2000
    or length(v_instructions)>2000
    or v_itch !~* '^https://([a-z0-9-]+[.])*itch[.]io(/[a-z0-9._~/%?=&+#-]*)?$'
    or v_github !~* '^https://(www[.])?github[.]com/[a-z0-9_.-]+/[a-z0-9_.-]+/?$'
    or length(v_itch)>500 or length(v_github)>500 then
    raise exception 'Check the required game details';
  end if;
  v_words := app_private.normalize_showdown_keywords(p_entry->'keywords',true);
  v_screens := app_private.showdown_paths(p_entry->'screenshots');
  select team_id into my_team from public.jam_team_members where user_id=actor;
  if not app_private.showdown_media_ok(v_cover,'cover',actor,my_team)
    or exists(select 1 from unnest(v_screens) path
      where not app_private.showdown_media_ok(path,'screenshot',actor,my_team)) then
    raise exception 'Cover or screenshot is not a verified Showdown image';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(coalesce(my_team,actor)::text,0));
  select * into current_game from public.game_submissions
    where (my_team is not null and team_id=my_team)
      or (my_team is null and team_id is null and submitter_id=actor) for update;
  if found and current_game.moderation_status<>'active' then raise exception 'This game is under review'; end if;
  if found then
    update public.game_submissions set title=v_title,short_description=v_short,
      description=v_description,instructions=v_instructions,itch_url=v_itch,
      github_url=v_github,banner_path=v_cover,screenshots=v_screens,
      categories='{}',tags=v_words,platforms='{}',updated_at=now(),updated_by=actor
      where id=current_game.id returning * into current_game;
  else
    insert into public.game_submissions(team_id,submitter_id,title,short_description,
      description,instructions,itch_url,github_url,banner_path,screenshots,
      categories,tags,platforms,updated_by)
      values(my_team,actor,v_title,v_short,v_description,v_instructions,v_itch,v_github,
        v_cover,v_screens,'{}',v_words,'{}',actor)
      returning * into current_game;
  end if;
  delete from public.showdown_game_keywords where game_id=current_game.id;
  foreach word in array v_words loop
    insert into public.showdown_keywords(name,normalized)
      values(initcap(word),word) on conflict(normalized) do nothing;
    select id into word_id from public.showdown_keywords where normalized=word;
    insert into public.showdown_game_keywords(game_id,keyword_id)
      values(current_game.id,word_id);
  end loop;
  delete from public.showdown_drafts where (my_team is not null and team_id=my_team)
    or (my_team is null and team_id is null and owner_id=actor);
  return jsonb_build_object('id',current_game.id,'submitted_at',current_game.created_at,
    'updated_at',current_game.updated_at,'status','submitted');
end;
$$;
revoke all on function public.submit_showdown_keyword_game(jsonb) from public,anon,authenticated;
grant execute on function public.submit_showdown_keyword_game(jsonb) to authenticated;
-- Close the legacy write path so it cannot bypass mandatory keywords.
revoke all on function public.submit_showdown_game(jsonb) from authenticated;

-- Migrate eligible existing submissions to canonical associations without
-- altering their submitted content or timestamps.
insert into public.showdown_keywords(name,normalized)
  select distinct initcap(lower(trim(tag))),lower(trim(tag))
  from public.game_submissions g cross join lateral unnest(g.tags) tag
  where length(trim(tag)) between 2 and 24
  on conflict(normalized) do nothing;
insert into public.showdown_game_keywords(game_id,keyword_id)
  select distinct g.id,k.id from public.game_submissions g
  cross join lateral unnest(g.tags) tag
  join public.showdown_keywords k on k.normalized=lower(trim(tag))
  on conflict do nothing;

create function public.showdown_keyword_snapshot(
  p_offset integer default 0,p_page_size integer default 24,
  p_search text default '',p_keywords text[] default '{}',p_sort text default 'earliest'
) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid := (select auth.uid()); base jsonb; published boolean; result jsonb;
begin
  if not app_private.member_allowed(actor) then raise exception 'Member access required' using errcode='42501'; end if;
  if p_offset<0 or p_page_size not between 1 and 48 or length(coalesce(p_search,''))>80
    or cardinality(p_keywords)>8 or p_sort not in ('earliest','newest','alphabetical','discover') then
    raise exception 'Invalid list request';
  end if;
  base := public.showdown_snapshot(0,1,'','','');
  published := coalesce((base->>'results_published')::boolean,false);
  select base || jsonb_build_object(
    'total',(select count(*) from public.game_submissions g where g.moderation_status='active'
      and (nullif(trim(p_search),'') is null or position(lower(trim(p_search)) in lower(g.title||' '||g.short_description))>0)
      and not exists(select 1 from unnest(p_keywords) filter_word where not exists(
        select 1 from public.showdown_game_keywords gk
        join public.showdown_keywords k on k.id=gk.keyword_id
        where gk.game_id=g.id and k.normalized=lower(trim(filter_word))))),
    'keywords',coalesce((select jsonb_agg(k.name order by k.name) from public.showdown_keywords k
      where exists(select 1 from public.showdown_game_keywords gk
        join public.game_submissions g on g.id=gk.game_id
        where gk.keyword_id=k.id and g.moderation_status='active')),'[]'::jsonb),
    'games',coalesce((select jsonb_agg(to_jsonb(listed) order by listed.position)
      from (select row_number() over(order by
        case when p_sort='earliest' then g.created_at end asc nulls last,
        case when p_sort='newest' then g.created_at end desc nulls last,
        case when p_sort='alphabetical' then lower(g.title) end asc nulls last,
        case when p_sort='discover' then md5(g.id::text||current_date::text) end asc nulls last,
        g.id) as position,
        g.id,g.title,g.short_description,g.description,g.instructions,g.itch_url,g.github_url,
        g.banner_path,g.screenshots,g.created_at,g.team_id,t.name as team_name,
        g.submitter_id,p.full_name as submitted_by,
        coalesce((select jsonb_agg(pm.full_name order by tm.joined_at)
          from public.jam_team_members tm join public.member_profiles pm on pm.id=tm.user_id
          where tm.team_id=g.team_id),jsonb_build_array(p.full_name)) as contributors,
        coalesce((select jsonb_agg(k.name order by k.name)
          from public.showdown_game_keywords gk join public.showdown_keywords k on k.id=gk.keyword_id
          where gk.game_id=g.id),'[]'::jsonb) as keywords,
        case when published then (select count(*) from public.showdown_votes v where v.game_id=g.id) else null end as votes
      from public.game_submissions g join public.member_profiles p on p.id=g.submitter_id
      left join public.jam_teams t on t.id=g.team_id
      where g.moderation_status='active'
        and (nullif(trim(p_search),'') is null or position(lower(trim(p_search)) in lower(g.title||' '||g.short_description))>0)
        and not exists(select 1 from unnest(p_keywords) filter_word where not exists(
          select 1 from public.showdown_game_keywords gk
          join public.showdown_keywords k on k.id=gk.keyword_id
          where gk.game_id=g.id and k.normalized=lower(trim(filter_word))))
      order by
        case when p_sort='earliest' then g.created_at end asc nulls last,
        case when p_sort='newest' then g.created_at end desc nulls last,
        case when p_sort='alphabetical' then lower(g.title) end asc nulls last,
        case when p_sort='discover' then md5(g.id::text||current_date::text) end asc nulls last,
        g.id
      offset p_offset limit p_page_size) listed),'[]'::jsonb)
  ) into result;
  return result;
end;
$$;
revoke all on function public.showdown_keyword_snapshot(integer,integer,text,text[],text)
  from public,anon,authenticated;
grant execute on function public.showdown_keyword_snapshot(integer,integer,text,text[],text)
  to authenticated;
