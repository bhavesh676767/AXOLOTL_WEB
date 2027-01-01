-- Serialize roster acceptance and game submission against the same advisory lock.
create or replace function public.submit_showdown_game(p_entry jsonb)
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
  perform pg_advisory_xact_lock(241712, 1);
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
