import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const admin = '00000000-0000-4000-8000-000000000001';
const maker = '00000000-0000-4000-8000-000000000002';
const teammate = '00000000-0000-4000-8000-000000000003';
const voter = '00000000-0000-4000-8000-000000000004';
const pending = '00000000-0000-4000-8000-000000000005';
const cover = `${maker}/00000000-0000-4000-8000-000000000010.webp`;
const screenshot = `${maker}/00000000-0000-4000-8000-000000000011.webp`;
const entry = {
  title: 'Test Game', short_description: 'A quick test game for the jam',
  description: 'This is a detailed description of a test game for the Showdown.',
  instructions: 'Use the arrow keys to move and space to jump.',
  itch_url: 'https://example.itch.io/test-game',
  github_url: 'https://github.com/example/test-game',
  banner_path: cover, screenshots: [screenshot], categories: ['puzzle'], tags: ['co-op'], platforms: ['browser'],
};

const bootstrap = `
create role anon; create role authenticated; create role service_role;
create schema auth; create schema storage; create schema app_private;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create table public.member_profiles(id uuid primary key,full_name text not null,banned boolean not null default false);
create table public.member_admins(user_id uuid primary key references public.member_profiles(id));
create table public.registration_payments(user_id uuid primary key references public.member_profiles(id),status text not null);
create function app_private.member_allowed(p_id uuid) returns boolean language sql stable security definer as $$
  select exists(select 1 from public.member_profiles where id=p_id and not banned) $$;
create function app_private.showdown_eligible(p_id uuid) returns boolean language sql stable security definer as $$
  select app_private.member_allowed(p_id) and (exists(select 1 from public.member_admins where user_id=p_id)
    or exists(select 1 from public.registration_payments where user_id=p_id and status in ('paid','comped'))) $$;
create table public.showdown_schedule(id boolean primary key default true,submissions_start_at timestamptz,
  submissions_end_at timestamptz,voting_start_at timestamptz,voting_end_at timestamptz,
  updated_at timestamptz default now(),updated_by uuid);
insert into public.showdown_schedule(id) values(true);
create function public.showdown_phase() returns text language sql stable security definer as $$
  select case when submissions_start_at is null or now()<submissions_start_at then 'waiting'
    when submissions_end_at is null or now()<submissions_end_at then 'submissions'
    when voting_start_at is null or now()<voting_start_at then 'between'
    when voting_end_at is null or now()<voting_end_at then 'voting' else 'finished' end
  from public.showdown_schedule where id $$;
create table public.jam_teams(id uuid primary key,name text not null,updated_at timestamptz default now());
create table public.jam_team_members(user_id uuid primary key references public.member_profiles(id),
  team_id uuid not null references public.jam_teams(id),joined_at timestamptz default now());
create table public.game_submissions(id uuid primary key default gen_random_uuid(),
  team_id uuid references public.jam_teams(id),submitter_id uuid references public.member_profiles(id),
  title text not null,description text not null,itch_url text not null,github_url text not null,
  banner_path text not null,created_at timestamptz default now(),updated_at timestamptz default now(),
  updated_by uuid references public.member_profiles(id));
create unique index game_submissions_team_unique on public.game_submissions(team_id) where team_id is not null;
create unique index game_submissions_solo_unique on public.game_submissions(submitter_id) where team_id is null;
create table public.showdown_votes(voter_id uuid primary key references public.member_profiles(id),
  game_id uuid references public.game_submissions(id),created_at timestamptz default now());
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(bucket_id text,name text,metadata jsonb,primary key(bucket_id,name));
create function public.save_showdown_game(text,text,text,text,text) returns uuid language sql as $$ select null::uuid $$;
create function public.cast_showdown_vote(uuid) returns void language sql as $$ select $$;
create function public.showdown_results() returns table(game_id uuid,votes bigint) language sql as $$ select null::uuid,0::bigint where false $$;
create function public.set_showdown_schedule(timestamptz,timestamptz,timestamptz,timestamptz)
returns void language sql as $$ select $$;
insert into public.member_profiles(id,full_name) values
  ('${admin}','Admin'),('${maker}','Maker'),('${teammate}','Teammate'),('${voter}','Voter'),('${pending}','Pending');
insert into public.member_admins(user_id) values('${admin}');
insert into public.registration_payments(user_id,status) values
  ('${admin}','pending'),('${maker}','paid'),('${teammate}','paid'),('${voter}','paid'),('${pending}','pending');
insert into public.jam_teams(id,name) values('00000000-0000-4000-8000-000000000006','Test Team');
insert into public.jam_team_members(user_id,team_id) values
  ('${maker}','00000000-0000-4000-8000-000000000006'),
  ('${teammate}','00000000-0000-4000-8000-000000000006');
grant usage on schema public,auth,app_private,storage to authenticated,anon,service_role;
grant select on public.member_profiles,public.member_admins,public.registration_payments,
  public.jam_teams,public.jam_team_members,public.showdown_schedule,public.game_submissions,
  public.showdown_votes to authenticated;
grant execute on function auth.uid() to authenticated,anon;
grant execute on function app_private.member_allowed(uuid),app_private.showdown_eligible(uuid),public.showdown_phase()
  to authenticated;
`;

