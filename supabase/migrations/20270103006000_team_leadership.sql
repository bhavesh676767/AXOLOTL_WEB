-- The first successful invitation establishes the team leader. All roster
-- changes share the Showdown advisory lock, so concurrent accepts cannot
-- exceed three members or bypass a submitted game's roster lock.
alter table public.jam_teams add column leader_id uuid references public.member_profiles(id) on delete set null;

update public.jam_teams t set leader_id = coalesce(
  (select r.sender_id from public.team_requests r
   join public.jam_team_members m on m.user_id = r.sender_id and m.team_id = t.id
   where r.status = 'accepted' and exists
     (select 1 from public.jam_team_members n where n.user_id = r.recipient_id and n.team_id = t.id)
   order by r.responded_at nulls last, r.created_at limit 1),
  (select m.user_id from public.jam_team_members m where m.team_id = t.id order by m.joined_at, m.user_id limit 1)
) where t.leader_id is null;

create function public.limit_jam_team_members()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(241712, 1);
  if (select count(*) from public.jam_team_members where team_id=new.team_id) >= 3 then
    raise exception 'Teams can have at most three members';
  end if;
  return new;
end;
$$;
create trigger limit_jam_team_members_before_insert before insert on public.jam_team_members
  for each row execute function public.limit_jam_team_members();
revoke all on function public.limit_jam_team_members() from public,anon,authenticated;

