alter table public.member_profiles drop constraint member_profiles_check;
alter table public.member_profiles add constraint member_profiles_avatar_source_check
check (
  avatar_path is null
  or avatar_path like id::text || '/%'
  or avatar_path ~ '^preset:(0[1-9]|1[0-4])$'
);