async function asUser(id, statement, params = []) {
  await db.exec(`select set_config('request.jwt.claim.sub','${id}',false); set role authenticated;`);
  try { return await db.query(statement, params); }
  finally { await db.exec('reset role;'); }
}

test('Showdown migration applies to isolated Postgres', async () => {
  await db.exec(bootstrap);
  const migration = await readFile(new URL('../supabase/migrations/20270101035424_showdown_full_system.sql', import.meta.url), 'utf8');
  await db.exec(migration);
  const renameFix = await readFile(new URL('../supabase/migrations/20270101042600_showdown_pending_team_rename.sql', import.meta.url), 'utf8');
  await db.exec(renameFix);
  const rosterFix = await readFile(new URL('../supabase/migrations/20270101043000_showdown_roster_serialization.sql', import.meta.url), 'utf8');
  await db.exec(rosterFix);
  const { rows } = await db.query("select count(*)::int as total from information_schema.tables where table_schema='public' and table_name like 'showdown_%'");
  assert.ok(rows[0].total >= 5);
});

test('team rename is restricted to confirmed teammates', async () => {
  const team = '00000000-0000-4000-8000-000000000006';
  await db.exec(`update public.registration_payments set status='pending' where user_id='${teammate}'`);
  await assert.rejects(asUser(teammate, 'select public.rename_jam_team($1::uuid,$2)', [team, 'Changed by pending']), /Cannot rename/);
  await db.exec(`update public.registration_payments set status='paid' where user_id='${teammate}'`);
  await asUser(teammate, 'select public.rename_jam_team($1::uuid,$2)', [team, 'Confirmed team']);
});

test('pending member cannot save a draft or submit', async () => {
  await db.exec("update public.showdown_schedule set submissions_start_at=now()-interval '1 hour'");
  await assert.rejects(asUser(pending, 'select public.save_showdown_draft($1::jsonb)', [JSON.stringify(entry)]), /Drafts are unavailable/);
  await assert.rejects(asUser(pending, 'select public.submit_showdown_game($1::jsonb)', [JSON.stringify(entry)]), /Submissions are closed or your place is not confirmed/);
});

test('verified media, drafts, and final submissions use server team membership', async () => {
  await db.exec(`insert into storage.objects(bucket_id,name) values('showdown-media','${cover}'),('showdown-media','${screenshot}');
    insert into public.showdown_media(path,owner_id,kind,byte_size,width,height)
      values('${cover}','${maker}','cover',100000,1200,675),('${screenshot}','${maker}','screenshot',100000,1280,720);`);
  await asUser(maker, 'select public.save_showdown_draft($1::jsonb)', [JSON.stringify(entry)]);
  const draft = await asUser(teammate, 'select public.showdown_snapshot() as data');
  assert.equal(draft.rows[0].data.my_draft.title, entry.title);
  const submitted = await asUser(maker, 'select public.submit_showdown_game($1::jsonb) as receipt', [JSON.stringify(entry)]);
  assert.equal(submitted.rows[0].receipt.status, 'submitted');
  const rows = await db.query('select team_id,submitter_id from public.game_submissions');
  assert.equal(rows.rows[0].submitter_id, maker);
  assert.equal(rows.rows[0].team_id, '00000000-0000-4000-8000-000000000006');
  await assert.rejects(asUser(pending, 'select public.submit_showdown_game($1::jsonb)', [JSON.stringify({ ...entry, title: 'Forged', team_id: rows.rows[0].team_id, payment_status: 'paid' })]), /confirmed/);
  await assert.rejects(asUser(voter, 'select public.submit_showdown_game($1::jsonb)', [JSON.stringify({ ...entry, team_id: rows.rows[0].team_id, submitter_id: maker })]), /verified Showdown image/);
  await assert.rejects(asUser(maker, 'select public.submit_showdown_game($1::jsonb)', [JSON.stringify({ ...entry, screenshots: [] })]), /category and platform/);
  const pendingView = await asUser(pending, 'select public.showdown_snapshot() as data');
  assert.equal(pendingView.rows[0].data.eligible, false);
  assert.equal(pendingView.rows[0].data.games.length, 1);
  assert.equal(pendingView.rows[0].data.games[0].votes, null);
  assert.equal(JSON.stringify(pendingView.rows[0].data).includes('email'), false);
});

