import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [leader, second, third, fourth, fifth] = [1, 2, 3, 4, 5].map(id);

async function asUser(user, sql, params = []) {
  await db.exec(`select set_config('request.jwt.claim.sub','${user}',false)`);
  try { return await db.query(sql, params); }
  finally { await db.exec("select set_config('request.jwt.claim.sub','',false)"); }
}

test('accepted requests create a three-person team led by the sender', async () => {
  await db.exec(`
    create schema auth; create schema app_private;
    create role anon; create role authenticated;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    create table public.member_profiles(id uuid primary key,full_name text not null);
    create table public.team_requests(id uuid primary key default gen_random_uuid(),sender_id uuid not null,
      recipient_id uuid not null,status text not null default 'pending',created_at timestamptz default now(),
      responded_at timestamptz);
    create table public.jam_teams(id uuid primary key default gen_random_uuid(),name text not null,
      created_at timestamptz default now(),updated_at timestamptz default now());
    create table public.jam_team_members(user_id uuid primary key references public.member_profiles(id),
      team_id uuid not null references public.jam_teams(id),joined_at timestamptz default now());
    create table public.game_submissions(id uuid primary key default gen_random_uuid(),team_id uuid,
      submitter_id uuid);
    create function public.showdown_phase() returns text language sql stable as $$ select 'waiting'::text $$;
    create function app_private.member_allowed(p_id uuid) returns boolean language sql stable as $$ select true $$;
    create function app_private.showdown_eligible(p_id uuid) returns boolean language sql stable as $$ select true $$;
    insert into public.member_profiles(id,full_name) values
      ('${leader}','First Sender'),('${second}','Second Builder'),('${third}','Third Builder'),
      ('${fourth}','Fourth Builder'),('${fifth}','Fifth Builder');
  `);
  const migration = await readFile(new URL('../supabase/migrations/20270103006000_team_leadership.sql', import.meta.url), 'utf8');
  await db.exec(migration);
  await db.exec(`create trigger form_team_after_accept after update of status on public.team_requests
    for each row when (new.status='accepted') execute function public.form_team_from_request()`);
  const invite = async (sender, recipient) => {
    const { rows } = await asUser(sender, 'insert into public.team_requests(sender_id,recipient_id) values($1,$2) returning id', [sender,recipient]);
    await asUser(recipient, "update public.team_requests set status='accepted' where id=$1", [rows[0].id]);
  };
  await invite(leader, second);
  let { rows } = await asUser(leader, 'select public.my_jam_team() as team');
  let team = rows[0].team;
  assert.equal(team.leader_id, leader);
  assert.equal(team.members.length, 2);
  await assert.rejects(invite(second, third), /Only the team leader/);
  await invite(leader, third);
  ({ rows } = await asUser(leader, 'select public.my_jam_team() as team'));
  team = rows[0].team;
  assert.equal(team.members.length, 3);
  await assert.rejects(invite(leader, fourth), /at most three/);
  await assert.rejects(db.query('insert into public.jam_team_members(user_id,team_id) values($1,$2)', [fourth,team.id]), /at most three/);
  await assert.rejects(asUser(second, 'select public.manage_jam_team_member($1,$2,$3)', [team.id,third,'remove']), /Only the leader/);
  await asUser(third, 'select public.manage_jam_team_member($1,$2,$3)', [team.id,third,'leave']);
  await asUser(leader, 'select public.manage_jam_team_member($1,$2,$3)', [team.id,second,'remove']);
  await assert.rejects(asUser(leader, 'select public.manage_jam_team_member($1,$2,$3)', [team.id,leader,'leave']), /leader cannot leave/);
  await invite(leader, fifth);
  ({ rows } = await asUser(leader, 'select public.my_jam_team() as team'));
  assert.equal(rows[0].team.members.length, 2);
  await db.query('insert into public.game_submissions(team_id,submitter_id) values($1,$2)', [team.id,leader]);
  await assert.rejects(asUser(leader, 'select public.manage_jam_team_member($1,$2,$3)', [team.id,fifth,'remove']), /rosters are locked/);
  await assert.rejects(invite(leader, fourth), /rosters are locked/);
});
