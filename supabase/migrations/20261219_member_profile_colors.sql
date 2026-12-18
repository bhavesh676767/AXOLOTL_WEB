alter table public.member_profiles
  add column profile_color text
  constraint member_profiles_profile_color_valid
  check (profile_color is null or profile_color ~ '^#[0-9a-fA-F]{6}$');