test('team and self votes are denied; same vote replay is idempotent', async () => {
  await db.exec("update public.showdown_schedule set submissions_end_at=now()-interval '30 minutes', voting_start_at=now()-interval '20 minutes'");
  const { rows } = await db.query('select id from public.game_submissions limit 1');
  const gameId = rows[0].id;
  await assert.rejects(asUser(maker, 'select public.cast_showdown_vote($1::uuid)', [gameId]), /own game or team/);
  await assert.rejects(asUser(teammate, 'select public.cast_showdown_vote($1::uuid)', [gameId]), /own game or team/);
  await assert.rejects(asUser(pending, 'select public.cast_showdown_vote($1::uuid)', [gameId]), /not open for this account/);
  await asUser(voter, 'select public.cast_showdown_vote($1::uuid)', [gameId]);
  await asUser(voter, 'select public.cast_showdown_vote($1::uuid)', [gameId]);
  const result = await db.query('select count(*)::int as votes from public.showdown_votes');
  assert.equal(result.rows[0].votes, 1);
  await assert.rejects(asUser(voter, 'select public.cast_showdown_vote($1::uuid)', ['00000000-0000-4000-8000-000000000099']), /final/);
  await assert.rejects(asUser(maker, 'select public.submit_showdown_game($1::jsonb)', [JSON.stringify(entry)]), /Submissions are closed/);
  await assert.rejects(asUser(voter, 'select public.manage_showdown_schedule($1,$2,$3,$4,$5)', [null,null,null,null,'Trying to alter times']), /Admin access required/);
});

test('only admins can publish results; counts stay hidden beforehand', async () => {
  const before = await asUser(voter, 'select * from public.showdown_results()');
  assert.equal(before.rows.length, 0);
  await assert.rejects(asUser(voter, 'select public.publish_showdown_results($1)', ['Publishing final results']), /Admin access required/);
  await db.exec("update public.showdown_schedule set voting_end_at=now()-interval '1 minute'");
  await asUser(admin, 'select public.publish_showdown_results($1)', ['Voting completed and reviewed']);
  const after = await asUser(voter, 'select * from public.showdown_results()');
  assert.equal(Number(after.rows[0].votes), 1);
});

test('direct table writes and anonymous RPC calls are denied', async () => {
  await assert.rejects(asUser(voter, `insert into public.showdown_votes(voter_id,game_id)
    values('${voter}','00000000-0000-4000-8000-000000000099')`), /permission denied/);
  await assert.rejects(asUser(voter, 'select * from public.showdown_votes'), /permission denied/);
  await assert.rejects(asUser(voter, 'select * from public.showdown_admin_audit'), /permission denied/);
  await db.exec('reset role;');
  await db.exec('set role anon;');
  try { await assert.rejects(db.query('select public.showdown_snapshot()'), /permission denied/); }
  finally { await db.exec('reset role;'); }
});

test('keyword migration enforces distinct keywords and filters submitted games', async () => {
  const migration = await readFile(new URL('../supabase/migrations/20270102006000_showdown_keywords.sql', import.meta.url), 'utf8');
  await db.exec(migration);
  await db.exec("update public.showdown_schedule set submissions_end_at=null,voting_start_at=null,voting_end_at=null");
  const keywordEntry = { ...entry, keywords: ['Puzzle', 'Pixel Art', 'Co-op'] };
  await assert.rejects(asUser(maker, 'select public.submit_showdown_keyword_game($1::jsonb)',
    [JSON.stringify({ ...keywordEntry, keywords: ['Puzzle', 'puzzle', 'Co-op'] })]), /unique/);
  await assert.rejects(asUser(maker, 'select public.submit_showdown_keyword_game($1::jsonb)',
    [JSON.stringify({ ...keywordEntry, keywords: ['Puzzle', 'Co-op'] })]), /at least three/);
  await assert.rejects(asUser(maker, 'select public.submit_showdown_keyword_game($1::jsonb)',
    [JSON.stringify({ ...keywordEntry, keywords: ['Puzzle', '<script>', 'Co-op'] })]), /meaningful/);
  await asUser(maker, 'select public.submit_showdown_keyword_game($1::jsonb)', [JSON.stringify(keywordEntry)]);
  const filtered = await asUser(voter, "select public.showdown_keyword_snapshot(0,24,'',array['puzzle','co-op'],'earliest') as data");
  assert.equal(filtered.rows[0].data.total, 1);
  assert.equal(filtered.rows[0].data.games[0].keywords.length, 3);
  const empty = await asUser(voter, "select public.showdown_keyword_snapshot(0,24,'',array['horror'],'earliest') as data");
  assert.equal(empty.rows[0].data.total, 0);
  await assert.rejects(asUser(maker, 'select public.submit_showdown_game($1::jsonb)', [JSON.stringify(entry)]), /permission denied/);
  await assert.rejects(asUser(voter, "insert into public.showdown_keywords(name,normalized) values('Spam','spam')"), /permission denied/);
});

test.after(async () => { await db.close(); });
