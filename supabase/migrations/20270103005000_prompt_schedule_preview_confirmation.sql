create function public.schedule_event_prompt_preview(
  p_publish_at timestamptz,
  p_expected_revision integer
) returns integer language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  current_revision integer;
  published_version integer;
begin
  if not app_private.event_is_admin(actor) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  select revision into current_revision
    from public.event_prompt_state where id for update;
  if current_revision is distinct from p_expected_revision then
    raise exception 'Prompt changed since preview. Reload and review it again.';
  end if;

  published_version := public.manage_event_prompt('schedule', p_publish_at);
  return published_version;
end;
$$;

revoke all on function public.schedule_event_prompt_preview(timestamptz, integer)
  from public, anon, authenticated;
grant execute on function public.schedule_event_prompt_preview(timestamptz, integer)
  to authenticated;
