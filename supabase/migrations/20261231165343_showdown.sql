-- Showdown has a single server-owned clock. Scheduled phases are evaluated at
-- request time, so a background job cannot miss a transition.
create table public.showdown_schedule (
  id boolean primary key default true check (id),
  submissions_start_at timestamptz,
  submissions_end_at timestamptz,
  voting_start_at timestamptz,
  voting_end_at timestamptz,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id),
  check (submissions_end_at is null or (submissions_start_at is not null and submissions_end_at > submissions_start_at)),
  check (voting_start_at is null or (submissions_end_at is not null and voting_start_at >= submissions_end_at)),
  check (voting_end_at is null or (voting_start_at is not null and voting_end_at > voting_start_at))
);
insert into public.showdown_schedule(id) values (true);
alter table public.showdown_schedule enable row level security;
grant select on public.showdown_schedule to authenticated;
create policy "Members see Showdown schedule" on public.showdown_schedule for select to authenticated
  using ((select app_private.member_allowed((select auth.uid()))));

create function public.showdown_phase()
returns text language sql stable security definer set search_path = '' as $$
  select case
    when (select auth.uid()) is null or not app_private.member_allowed((select auth.uid())) then 'unavailable'
    when s.submissions_start_at is null or now() < s.submissions_start_at then 'waiting'
    when s.submissions_end_at is null or now() < s.submissions_end_at then 'submissions'
    when s.voting_start_at is null or now() < s.voting_start_at then 'between'
    when s.voting_end_at is null or now() < s.voting_end_at then 'voting'
    else 'finished' end
  from public.showdown_schedule s where s.id;
$$;
revoke all on function public.showdown_phase() from public, anon;
grant execute on function public.showdown_phase() to authenticated;

