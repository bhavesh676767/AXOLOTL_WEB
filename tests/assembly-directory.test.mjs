import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('directory pages, masking, search and registration states work in isolated Postgres', async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role authenticated;
      create role anon;
      create schema auth;
      create schema app_private;
      create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      create table auth.users(id uuid primary key,email text);
      create table public.member_profiles(id uuid primary key,full_name text,bio text,skill_level text,avatar_path text,social_links text[],profile_color text,created_at timestamptz);
      create table public.member_private(user_id uuid primary key,age smallint,phone text,show_contact_preview boolean);
      create table public.member_admins(user_id uuid primary key);
      create table public.member_referrals(referred_id uuid primary key,referrer_id uuid,joined_at timestamptz);
      create table public.registration_payments(user_id uuid primary key,status text);
      create table public.jam_teams(id uuid primary key,name text);
      create table public.jam_team_members(user_id uuid primary key,team_id uuid);
      create function app_private.member_allowed(p_id uuid) returns boolean language sql stable as $$select exists(select 1 from public.member_profiles where id=p_id)$$;
      grant usage on schema public to authenticated;
      grant usage on schema auth to authenticated;
      grant select, insert, update on public.member_profiles to authenticated;
      grant execute on function auth.uid() to authenticated;
      insert into auth.users select ('00000000-0000-4000-8000-' || lpad(n::text,12,'0'))::uuid,'person'||n||'@example.test' from generate_series(1,500) n;
      insert into public.member_profiles select id,case when right(id::text,12)='000000000001' then 'Alice Builder' else 'Builder '||right(id::text,12) end,'bio','himothy',null,array[]::text[],'#cccccc',now()-(right(id::text,12)::int * interval '1 minute') from auth.users;
      insert into public.member_private select id,18,'+911234567890',false from auth.users;
      insert into public.registration_payments select id,case when right(id::text,12)='000000000002' then 'paid' else 'pending' end from auth.users;
      insert into public.member_admins values ('00000000-0000-4000-8000-000000000003');
      insert into public.jam_teams values ('10000000-0000-4000-8000-000000000001','Test Team');
      insert into public.jam_team_members values ('00000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001');
    `);
    await db.exec(await readFile(new URL('../supabase/migrations/20270102000000_assembly_directory_page.sql', import.meta.url), 'utf8'));
    await db.exec(await readFile(new URL('../supabase/migrations/20270102001000_assembly_directory_team_join.sql', import.meta.url), 'utf8'));
    await db.exec(await readFile(new URL('../supabase/migrations/20270102002000_assembly_directory_literal_search.sql', import.meta.url), 'utf8'));
    await db.exec(await readFile(new URL('../supabase/migrations/20270102003000_member_activity.sql', import.meta.url), 'utf8'));
    await db.exec(await readFile(new URL('../supabase/migrations/20270103007000_member_skill_tags.sql', import.meta.url), 'utf8'));
    await db.exec("insert into public.member_activity(user_id,last_active_at) values ('00000000-0000-4000-8000-000000000002',now()),('00000000-0000-4000-8000-000000000004',now()-interval '1 hour');");
    await db.exec("set request.jwt.claim.sub='00000000-0000-4000-8000-000000000001'; set role authenticated;");
    await db.query('select public.touch_my_activity()');
    await assert.rejects(db.query("insert into public.member_profiles(id,full_name) values('00000000-0000-4000-8000-000000000999','New Builder')"), /between 5 and 12/);
    await assert.rejects(db.query("update public.member_profiles set skills=array['React','Unity'] where full_name='Alice Builder'"), /between 5 and 12/);
    await assert.rejects(db.query("update public.member_profiles set skills=array['React','react','Unity','Art','Music'] where full_name='Alice Builder'"), /unique/);
    await db.query("update public.member_profiles set skills=array['React','Unity','Pixel Art','Music','Writing'] where full_name='Alice Builder'");
    const tagged = await db.query('select skills from public.assembly_directory_activity_v2(0,24,$1,$2) where full_name=$3', ['', 'active', 'Alice Builder']);
    assert.deepEqual(tagged.rows[0].skills, ['React','Unity','Pixel Art','Music','Writing']);
    const first = await db.query('select * from public.assembly_directory_activity(0,24,$1,$2)', ['', 'active']);
    assert.equal(first.rows.length, 24);
    assert.ok(first.rows[0].last_active_at);
    const paid = first.rows.find((row) => row.full_name === 'Builder 000000000002');
    assert.equal(paid.registration_status, 'paid');
    assert.equal(paid.team_name, 'Test Team');
    assert.equal(paid.email_display, null);
    assert.equal(first.rows.find((row) => row.full_name === 'Alice Builder').email_display, 'person1@example.test');
    const second = await db.query('select * from public.assembly_directory_activity(24,24,$1,$2)', ['', 'active']);
    assert.equal(second.rows.length, 24);
    assert.notEqual(first.rows[0].id, second.rows[0].id);
    const search = await db.query('select * from public.assembly_directory_activity(0,24,$1,$2)', ['Alice', 'active']);
    assert.equal(search.rows.length, 1);
    const literal = await db.query('select * from public.assembly_directory_activity(0,24,$1,$2)', ['%', 'active']);
    assert.equal(literal.rows.length, 0);
    const names = await db.query('select full_name from public.assembly_directory_activity(0,3,$1,$2)', ['', 'name']);
    assert.equal(names.rows[0].full_name, 'Alice Builder');
    const newest = await db.query('select full_name from public.assembly_directory_activity(0,3,$1,$2)', ['', 'newest']);
    assert.equal(newest.rows[0].full_name, 'Alice Builder');
    await db.exec("reset role; set request.jwt.claim.sub='00000000-0000-4000-8000-000000000003'; set role authenticated;");
    const admin = await db.query('select email_display from public.assembly_directory_activity(0,3,$1,$2) where id=$3', ['', 'active', '00000000-0000-4000-8000-000000000002']);
    assert.equal(admin.rows[0].email_display, 'person2@example.test');
    await db.exec('reset role; set role anon;');
    await assert.rejects(db.query('select public.touch_my_activity()'), /permission denied/);
    await db.exec("reset role; set request.jwt.claim.sub='00000000-0000-4000-8000-000000000001'; set role authenticated;");
    for (const clients of [50, 100, 250, 500]) {
      const started = performance.now();
      const durations = await Promise.all(Array.from({ length: clients }, async () => {
        const one = performance.now();
        const result = await db.query('select id,full_name,registration_status from public.assembly_directory_activity(0,24,$1,$2)', ['', 'active']);
        assert.equal(result.rows.length, 24);
        return performance.now() - one;
      }));
      durations.sort((a, b) => a - b);
      console.log(`isolated-db simulated-clients=${clients} total-ms=${Math.round(performance.now() - started)} p50-ms=${Math.round(durations[Math.floor(clients * .5)])} p95-ms=${Math.round(durations[Math.floor(clients * .95)])}`);
    }
  } finally { await db.close(); }
});
