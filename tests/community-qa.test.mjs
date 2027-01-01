import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('Q&A ownership, organizer authority, votes, reports, and private support', async () => {
  const db = new PGlite();
  const admin = '00000000-0000-4000-8000-000000000001';
  const member = '00000000-0000-4000-8000-000000000002';
  const other = '00000000-0000-4000-8000-000000000003';
  const identity = async (id) => { await db.exec(`reset role; set request.jwt.claim.sub='${id}'; set role authenticated;`); };
  try {
    await db.exec(`
      create role authenticated; create role anon;
      create schema auth; create schema app_private; create schema storage;
      create function auth.uid() returns uuid language sql stable as
        $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      create table auth.users(id uuid primary key);
      create table public.member_profiles(id uuid primary key,full_name text,avatar_path text);
      create table public.member_admins(user_id uuid primary key);
      create function app_private.member_allowed(p_id uuid) returns boolean language sql stable as
        $$select exists(select 1 from public.member_profiles where id=p_id)$$;
      create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
      create table storage.objects(bucket_id text,name text);
      insert into auth.users values('${admin}'),('${member}'),('${other}');
      insert into public.member_profiles values('${admin}','Organizer',null),('${member}','Builder One',null),('${other}','Builder Two',null);
      insert into public.member_admins values('${admin}');
    `);
    await db.exec(await readFile(new URL('../supabase/migrations/20270103000000_community_qa.sql', import.meta.url), 'utf8'));
    await db.exec(await readFile(new URL('../supabase/migrations/20270103001000_community_qa_integrity.sql', import.meta.url), 'utf8'));
    await db.exec(await readFile(new URL('../supabase/migrations/20270103002000_community_qa_review.sql', import.meta.url), 'utf8'));
    await db.exec(await readFile(new URL('../supabase/migrations/20270103003000_community_qa_notifications.sql', import.meta.url), 'utf8'));
    await identity(member);
    const category = (await db.query('select public.qa_categories_list() as data')).rows[0].data[0].id;
    const question = (await db.query('select public.qa_save_question($1,$2,$3,$4,$5) as id',
      [null, category, 'How do I submit my game?', 'I need to know which link should be used for my game.', []])).rows[0].id;
    await assert.rejects(db.query('select public.qa_save_question($1,$2,$3,$4,$5)',
      [null, category, 'Payment issue details', 'My email is person@example.com, please check this.', []]), /private/);
    const feed = (await db.query('select public.qa_feed() as data')).rows[0].data;
    assert.equal(feed[0].id, question);
    await assert.rejects(db.query('select public.qa_save_answer($1,$2,$3,$4)',
      [null, question, 'Official answer', true]), /Organizer access required/);
    const ticket = (await db.query('select public.qa_support_send($1,$2,$3,$4) as id',
      [null, 'Payment question', 'I need help with my account.', []])).rows[0].id;
    await identity(other);
    assert.equal((await db.query('select public.qa_support_list() as data')).rows[0].data.length, 0);
    await assert.rejects(db.query('select public.qa_support_detail($1)', [ticket]), /Ticket unavailable/);
    await assert.rejects(db.query('select public.qa_save_question($1,$2,$3,$4,$5)',
      [question, category, 'Changed by stranger', 'I am trying to edit another member question.', []]), /Question cannot be edited/);
    const answer = (await db.query('select public.qa_save_answer($1,$2,$3,$4) as id',
      [null, question, 'Use the itch.io page link.', false])).rows[0].id;
    await identity(member);
    await db.query('select public.qa_vote($1,$2)', [answer, true]);
    await db.query('select public.qa_vote($1,$2)', [answer, true]);
    assert.equal((await db.query('select public.qa_answers_list($1) as data', [question])).rows[0].data[0].vote_count, 1);
    await db.query('select public.qa_accept($1,$2)', [question, answer]);
    assert.equal((await db.query('select public.qa_detail($1) as data', [question])).rows[0].data.status, 'resolved');
    await assert.rejects(db.query('select public.qa_admin_action($1,$2)', ['pin', question]), /Organizer access required/);
    await identity(admin);
    await db.query('select public.qa_admin_action($1,$2)', ['pin', question]);
    assert.equal((await db.query('select public.qa_detail($1) as data', [question])).rows[0].data.pinned, true);
    await db.query('select public.qa_admin_action($1,$2)', ['hide_answer', answer]);
    const afterHide = (await db.query('select public.qa_detail($1) as data', [question])).rows[0].data;
    assert.equal(afterHide.answer_count, 0);
    assert.equal(afterHide.status, 'open');
    await assert.rejects(db.query('select public.qa_admin_action($1,$2)', ['hide_answer', answer]), /Answer unavailable/);
    assert.equal((await db.query('select public.qa_support_detail($1) as data', [ticket])).rows[0].data.subject, 'Payment question');
    await db.query('select public.qa_support_send($1,$2,$3,$4)', [ticket, null, 'Please send us the transaction time.', []]);
    await identity(member);
    assert.equal((await db.query('select public.qa_support_detail($1) as data', [ticket])).rows[0].data.messages.length, 2);
    const notifications = (await db.query('select public.qa_notification_snapshot() as data')).rows[0].data;
    assert.ok(notifications.some((item) => item.kind === 'support'));
    await assert.rejects(db.query('select * from public.qa_support_messages'), /permission denied/);
  } finally { await db.close(); }
});