create function public.set_showdown_schedule(
  p_submissions_start_at timestamptz, p_submissions_end_at timestamptz,
  p_voting_start_at timestamptz, p_voting_end_at timestamptz
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or not app_private.member_allowed((select auth.uid()))
    or not exists(select 1 from public.member_admins where user_id = (select auth.uid())) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if p_submissions_end_at is not null and (p_submissions_start_at is null or p_submissions_end_at <= p_submissions_start_at)
    or p_voting_start_at is not null and (p_submissions_end_at is null or p_voting_start_at < p_submissions_end_at)
    or p_voting_end_at is not null and (p_voting_start_at is null or p_voting_end_at <= p_voting_start_at) then
    raise exception 'Check the Showdown dates';
  end if;
  update public.showdown_schedule set submissions_start_at = p_submissions_start_at,
    submissions_end_at = p_submissions_end_at, voting_start_at = p_voting_start_at,
    voting_end_at = p_voting_end_at, updated_at = now(), updated_by = (select auth.uid()) where id;
end;
$$;
revoke all on function public.set_showdown_schedule(timestamptz,timestamptz,timestamptz,timestamptz) from public, anon;
grant execute on function public.set_showdown_schedule(timestamptz,timestamptz,timestamptz,timestamptz) to authenticated;

create table public.jam_teams (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.jam_team_members (
  user_id uuid primary key references public.member_profiles(id) on delete cascade,
  team_id uuid not null references public.jam_teams(id) on delete cascade,
  joined_at timestamptz not null default now()
);
create index jam_team_members_team_idx on public.jam_team_members(team_id);
alter table public.jam_teams enable row level security;
alter table public.jam_team_members enable row level security;
grant select on public.jam_teams, public.jam_team_members to authenticated;
create policy "Members see teams" on public.jam_teams for select to authenticated using ((select app_private.member_allowed((select auth.uid()))));
create policy "Members see team membership" on public.jam_team_members for select to authenticated using ((select app_private.member_allowed((select auth.uid()))));

-- An accepted request forms a team atomically. The lock serializes concurrent
-- acceptances, and the unique user membership prevents split teams.
create function public.form_team_from_request()
returns trigger language plpgsql security definer set search_path = '' as $$
declare a_team uuid; b_team uuid; chosen uuid; first_name text;
begin
  if new.status <> 'accepted' or old.status = 'accepted' then return new; end if;
  perform pg_advisory_xact_lock(241712, 1);
  select team_id into a_team from public.jam_team_members where user_id = new.sender_id;
  select team_id into b_team from public.jam_team_members where user_id = new.recipient_id;
  if a_team is not null and b_team is not null and a_team <> b_team then
    raise exception 'These builders are already on separate teams';
  end if;
  chosen := coalesce(a_team, b_team);
  if chosen is null then
    select split_part(full_name, ' ', 1) into first_name from public.member_profiles where id = new.recipient_id;
    insert into public.jam_teams(name) values (left(coalesce(first_name, 'New') || '''s team', 60)) returning id into chosen;
  end if;
  insert into public.jam_team_members(user_id, team_id) values (new.sender_id, chosen), (new.recipient_id, chosen)
    on conflict (user_id) do nothing;
  return new;
end;
$$;
create trigger form_team_after_accept after update of status on public.team_requests
  for each row when (new.status = 'accepted') execute function public.form_team_from_request();

create function public.rename_jam_team(p_team_id uuid, p_name text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or not app_private.member_allowed((select auth.uid()))
    or not exists (select 1 from public.jam_team_members where team_id = p_team_id and user_id = (select auth.uid()))
    or char_length(trim(coalesce(p_name,''))) not between 2 and 60 then
    raise exception 'Cannot rename this team';
  end if;
  update public.jam_teams set name = trim(p_name), updated_at = now() where id = p_team_id;
end;
$$;
revoke all on function public.rename_jam_team(uuid,text) from public, anon;
grant execute on function public.rename_jam_team(uuid,text) to authenticated;

-- Backfill previously accepted requests. Existing separate teams stay separate;
-- the accepted request remains visible, and an admin can resolve that conflict.
do $$
declare r record; a uuid; b uuid; chosen uuid; first_name text;
begin
  for r in select sender_id, recipient_id from public.team_requests where status = 'accepted' order by responded_at, id loop
    select team_id into a from public.jam_team_members where user_id = r.sender_id;
    select team_id into b from public.jam_team_members where user_id = r.recipient_id;
    if a is not null and b is not null and a <> b then continue; end if;
    chosen := coalesce(a,b);
    if chosen is null then
      select split_part(full_name,' ',1) into first_name from public.member_profiles where id = r.recipient_id;
      insert into public.jam_teams(name) values (left(coalesce(first_name,'New') || '''s team',60)) returning id into chosen;
    end if;
    insert into public.jam_team_members(user_id,team_id) values(r.sender_id,chosen),(r.recipient_id,chosen) on conflict(user_id) do nothing;
  end loop;
end $$;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('game-banners','game-banners',true,2097152,array['image/webp'])
on conflict (id) do nothing;
create policy "Confirmed members upload own game banners" on storage.objects for insert to authenticated
with check (bucket_id = 'game-banners' and (storage.foldername(name))[1] = (select auth.uid())::text
  and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.webp$'
  and app_private.member_allowed((select auth.uid()))
  and (exists(select 1 from public.member_admins where user_id = (select auth.uid()))
    or exists(select 1 from public.registration_payments where user_id = (select auth.uid()) and status in ('paid','comped'))));
create policy "Members may remove own game banners" on storage.objects for delete to authenticated
using (bucket_id = 'game-banners' and (storage.foldername(name))[1] = (select auth.uid())::text
  and app_private.member_allowed((select auth.uid())));

create table public.game_submissions (
  id uuid primary key default gen_random_uuid(),
  team_id uuid references public.jam_teams(id),
  submitter_id uuid not null references public.member_profiles(id),
  title text not null check (char_length(trim(title)) between 2 and 100),
  description text not null check (char_length(trim(description)) between 20 and 2000),
  itch_url text not null,
  github_url text not null,
  banner_path text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid not null references public.member_profiles(id)
);
create unique index game_submissions_team_unique on public.game_submissions(team_id) where team_id is not null;
create unique index game_submissions_solo_unique on public.game_submissions(submitter_id) where team_id is null;
create index game_submissions_created_idx on public.game_submissions(created_at, id);
alter table public.game_submissions enable row level security;
grant select on public.game_submissions to authenticated;
create policy "Members see submitted games" on public.game_submissions for select to authenticated
using ((select app_private.member_allowed((select auth.uid()))));

create function public.save_showdown_game(p_title text, p_description text, p_itch_url text,
  p_github_url text, p_banner_path text) returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid := (select auth.uid()); my_team uuid; existing uuid; result_id uuid;
begin
  if actor is null or not app_private.member_allowed(actor) or public.showdown_phase() <> 'submissions'
    or not (exists(select 1 from public.member_admins where user_id = actor)
      or exists(select 1 from public.registration_payments where user_id = actor and status in ('paid','comped'))) then
    raise exception 'Submissions are not available for this account' using errcode = '42501';
  end if;
  if char_length(trim(coalesce(p_title,''))) not between 2 and 100
    or char_length(trim(coalesce(p_description,''))) not between 20 and 2000
    or p_itch_url !~* '^https://([a-z0-9-]+\.)*itch\.io(/|$)'
    or p_github_url !~* '^https://(www\.)?github\.com/[^/?#]+/[^/?#]+'
    or p_banner_path !~ ('^' || actor::text || '/[0-9a-f-]{36}\.webp$')
    or not exists(select 1 from storage.objects where bucket_id = 'game-banners' and name = p_banner_path
      and coalesce((metadata->>'size')::bigint, 0) between 1 and 2097152)
    then raise exception 'Check the game details and banner';
  end if;
  perform pg_advisory_xact_lock(241712, 2);
  select team_id into my_team from public.jam_team_members where user_id = actor;
  if my_team is null then
    select id into existing from public.game_submissions where team_id is null and submitter_id = actor for update;
  else
    select id into existing from public.game_submissions where team_id = my_team for update;
  end if;
  if existing is null then
    insert into public.game_submissions(team_id,submitter_id,title,description,itch_url,github_url,banner_path,updated_by)
      values(my_team,actor,trim(p_title),trim(p_description),p_itch_url,p_github_url,p_banner_path,actor)
      returning id into result_id;
  else
    update public.game_submissions set title=trim(p_title), description=trim(p_description), itch_url=p_itch_url,
      github_url=p_github_url, banner_path=p_banner_path, updated_at=now(), updated_by=actor
      where id=existing returning id into result_id;
  end if;
  return result_id;
end;
$$;
revoke all on function public.save_showdown_game(text,text,text,text,text) from public, anon;
grant execute on function public.save_showdown_game(text,text,text,text,text) to authenticated;

create table public.showdown_votes (
  voter_id uuid primary key references public.member_profiles(id) on delete cascade,
  game_id uuid not null references public.game_submissions(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index showdown_votes_game_idx on public.showdown_votes(game_id);
alter table public.showdown_votes enable row level security;
grant select on public.showdown_votes to authenticated;
create policy "Members see own vote" on public.showdown_votes for select to authenticated
using ((select auth.uid()) = voter_id and (select app_private.member_allowed((select auth.uid()))));
create function public.cast_showdown_vote(p_game_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare actor uuid := (select auth.uid()); game public.game_submissions%rowtype;
begin
  if actor is null or not app_private.member_allowed(actor) or public.showdown_phase() <> 'voting'
    or not (exists(select 1 from public.member_admins where user_id = actor)
      or exists(select 1 from public.registration_payments where user_id = actor and status in ('paid','comped'))) then
    raise exception 'Voting is not available for this account' using errcode = '42501';
  end if;
  select * into game from public.game_submissions where id = p_game_id;
  if not found or game.submitter_id = actor or (game.team_id is not null
    and exists(select 1 from public.jam_team_members where team_id = game.team_id and user_id = actor)) then
    raise exception 'You cannot vote for your own game or team';
  end if;
  insert into public.showdown_votes(voter_id,game_id) values(actor,p_game_id);
exception when unique_violation then
  raise exception 'You have already voted';
end;
$$;
revoke all on function public.cast_showdown_vote(uuid) from public, anon;
grant execute on function public.cast_showdown_vote(uuid) to authenticated;

create function public.showdown_results()
returns table(game_id uuid, votes bigint) language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or not app_private.member_allowed((select auth.uid()))
    or public.showdown_phase() <> 'finished' then return; end if;
  return query select s.id, count(v.voter_id) from public.game_submissions s
    left join public.showdown_votes v on v.game_id = s.id group by s.id;
end;
$$;
revoke all on function public.showdown_results() from public, anon;
grant execute on function public.showdown_results() to authenticated;

alter publication supabase_realtime add table public.game_submissions;
alter publication supabase_realtime add table public.jam_teams;
alter publication supabase_realtime add table public.jam_team_members;
alter publication supabase_realtime add table public.showdown_schedule;
