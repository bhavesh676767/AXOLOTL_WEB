-- The trigger runs through table writes only; it is never a public RPC.
revoke all on function public.form_team_from_request() from public, anon, authenticated;
