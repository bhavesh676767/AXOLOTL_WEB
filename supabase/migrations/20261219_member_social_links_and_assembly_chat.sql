create function public.valid_member_links(links text[])
returns boolean language sql immutable set search_path = ''
as $$
  select pg_catalog.cardinality(links) <= 12
    and not exists (
      select 1 from pg_catalog.unnest(links) as link
      where link is null or pg_catalog.length(link) > 500 or link !~* '^https?://[^[:space:]]+$'
    );
$$;

alter table public.member_profiles
  add column social_links text[] not null default '{}'::text[]
  constraint member_profiles_social_links_valid check (public.valid_member_links(social_links));

create table public.assembly_messages (
  id bigint generated always as identity primary key,
  author_id uuid not null references public.member_profiles(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index assembly_messages_created_idx on public.assembly_messages (created_at desc, id desc);
create index assembly_messages_author_created_idx on public.assembly_messages (author_id, created_at desc);
alter table public.assembly_messages enable row level security;
grant select on public.assembly_messages to authenticated;
create policy "Members read assembly chat" on public.assembly_messages
  for select to authenticated using (true);

grant insert on public.assembly_messages to authenticated;
create policy "Members send own chat messages" on public.assembly_messages
  for insert to authenticated with check ((select auth.uid()) = author_id);

create function public.enforce_assembly_message()
returns trigger
language plpgsql security invoker set search_path = ''
as $$
declare
  member_id uuid := (select auth.uid());
begin
  if member_id is null or new.author_id is distinct from member_id then
    raise exception 'Sign in to chat';
  end if;
  new.body := pg_catalog.btrim(new.body);
  new.created_at := pg_catalog.now();
  if new.body is null or pg_catalog.char_length(new.body) < 1 or pg_catalog.char_length(new.body) > 500 then
    raise exception 'Message must be between 1 and 500 characters';
  end if;
  if not exists (select 1 from public.member_profiles where id = member_id) then
    raise exception 'Complete your profile before chatting';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(member_id::text));
  if exists (
    select 1 from public.assembly_messages
    where author_id = member_id and created_at > pg_catalog.now() - interval '4 seconds'
  ) then
    raise exception 'Wait 4 seconds before sending another message';
  end if;
  return new;
end;
$$;
create trigger enforce_assembly_message_before_insert
before insert on public.assembly_messages
for each row execute function public.enforce_assembly_message();
alter publication supabase_realtime add table public.assembly_messages;
