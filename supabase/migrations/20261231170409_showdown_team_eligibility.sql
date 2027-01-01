create function app_private.showdown_eligible(p_user_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_user_id is not null and app_private.member_allowed(p_user_id)
    and exists(select 1 from public.member_profiles where id = p_user_id)
    and (exists(select 1 from public.member_admins where user_id = p_user_id)
      or exists(select 1 from public.registration_payments where user_id = p_user_id and status in ('paid','comped')));
$$;
revoke all on function app_private.showdown_eligible(uuid) from public, anon;
grant execute on function app_private.showdown_eligible(uuid) to authenticated;

create policy "Confirmed members request teams" on public.team_requests as restrictive
  for insert to authenticated
  with check (app_private.showdown_eligible(sender_id) and app_private.showdown_eligible(recipient_id));
create policy "Confirmed members accept teams" on public.team_requests as restrictive
  for update to authenticated
  using (true)
  with check (status <> 'accepted' or
    (app_private.showdown_eligible(sender_id) and app_private.showdown_eligible(recipient_id)));
