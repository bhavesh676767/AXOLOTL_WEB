-- Keep a submitted game's roster fixed. Team names remain editable.
create or replace function public.form_team_from_request()
returns trigger language plpgsql security definer set search_path = '' as $$
declare a_team uuid; b_team uuid; chosen uuid; first_name text;
begin
  if new.status <> 'accepted' or old.status = 'accepted' then return new; end if;
  perform pg_advisory_xact_lock(241712, 1);
  select team_id into a_team from public.jam_team_members where user_id = new.sender_id;
  select team_id into b_team from public.jam_team_members where user_id = new.recipient_id;
  if a_team is not null and a_team = b_team then return new; end if;
  if a_team is not null and b_team is not null then
    raise exception 'These builders are already on separate teams';
  end if;
  if public.showdown_phase() in ('voting','finished')
    or exists (select 1 from public.game_submissions where submitter_id in (new.sender_id,new.recipient_id)
      or team_id in (a_team,b_team)) then
    raise exception 'Team rosters are locked after a game is submitted or voting begins';
  end if;
  chosen := coalesce(a_team,b_team);
  if chosen is null then
    select split_part(full_name,' ',1) into first_name from public.member_profiles where id = new.recipient_id;
    insert into public.jam_teams(name) values(left(coalesce(first_name,'New') || '''s team',60)) returning id into chosen;
  end if;
  insert into public.jam_team_members(user_id,team_id) values(new.sender_id,chosen),(new.recipient_id,chosen)
    on conflict(user_id) do nothing;
  return new;
end;
$$;
