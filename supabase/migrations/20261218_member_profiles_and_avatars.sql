create table public.member_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(trim(full_name)) between 2 and 80),
  bio text not null default '' check (char_length(bio) <= 240),
  skill_level text not null check (skill_level in ('not_him','might_be_him','knows_ball','is_him','himothy')),
  avatar_path text check (avatar_path is null or avatar_path like id::text || '/%'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.member_private (
  user_id uuid primary key references auth.users(id) on delete cascade,
  age smallint not null check (age between 1 and 120),
  phone text not null check (phone ~ '^\+?[0-9]{7,15}$'),
  updated_at timestamptz not null default now()
);

create index member_profiles_created_at_idx on public.member_profiles (created_at desc);
alter table public.member_profiles enable row level security;
alter table public.member_private enable row level security;

create policy "Members can view assembly profiles" on public.member_profiles
  for select to authenticated using (true);
create policy "Members create own profile" on public.member_profiles
  for insert to authenticated with check ((select auth.uid()) = id);
create policy "Members update own profile" on public.member_profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy "Members read own private details" on public.member_private
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Members create own private details" on public.member_private
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Members update own private details" on public.member_private
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

grant select, insert, update on public.member_profiles to authenticated;
grant select, insert, update on public.member_private to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('member-avatars', 'member-avatars', true, 2097152, array['image/jpeg','image/png','image/webp']);

create policy "Members upload own avatars" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'member-avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Members read own avatar objects" on storage.objects
  for select to authenticated
  using (bucket_id = 'member-avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Members delete own avatars" on storage.objects
  for delete to authenticated
  using (bucket_id = 'member-avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
