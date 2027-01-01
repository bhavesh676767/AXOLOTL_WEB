create or replace function public.set_showdown_schedule(
  p_submissions_start_at timestamptz, p_submissions_end_at timestamptz,
  p_voting_start_at timestamptz, p_voting_end_at timestamptz
) returns void language plpgsql security definer set search_path = '' as $$
declare old_schedule public.showdown_schedule%rowtype;
begin
  if (select auth.uid()) is null or not app_private.member_allowed((select auth.uid()))
    or not exists(select 1 from public.member_admins where user_id = (select auth.uid())) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  select * into old_schedule from public.showdown_schedule where id for update;
  if p_submissions_end_at is not null and (p_submissions_start_at is null or p_submissions_end_at <= p_submissions_start_at)
    or p_voting_start_at is not null and (p_submissions_end_at is null or p_voting_start_at < p_submissions_end_at)
    or p_voting_end_at is not null and (p_voting_start_at is null or p_voting_end_at <= p_voting_start_at) then
    raise exception 'Check the Showdown dates';
  end if;
  if exists(select 1 from public.game_submissions) and
    p_submissions_start_at is distinct from old_schedule.submissions_start_at then
    raise exception 'The submission start is locked after the first game';
  end if;
  if (old_schedule.voting_start_at <= now() or exists(select 1 from public.showdown_votes))
    and (p_submissions_end_at is distinct from old_schedule.submissions_end_at
      or p_voting_start_at is distinct from old_schedule.voting_start_at
      or p_submissions_start_at is distinct from old_schedule.submissions_start_at) then
    raise exception 'Submission and voting start times are locked after voting begins';
  end if;
  update public.showdown_schedule set submissions_start_at = p_submissions_start_at,
    submissions_end_at = p_submissions_end_at, voting_start_at = p_voting_start_at,
    voting_end_at = p_voting_end_at, updated_at = now(), updated_by = (select auth.uid()) where id;
end;
$$;
