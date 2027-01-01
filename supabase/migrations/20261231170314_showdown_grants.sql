-- Database clients read these tables; all writes go through checked RPCs.
revoke all on public.showdown_schedule, public.jam_teams, public.jam_team_members,
  public.game_submissions, public.showdown_votes from public, anon, authenticated;
grant select on public.showdown_schedule, public.jam_teams, public.jam_team_members,
  public.game_submissions, public.showdown_votes to authenticated;
