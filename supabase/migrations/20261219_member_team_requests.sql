create table public.team_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.member_profiles(id) on delete cascade,
  recipient_id uuid not null references public.member_profiles(id) on delete cascade,
  note text not null check (char_length(trim(note)) between 1 and 300),
  status text not null default 'pending' check (status in ('pending','accepted','declined','cancelled')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  constraint team_requests_not_self check (sender_id <> recipient_id)
);
create unique index team_requests_pending_pair_unique
  on public.team_requests (least(sender_id, recipient_id), greatest(sender_id, recipient_id))
  where status = 'pending';
create index team_requests_recipient_created_idx on public.team_requests (recipient_id, created_at desc);
create index team_requests_sender_created_idx on public.team_requests (sender_id, created_at desc);
alter table public.team_requests enable row level security;
grant select, insert on public.team_requests to authenticated;
grant update(status) on public.team_requests to authenticated;
create policy "Members read their team requests" on public.team_requests
  for select to authenticated using ((select auth.uid()) in (sender_id, recipient_id));
create policy "Members send team requests" on public.team_requests
  for insert to authenticated with check ((select auth.uid()) = sender_id and status = 'pending');
create policy "Members respond to their team requests" on public.team_requests
  for update to authenticated using ((select auth.uid()) in (sender_id, recipient_id))
  with check ((select auth.uid()) in (sender_id, recipient_id));

create function public.enforce_team_request()
returns trigger language plpgsql security invoker set search_path = ''
as $$
declare member_id uuid := (select auth.uid());
begin
  if member_id is null then raise exception 'Sign in to use team requests'; end if;
  if tg_op = 'INSERT' then
    if new.sender_id is distinct from member_id or new.recipient_id = member_id then
      raise exception 'Invalid team request';
    end if;
    new.note := pg_catalog.btrim(new.note);
    if new.note is null or pg_catalog.char_length(new.note) < 1 or pg_catalog.char_length(new.note) > 300 then
      raise exception 'Note must be between 1 and 300 characters';
    end if;
    new.status := 'pending';
    new.created_at := pg_catalog.now();
    new.responded_at := null;
    return new;
  end if;
  if old.status <> 'pending'
    or new.sender_id is distinct from old.sender_id
    or new.recipient_id is distinct from old.recipient_id
    or new.note is distinct from old.note
    or new.created_at is distinct from old.created_at
    or not (
      (member_id = old.recipient_id and new.status in ('accepted','declined'))
      or (member_id = old.sender_id and new.status = 'cancelled')
    )
  then
    raise exception 'Invalid team request response';
  end if;
  new.responded_at := pg_catalog.now();
  return new;
end;
$$;
create trigger enforce_team_request_before_write
before insert or update on public.team_requests
for each row execute function public.enforce_team_request();
alter publication supabase_realtime add table public.team_requests;
