-- A teammate whose registration becomes pending must not edit team details.
create or replace function public.rename_jam_team(p_team_id uuid, p_name text)
returns void language plpgsql security definer set search_path = '' as $$
declare actor uuid := (select auth.uid());
begin
  if not app_private.showdown_eligible(actor)
    or not exists (select 1 from public.jam_team_members where team_id = p_team_id and user_id = actor)
    or char_length(trim(coalesce(p_name,''))) not between 2 and 60 then
    raise exception 'Cannot rename this team' using errcode = '42501';
  end if;
  update public.jam_teams set name = trim(p_name), updated_at = now() where id = p_team_id;
end;
$$;
revoke all on function public.rename_jam_team(uuid,text) from public,anon;
grant execute on function public.rename_jam_team(uuid,text) to authenticated;