create or replace function public.form_team_from_request()
returns trigger language plpgsql security definer set search_path = '' as $$
declare sender_team uuid; recipient_team uuid; leader uuid; first_name text; count_members integer;
begin
  if new.status <> 'accepted' or old.status = 'accepted' then return new; end if;
  perform pg_catalog.pg_advisory_xact_lock(241712, 1);
  select team_id into sender_team from public.jam_team_members where user_id = new.sender_id;
  select team_id into recipient_team from public.jam_team_members where user_id = new.recipient_id;
  if recipient_team is not null then raise exception 'This builder is already on a team'; end if;
  if not app_private.showdown_eligible(new.sender_id) or not app_private.showdown_eligible(new.recipient_id) then
    raise exception 'Both builders must have confirmed registration';
  end if;
  if public.showdown_phase() in ('voting','finished') or exists
    (select 1 from public.game_submissions where submitter_id in (new.sender_id,new.recipient_id) or team_id = sender_team) then
    raise exception 'Team rosters are locked after a game is submitted or voting begins';
  end if;
  if sender_team is null then
    select split_part(full_name,' ',1) into first_name from public.member_profiles where id = new.sender_id;
    insert into public.jam_teams(name,leader_id) values
      (left(coalesce(nullif(first_name,''),'New') || '''s team',60),new.sender_id) returning id into sender_team;
    insert into public.jam_team_members(user_id,team_id) values(new.sender_id,sender_team);
  else
    select coalesce(t.leader_id, (select m.user_id from public.jam_team_members m where m.team_id = t.id order by m.joined_at,m.user_id limit 1))
      into leader from public.jam_teams t where t.id = sender_team;
    if leader is distinct from new.sender_id then raise exception 'Only the team leader can invite a builder'; end if;
    select count(*) into count_members from public.jam_team_members where team_id = sender_team;
    if count_members >= 3 then raise exception 'Teams can have at most three members'; end if;
  end if;
  insert into public.jam_team_members(user_id,team_id) values(new.recipient_id,sender_team);
  update public.jam_teams set updated_at = now() where id = sender_team;
  return new;
end;
$$;

-- Check invitations as they are sent, then recheck on acceptance above.
create function public.check_team_invitation()
returns trigger language plpgsql security definer set search_path = '' as $$
declare sender_team uuid; recipient_team uuid; leader uuid; count_members integer;
begin
  perform pg_catalog.pg_advisory_xact_lock(241712, 1);
  select team_id into sender_team from public.jam_team_members where user_id = new.sender_id;
  select team_id into recipient_team from public.jam_team_members where user_id = new.recipient_id;
  if recipient_team is not null then raise exception 'This builder is already on a team'; end if;
  if sender_team is not null then
    select coalesce(t.leader_id, (select m.user_id from public.jam_team_members m where m.team_id = t.id order by m.joined_at,m.user_id limit 1))
      into leader from public.jam_teams t where t.id = sender_team;
    if leader is distinct from new.sender_id then raise exception 'Only the team leader can invite a builder'; end if;
    select count(*) into count_members from public.jam_team_members where team_id = sender_team;
    if count_members >= 3 then raise exception 'Teams can have at most three members'; end if;
  end if;
  if public.showdown_phase() in ('voting','finished') or exists
    (select 1 from public.game_submissions where submitter_id in (new.sender_id,new.recipient_id) or team_id = sender_team) then
    raise exception 'Team rosters are locked after a game is submitted or voting begins';
  end if;
  return new;
end;
$$;
create trigger check_team_invitation_before_insert before insert on public.team_requests
  for each row execute function public.check_team_invitation();
revoke all on function public.check_team_invitation() from public,anon,authenticated;

create function public.my_jam_team()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare team_id uuid; result jsonb;
begin
  if not app_private.member_allowed((select auth.uid())) then return null; end if;
  select m.team_id into team_id from public.jam_team_members m where m.user_id = (select auth.uid());
  if team_id is null then return null; end if;
  select jsonb_build_object('id',t.id,'name',t.name,
    'leader_id',coalesce(t.leader_id,(select m.user_id from public.jam_team_members m where m.team_id=t.id order by m.joined_at,m.user_id limit 1)),
    'members',coalesce((select jsonb_agg(jsonb_build_object('id',m.user_id,'name',p.full_name) order by m.joined_at,m.user_id)
      from public.jam_team_members m join public.member_profiles p on p.id=m.user_id where m.team_id=t.id),'[]'::jsonb),
    'roster_locked',public.showdown_phase() in ('voting','finished') or exists
      (select 1 from public.game_submissions g where g.team_id=t.id or g.submitter_id in
        (select m.user_id from public.jam_team_members m where m.team_id=t.id)))
    into result from public.jam_teams t where t.id=team_id;
  return result;
end;
$$;
revoke all on function public.my_jam_team() from public,anon;
grant execute on function public.my_jam_team() to authenticated;

create function public.manage_jam_team_member(p_team_id uuid,p_member_id uuid,p_action text)
returns void language plpgsql security definer set search_path = '' as $$
declare actor uuid := (select auth.uid()); leader uuid; member_count integer;
begin
  perform pg_catalog.pg_advisory_xact_lock(241712, 1);
  if not app_private.member_allowed(actor) then raise exception 'Sign in to manage your team'; end if;
  select coalesce(t.leader_id,(select m.user_id from public.jam_team_members m where m.team_id=t.id order by m.joined_at,m.user_id limit 1))
    into leader from public.jam_teams t where t.id=p_team_id;
  if leader is null or not exists (select 1 from public.jam_team_members where team_id=p_team_id and user_id=actor) then
    raise exception 'You are not on this team';
  end if;
  if public.showdown_phase() in ('voting','finished') or exists
    (select 1 from public.game_submissions where team_id=p_team_id or submitter_id in
      (select m.user_id from public.jam_team_members m where m.team_id=p_team_id)) then
    raise exception 'Team rosters are locked after a game is submitted or voting begins';
  end if;
  if p_action = 'remove' then
    if actor <> leader or p_member_id = actor then raise exception 'Only the leader can remove other members'; end if;
  elsif p_action = 'leave' then
    if actor <> p_member_id or actor = leader then raise exception 'The leader cannot leave their team'; end if;
  else raise exception 'Invalid team action'; end if;
  if not exists (select 1 from public.jam_team_members where team_id=p_team_id and user_id=p_member_id) then
    raise exception 'This builder is not on the team';
  end if;
  delete from public.jam_team_members where team_id=p_team_id and user_id=p_member_id;
  select count(*) into member_count from public.jam_team_members where team_id=p_team_id;
  if member_count = 0 then delete from public.jam_teams where id=p_team_id;
  else update public.jam_teams set updated_at=now() where id=p_team_id; end if;
end;
$$;
revoke all on function public.manage_jam_team_member(uuid,uuid,text) from public,anon;
grant execute on function public.manage_jam_team_member(uuid,uuid,text) to authenticated;
