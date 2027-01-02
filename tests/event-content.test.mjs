import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('prompt drafts stay private, schedules reveal on server time, announcements expire', async () => {
  const db = new PGlite();
  const admin = '00000000-0000-4000-8000-000000000001';
  const member = '00000000-0000-4000-8000-000000000002';
  try {
    await db.exec(`
      create role authenticated; create role anon;
      create schema auth; create schema app_private; create schema storage;
      create function auth.uid() returns uuid language sql stable as
        $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      create table auth.users(id uuid primary key);
      create table public.member_profiles(id uuid primary key);
      create table public.member_admins(user_id uuid primary key);
      create function app_private.member_allowed(p_id uuid) returns boolean language sql stable as
        $$select exists(select 1 from public.member_profiles where id=p_id)$$;
      create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
      create table storage.objects(bucket_id text,name text);
      create function storage.foldername(p_name text) returns text[] language sql immutable as
        $$select string_to_array(p_name,'/')$$;
      insert into auth.users values('${admin}'),('${member}');
      insert into public.member_profiles values('${admin}'),('${member}');
      insert into public.member_admins values('${admin}');
    `);
    await db.exec(await readFile(new URL('../supabase/migrations/20270102005000_event_content.sql', import.meta.url), 'utf8'));
    await db.exec(await readFile(new URL('../supabase/migrations/20270102011000_prompt_structured_scoring.sql', import.meta.url), 'utf8'));
    await db.exec(await readFile(new URL('../supabase/migrations/20270103005000_prompt_schedule_preview_confirmation.sql', import.meta.url), 'utf8'));
    await db.exec(`set request.jwt.claim.sub='${admin}'; set role authenticated;`);
    const document = { title: 'The secret theme', subtitle: 'Build a playful world', blocks: [{ type: 'heading', text: 'The secret theme' }, { type: 'paragraph', text: 'Make something wild.' }] };
    await assert.rejects(db.query('select public.save_event_prompt_draft($1,$2,$3,$4)',
      [JSON.stringify(document), JSON.stringify({ text_color: '#ffffff', gradient_start: '#ffe585' }), 'Reveal soon', 0]), /low-contrast/);
    const saved = await db.query('select public.save_event_prompt_draft($1,$2,$3,$4) as revision', [JSON.stringify(document), '{}', 'Reveal soon', 0]);
    assert.equal(saved.rows[0].revision, 1);
    const revealAt = new Date(Date.now() + 60_000).toISOString();
    await assert.rejects(db.query('select public.schedule_event_prompt_preview($1,$2)', [revealAt, 0]), /changed since preview/);
    const scheduled = await db.query('select public.schedule_event_prompt_preview($1,$2) as version', [revealAt, 1]);
    assert.equal(scheduled.rows[0].version, 1);
    await db.exec(`reset role; set request.jwt.claim.sub='${member}'; set role authenticated;`);
    await assert.rejects(db.query('select public.schedule_event_prompt_preview($1,$2)', [revealAt, 2]), /Admin access required/);
    const locked = await db.query('select public.event_public_snapshot() as value');
    assert.equal(locked.rows[0].value.prompt, null);
    const hiddenDocument = await db.query('select public.event_prompt_document() as value');
    assert.equal(hiddenDocument.rows[0].value, null);
    await assert.rejects(db.query('select public.event_admin_state()'), /Admin access required/);
    await db.exec('reset role; update public.event_prompt_state set publish_at=now()-interval \'1 second\';');
    await db.exec(`set role authenticated; set request.jwt.claim.sub='${member}';`);
    const published = await db.query('select public.event_prompt_document() as value');
    assert.equal(published.rows[0].value.document.title, 'The secret theme');
    await db.exec(`reset role; set request.jwt.claim.sub='${admin}'; set role authenticated;`);
    const scored = { ...document, scoring_mode: 'weights', blocks: [
      { type: 'deliverable', text: 'Playable game', description: 'Add an itch.io link', mandatory: true },
      { type: 'criterion', text: 'Creativity', points: 60 },
      { type: 'criterion', text: 'Polish', points: 40 },
    ] };
    await assert.rejects(db.query('select public.save_event_prompt_draft($1,$2,$3,$4)',
      [JSON.stringify({ ...scored, blocks: scored.blocks.slice(0, 2) }), '{}', 'Reveal soon', 2]), /Invalid prompt document/);
    await db.query('select public.save_event_prompt_draft($1,$2,$3,$4)',
      [JSON.stringify(scored), '{}', 'Reveal soon', 2]);
    const unchanged = await db.query('select public.event_prompt_document() as value');
    assert.equal(unchanged.rows[0].value.document.title, 'The secret theme');
    assert.equal(unchanged.rows[0].value.document.blocks.length, 2);
    const announcement = await db.query('select public.manage_event_announcement($1,$2,$3) as id', ['publish', null, JSON.stringify({ title: 'Welcome', description: 'The jam starts soon.', importance: 'important' })]);
    await db.exec(`reset role; set request.jwt.claim.sub='${member}'; set role authenticated;`);
    const visible = await db.query('select public.event_public_snapshot() as value');
    assert.equal(visible.rows[0].value.announcements.length, 1);
    await db.query('select public.mark_event_announcements($1,$2)', [[announcement.rows[0].id], true]);
    const dismissed = await db.query('select public.event_public_snapshot() as value');
    assert.ok(dismissed.rows[0].value.announcements[0].dismissed_at);
    await db.exec('reset role; update public.event_announcements set publish_at=now()-interval \'8 days\',expires_at=now()-interval \'1 day\';');
    await db.exec(`set role authenticated; set request.jwt.claim.sub='${member}';`);
    const expired = await db.query('select public.event_public_snapshot() as value');
    assert.equal(expired.rows[0].value.announcements.length, 0);
  } finally { await db.close(); }
});
