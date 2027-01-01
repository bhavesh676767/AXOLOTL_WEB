-- Community questions use RPCs as the only client write/read surface. Tables are
-- private under RLS so callers cannot forge organizer flags or private tickets.
create table public.qa_categories (
  id uuid primary key default gen_random_uuid(), name text not null unique,
  position integer not null default 0, active boolean not null default true
);
insert into public.qa_categories(name,position) values
 ('General',1),('Registration & Payments',2),('Teams & Assembly',3),
 ('Game Jam Prompt',4),('Submissions',5),('Rules & Judging',6),
 ('Technical Support',7),('Other',8);

create table public.qa_questions (
 id uuid primary key default gen_random_uuid(), author_id uuid not null references auth.users(id) on delete cascade,
 category_id uuid not null references public.qa_categories(id), title text not null, body text not null,
 status text not null default 'open' check(status in ('open','awaiting','answered','resolved','locked')),
 pinned boolean not null default false, faq boolean not null default false, archived_at timestamptz,
 accepted_answer_id uuid, answer_count integer not null default 0, helpful_count integer not null default 0,
 official_count integer not null default 0, created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(), last_activity_at timestamptz not null default now(), edited_at timestamptz,
 search_vector tsvector generated always as (to_tsvector('english',coalesce(title,'') || ' ' || coalesce(body,''))) stored,
 check(char_length(trim(title)) between 8 and 140), check(char_length(trim(body)) between 20 and 8000)
);
create index qa_questions_recent_idx on public.qa_questions(pinned desc,last_activity_at desc,id desc) where archived_at is null;
create index qa_questions_author_idx on public.qa_questions(author_id,created_at desc);
create index qa_questions_status_idx on public.qa_questions(status,created_at desc) where archived_at is null;
create index qa_questions_category_idx on public.qa_questions(category_id,created_at desc) where archived_at is null;
create index qa_questions_search_idx on public.qa_questions using gin(search_vector);

create table public.qa_answers (
 id uuid primary key default gen_random_uuid(), question_id uuid not null references public.qa_questions(id) on delete cascade,
 author_id uuid not null references auth.users(id) on delete cascade, body text not null,
 official boolean not null default false, pinned boolean not null default false, hidden_at timestamptz,
 vote_count integer not null default 0, created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(), edited_at timestamptz,
 check(char_length(trim(body)) between 3 and 8000)
);
alter table public.qa_questions add constraint qa_accepted_answer_fk foreign key(accepted_answer_id) references public.qa_answers(id) on delete set null;
create index qa_answers_question_idx on public.qa_answers(question_id,official desc,pinned desc,vote_count desc,created_at) where hidden_at is null;
create table public.qa_answer_votes (
 answer_id uuid not null references public.qa_answers(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade, created_at timestamptz not null default now(),
 primary key(answer_id,user_id)
);
create table public.qa_replies (
 id uuid primary key default gen_random_uuid(), answer_id uuid not null references public.qa_answers(id) on delete cascade,
 author_id uuid not null references auth.users(id) on delete cascade, body text not null,
 hidden_at timestamptz, created_at timestamptz not null default now(), edited_at timestamptz,
 check(char_length(trim(body)) between 2 and 1000)
);
create index qa_replies_answer_idx on public.qa_replies(answer_id,created_at);
create table public.qa_reports (
 id uuid primary key default gen_random_uuid(), reporter_id uuid not null references auth.users(id) on delete cascade,
 target_type text not null check(target_type in ('question','answer','reply')),
 target_id uuid not null, reason text not null check(char_length(trim(reason)) between 5 and 500),
 status text not null default 'open' check(status in ('open','reviewed','dismissed')),
 created_at timestamptz not null default now(), reviewed_at timestamptz,
 unique(reporter_id,target_type,target_id)
);
create index qa_reports_open_idx on public.qa_reports(created_at) where status='open';
create table public.qa_admin_audit (
 id bigint generated always as identity primary key, actor_id uuid not null references auth.users(id),
 action text not null, target_id uuid, detail jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);
create table public.qa_notifications (
 id bigint generated always as identity primary key, user_id uuid not null references auth.users(id) on delete cascade,
 event_key text not null, kind text not null, question_id uuid references public.qa_questions(id) on delete cascade,
 title text not null, created_at timestamptz not null default now(), read_at timestamptz,
 unique(user_id,event_key)
);
create index qa_notifications_user_idx on public.qa_notifications(user_id,created_at desc);

create table public.qa_support_tickets (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade,
 subject text not null check(char_length(trim(subject)) between 5 and 140),
 status text not null default 'open' check(status in ('open','waiting','closed')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index qa_support_owner_idx on public.qa_support_tickets(owner_id,updated_at desc);
create table public.qa_support_messages (
 id uuid primary key default gen_random_uuid(), ticket_id uuid not null references public.qa_support_tickets(id) on delete cascade,
 author_id uuid not null references auth.users(id) on delete cascade, body text not null,
 created_at timestamptz not null default now(),
 check(char_length(trim(body)) between 3 and 4000)
);
create index qa_support_messages_ticket_idx on public.qa_support_messages(ticket_id,created_at);

create table public.qa_media (
 path text primary key, owner_id uuid not null references auth.users(id) on delete cascade,
 question_id uuid references public.qa_questions(id) on delete cascade,
 ticket_id uuid references public.qa_support_tickets(id) on delete cascade,
 byte_size integer not null check(byte_size between 1 and 2097152),
 width integer not null, height integer not null, created_at timestamptz not null default now(),
 check(num_nonnulls(question_id,ticket_id)<=1)
);
create index qa_media_question_idx on public.qa_media(question_id);
create index qa_media_ticket_idx on public.qa_media(ticket_id);
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('qa-media','qa-media',false,2097152,array['image/webp'])
 on conflict(id) do update set public=false,file_size_limit=2097152,allowed_mime_types=array['image/webp'];

do $$ declare t text; begin
 foreach t in array array['qa_categories','qa_questions','qa_answers','qa_answer_votes','qa_replies','qa_reports','qa_admin_audit','qa_notifications','qa_support_tickets','qa_support_messages','qa_media'] loop
   execute format('alter table public.%I enable row level security',t);
   execute format('revoke all on public.%I from public,anon,authenticated',t);
 end loop;
end $$;

create function app_private.qa_admin(p_actor uuid) returns boolean language sql stable security definer set search_path='' as $$
 select p_actor is not null and app_private.member_allowed(p_actor)
 and exists(select 1 from public.member_admins where user_id=p_actor);
$$;
revoke all on function app_private.qa_admin(uuid) from public,anon,authenticated;
create function app_private.qa_member(p_actor uuid) returns boolean language sql stable security definer set search_path='' as $$
 select p_actor is not null and app_private.member_allowed(p_actor)
 and exists(select 1 from public.member_profiles where id=p_actor);
$$;
revoke all on function app_private.qa_member(uuid) from public,anon,authenticated;
create function app_private.qa_media_allowed(p_path text,p_actor uuid) returns boolean language sql stable security definer set search_path='' as $$
 select app_private.qa_member(p_actor) and exists(
 select 1 from public.qa_media m where m.path=p_path and (
  m.owner_id=p_actor or m.question_id is not null and exists(select 1 from public.qa_questions q where q.id=m.question_id and q.archived_at is null)
  or m.ticket_id is not null and (app_private.qa_admin(p_actor) or exists(select 1 from public.qa_support_tickets t where t.id=m.ticket_id and t.owner_id=p_actor))));
$$;
revoke all on function app_private.qa_media_allowed(text,uuid) from public,anon,authenticated;
create policy "Authorized Q&A media" on storage.objects for select to authenticated
 using(bucket_id='qa-media' and app_private.qa_media_allowed(name,(select auth.uid())));

create function app_private.qa_notify(p_user uuid,p_key text,p_kind text,p_question uuid,p_title text)
 returns void language plpgsql security definer set search_path='' as $$
begin
 if p_user is null then return; end if;
 insert into public.qa_notifications(user_id,event_key,kind,question_id,title)
 values(p_user,p_key,p_kind,p_question,left(p_title,140)) on conflict(user_id,event_key) do nothing;
end; $$;
revoke all on function app_private.qa_notify(uuid,text,text,uuid,text) from public,anon,authenticated;

create function app_private.qa_public_safe(p_text text) returns boolean language sql immutable set search_path='' as $$
 select p_text !~* '[[:alnum:]._%+-]+@[[:alnum:].-]+[.][[:alpha:]]{2,}'
  and p_text !~ '[0-9][0-9 ()+.-]{7,}[0-9]'
  and p_text !~* '(password|one.time password|otp|card number|cvv|transaction (id|reference)|upi id)[[:space:]:=]';
$$;
revoke all on function app_private.qa_public_safe(text) from public,anon,authenticated;

create function public.qa_categories_list() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'position',position,'active',active) order by position,name),'[]'::jsonb)
 from public.qa_categories where app_private.qa_member((select auth.uid())) and (active or app_private.qa_admin((select auth.uid())));
$$;
revoke all on function public.qa_categories_list() from public,anon,authenticated;
grant execute on function public.qa_categories_list() to authenticated;

create function public.qa_feed(p_search text default '',p_category uuid default null,p_filter text default 'all',
 p_sort text default 'latest',p_before timestamptz default null,p_before_pinned boolean default null,
 p_before_score integer default null,p_before_id uuid default null,p_limit integer default 20)
 returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid := (select auth.uid()); result jsonb;
begin
 if not app_private.qa_member(actor) then raise exception 'Member access required' using errcode='42501'; end if;
 if p_filter not in ('all','mine','unanswered','resolved','official','faq') or p_sort not in ('latest','active','helpful','unanswered') then raise exception 'Invalid filter'; end if;
 if length(coalesce(p_search,''))>120 then raise exception 'Search is too long'; end if;
 select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into result from (
  select q.id,q.title,left(q.body,240) as excerpt,q.status,q.pinned,q.faq,q.answer_count,q.helpful_count,q.official_count,
    q.created_at,q.last_activity_at,q.category_id,c.name as category_name,q.author_id,p.full_name as author_name,p.avatar_path as author_avatar,
    (ma.user_id is not null) as author_admin
  from public.qa_questions q join public.qa_categories c on c.id=q.category_id
  join public.member_profiles p on p.id=q.author_id left join public.member_admins ma on ma.user_id=q.author_id
  where q.archived_at is null and app_private.member_allowed(q.author_id)
   and (p_category is null or q.category_id=p_category)
   and (p_filter<>'mine' or q.author_id=actor)
   and (p_filter<>'unanswered' or q.answer_count=0)
   and (p_filter<>'resolved' or q.status='resolved')
   and (p_filter<>'official' or q.official_count>0)
   and (p_filter<>'faq' or q.faq)
   and (p_sort<>'unanswered' or q.answer_count=0)
   and (trim(coalesce(p_search,''))='' or q.search_vector @@ websearch_to_tsquery('english',left(p_search,120)))
   and (p_before is null or (q.pinned::integer,
     case when p_sort='helpful' then q.helpful_count else 0 end,
     case when p_sort='active' then q.last_activity_at else q.created_at end,q.id)
     < (coalesce(p_before_pinned,false)::integer,coalesce(p_before_score,0),p_before,
       coalesce(p_before_id,'00000000-0000-0000-0000-000000000000'::uuid)))
  order by q.pinned desc, case when p_sort='helpful' then q.helpful_count end desc,
   case when p_sort='active' then q.last_activity_at else q.created_at end desc,q.id desc
  limit least(greatest(p_limit,1),30)
 ) x;
 return result;
end; $$;
revoke all on function public.qa_feed(text,uuid,text,text,timestamptz,boolean,integer,uuid,integer) from public,anon,authenticated;
grant execute on function public.qa_feed(text,uuid,text,text,timestamptz,boolean,integer,uuid,integer) to authenticated;

create function public.qa_detail(p_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid := (select auth.uid()); result jsonb;
begin
 if not app_private.qa_member(actor) then raise exception 'Member access required' using errcode='42501'; end if;
 select to_jsonb(x) into result from (
  select q.id,q.title,q.body,q.status,q.pinned,q.faq,q.answer_count,q.helpful_count,q.official_count,q.accepted_answer_id,
   q.author_id,q.category_id,c.name as category_name,q.created_at,q.edited_at,q.last_activity_at,
   p.full_name as author_name,p.avatar_path as author_avatar,(ma.user_id is not null) as author_admin,
   coalesce((select jsonb_agg(jsonb_build_object('path',m.path,'width',m.width,'height',m.height) order by m.created_at)
    from public.qa_media m where m.question_id=q.id),'[]'::jsonb) as attachments
  from public.qa_questions q join public.qa_categories c on c.id=q.category_id
  join public.member_profiles p on p.id=q.author_id left join public.member_admins ma on ma.user_id=q.author_id
  where q.id=p_id and q.archived_at is null and app_private.member_allowed(q.author_id)
 ) x;
 return result;
end; $$;
revoke all on function public.qa_detail(uuid) from public,anon,authenticated;
grant execute on function public.qa_detail(uuid) to authenticated;

create function public.qa_answers_list(p_question uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid := (select auth.uid()); result jsonb;
begin
 if not app_private.qa_member(actor) then raise exception 'Member access required' using errcode='42501'; end if;
 if not exists(select 1 from public.qa_questions where id=p_question and archived_at is null) then return '[]'::jsonb; end if;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.official desc,x.pinned desc,x.vote_count desc,x.created_at),'[]'::jsonb) into result from (
  select a.id,a.question_id,a.author_id,a.body,a.official,a.pinned,a.vote_count,a.created_at,a.edited_at,
   p.full_name as author_name,p.avatar_path as author_avatar,(ma.user_id is not null) as author_admin,
   exists(select 1 from public.qa_answer_votes v where v.answer_id=a.id and v.user_id=actor) as voted,
   coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'author_id',r.author_id,'author_name',rp.full_name,
      'body',r.body,'created_at',r.created_at,'edited_at',r.edited_at) order by r.created_at)
     from public.qa_replies r join public.member_profiles rp on rp.id=r.author_id
     where r.answer_id=a.id and r.hidden_at is null),'[]'::jsonb) as replies
  from public.qa_answers a join public.member_profiles p on p.id=a.author_id left join public.member_admins ma on ma.user_id=a.author_id
  where a.question_id=p_question and a.hidden_at is null and app_private.member_allowed(a.author_id)
  order by a.created_at limit 150
 ) x;
 return result;
end; $$;
revoke all on function public.qa_answers_list(uuid) from public,anon,authenticated;
grant execute on function public.qa_answers_list(uuid) to authenticated;

create function public.qa_suggest(p_text text) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from (
  select q.id,q.title,q.status,q.answer_count from public.qa_questions q
  where app_private.qa_member((select auth.uid())) and q.archived_at is null
   and length(trim(coalesce(p_text,'')))>=4
   and q.search_vector @@ websearch_to_tsquery('english',left(p_text,100))
  order by q.official_count desc,q.helpful_count desc,q.created_at desc limit 5
 ) x;
$$;
revoke all on function public.qa_suggest(text) from public,anon,authenticated;
grant execute on function public.qa_suggest(text) to authenticated;

create function public.qa_save_question(p_id uuid,p_category uuid,p_title text,p_body text,p_images text[] default '{}')
 returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid := (select auth.uid()); target uuid; existing public.qa_questions%rowtype;
begin
 if not app_private.qa_member(actor) then raise exception 'Member access required' using errcode='42501'; end if;
 if not exists(select 1 from public.qa_categories where id=p_category and active) then raise exception 'Choose a category'; end if;
 if char_length(trim(coalesce(p_title,''))) not between 8 and 140 or char_length(trim(coalesce(p_body,''))) not between 20 and 8000 then raise exception 'Check title and description length'; end if;
 if p_body ~ '[<>]' or p_title ~ '[<>]' then raise exception 'HTML is not allowed'; end if;
 if not app_private.qa_public_safe(p_body) or not app_private.qa_public_safe(p_title) then
  raise exception 'This looks private. Please use private support instead'; end if;
 if coalesce(array_length(p_images,1),0)>3 or (select count(distinct x) from unnest(p_images) x)<>coalesce(array_length(p_images,1),0) then raise exception 'Up to three unique images allowed'; end if;
 if p_id is null then
  if (select count(*) from public.qa_questions where author_id=actor and created_at>now()-interval '1 day')>=10
   or exists(select 1 from public.qa_questions where author_id=actor and created_at>now()-interval '30 seconds') then raise exception 'Please wait before asking another question'; end if;
  insert into public.qa_questions(author_id,category_id,title,body) values(actor,p_category,trim(p_title),trim(p_body)) returning id into target;
 else
  select * into existing from public.qa_questions where id=p_id for update;
  if not found or existing.author_id<>actor or existing.archived_at is not null or existing.status='locked' then raise exception 'Question cannot be edited' using errcode='42501'; end if;
  target:=p_id;
  update public.qa_questions set category_id=p_category,title=trim(p_title),body=trim(p_body),edited_at=now(),updated_at=now() where id=target;
 end if;
 if exists(select 1 from unnest(p_images) path where not exists(
  select 1 from public.qa_media m where m.path=path and m.owner_id=actor and (m.question_id is null or m.question_id=target))) then raise exception 'An image is unavailable'; end if;
 update public.qa_media set question_id=null where question_id=target and path<>all(p_images);
 update public.qa_media set question_id=target where path=any(p_images) and owner_id=actor;
 return target;
end; $$;
revoke all on function public.qa_save_question(uuid,uuid,text,text,text[]) from public,anon,authenticated;
grant execute on function public.qa_save_question(uuid,uuid,text,text,text[]) to authenticated;

create function public.qa_save_answer(p_id uuid,p_question uuid,p_body text,p_official boolean default false)
 returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid := (select auth.uid()); target uuid; q public.qa_questions%rowtype; existing public.qa_answers%rowtype; organizer boolean := app_private.qa_admin((select auth.uid()));
begin
 if not app_private.qa_member(actor) then raise exception 'Member access required' using errcode='42501'; end if;
 if char_length(trim(coalesce(p_body,''))) not between 3 and 8000 or p_body ~ '[<>]' then raise exception 'Check answer content'; end if;
 if not app_private.qa_public_safe(p_body) then raise exception 'This looks private. Please use private support instead'; end if;
 if p_official and not organizer then raise exception 'Organizer access required' using errcode='42501'; end if;
 select * into q from public.qa_questions where id=p_question for update;
 if not found or q.archived_at is not null or q.status='locked' then raise exception 'Discussion is closed'; end if;
 if p_id is null then
  if (select count(*) from public.qa_answers where author_id=actor and created_at>now()-interval '1 day')>=30
   or exists(select 1 from public.qa_answers where author_id=actor and created_at>now()-interval '10 seconds') then raise exception 'Please wait before answering again'; end if;
  insert into public.qa_answers(question_id,author_id,body,official) values(p_question,actor,trim(p_body),p_official) returning id into target;
  update public.qa_questions set answer_count=answer_count+1,official_count=official_count+(case when p_official then 1 else 0 end),
   status=case when status in ('open','awaiting') then 'answered' else status end,last_activity_at=now() where id=p_question;
  if q.author_id<>actor then perform app_private.qa_notify(q.author_id,'answer:'||target,'answer',p_question,case when p_official then 'An organizer answered your question' else 'Someone answered your question' end); end if;
 else
  select * into existing from public.qa_answers where id=p_id and question_id=p_question for update;
  if not found or existing.hidden_at is not null or existing.author_id<>actor then raise exception 'Answer cannot be edited' using errcode='42501'; end if;
  target:=p_id;
  update public.qa_answers set body=trim(p_body),edited_at=now(),updated_at=now(),official=(official or p_official) where id=target;
  if p_official and not existing.official then update public.qa_questions set official_count=official_count+1 where id=p_question; end if;
 end if;
 return target;
end; $$;
revoke all on function public.qa_save_answer(uuid,uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.qa_save_answer(uuid,uuid,text,boolean) to authenticated;

create function public.qa_vote(p_answer uuid,p_vote boolean) returns void language plpgsql security definer set search_path='' as $$
declare actor uuid := (select auth.uid()); item public.qa_answers%rowtype; changed integer;
begin
 if not app_private.qa_member(actor) then raise exception 'Member access required' using errcode='42501'; end if;
 select a.* into item from public.qa_answers a join public.qa_questions q on q.id=a.question_id where a.id=p_answer and a.hidden_at is null and q.archived_at is null and q.status<>'locked';
 if not found or item.author_id=actor then raise exception 'Vote unavailable'; end if;
 if p_vote then insert into public.qa_answer_votes(answer_id,user_id) values(p_answer,actor) on conflict do nothing;
 else delete from public.qa_answer_votes where answer_id=p_answer and user_id=actor; end if;
 get diagnostics changed=row_count;
 if changed=1 then
  update public.qa_answers set vote_count=greatest(0,vote_count+(case when p_vote then 1 else -1 end)) where id=p_answer;
  update public.qa_questions set helpful_count=greatest(0,helpful_count+(case when p_vote then 1 else -1 end)) where id=item.question_id;
 end if;
end; $$;
revoke all on function public.qa_vote(uuid,boolean) from public,anon,authenticated;
grant execute on function public.qa_vote(uuid,boolean) to authenticated;

create function public.qa_accept(p_question uuid,p_answer uuid) returns void language plpgsql security definer set search_path='' as $$
declare actor uuid := (select auth.uid()); q public.qa_questions%rowtype; answer_author uuid;
begin
 if not app_private.qa_member(actor) then raise exception 'Member access required' using errcode='42501'; end if;
 select * into q from public.qa_questions where id=p_question for update;
 if not found or q.author_id<>actor or q.status='locked' or q.archived_at is not null then raise exception 'Cannot accept answer' using errcode='42501'; end if;
 if p_answer is not null then
  select author_id into answer_author from public.qa_answers where id=p_answer and question_id=p_question and hidden_at is null;
  if not found then raise exception 'Answer unavailable'; end if;
 end if;
 update public.qa_questions set accepted_answer_id=p_answer,status=case when p_answer is null then 'open' else 'resolved' end,updated_at=now() where id=p_question;
 if p_answer is not null and q.accepted_answer_id is distinct from p_answer and answer_author<>actor then
  perform app_private.qa_notify(answer_author,'accepted:'||p_answer,'accepted',p_question,'Your answer was accepted');
 end if;
end; $$;
revoke all on function public.qa_accept(uuid,uuid) from public,anon,authenticated;
grant execute on function public.qa_accept(uuid,uuid) to authenticated;

create function public.qa_reply(p_id uuid,p_answer uuid,p_body text) returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid := (select auth.uid()); target uuid; owner uuid;
begin
 if not app_private.qa_member(actor) then raise exception 'Member access required' using errcode='42501'; end if;
 if char_length(trim(coalesce(p_body,''))) not between 2 and 1000 or p_body ~ '[<>]' then raise exception 'Check reply content'; end if;
 if not app_private.qa_public_safe(p_body) then raise exception 'This looks private. Please use private support instead'; end if;
 select a.author_id into owner from public.qa_answers a join public.qa_questions q on q.id=a.question_id
  where a.id=p_answer and a.hidden_at is null and q.archived_at is null and q.status<>'locked';
 if not found then raise exception 'Discussion is closed'; end if;
 if p_id is null then
  if (select count(*) from public.qa_replies where answer_id=p_answer and hidden_at is null)>=8 then raise exception 'Reply limit reached'; end if;
  if exists(select 1 from public.qa_replies where author_id=actor and created_at>now()-interval '10 seconds') then raise exception 'Please wait before replying'; end if;
  insert into public.qa_replies(answer_id,author_id,body) values(p_answer,actor,trim(p_body)) returning id into target;
 else
  update public.qa_replies set body=trim(p_body),edited_at=now() where id=p_id and answer_id=p_answer and author_id=actor and hidden_at is null returning id into target;
  if target is null then raise exception 'Reply cannot be edited' using errcode='42501'; end if;
 end if;
 return target;
end; $$;
revoke all on function public.qa_reply(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.qa_reply(uuid,uuid,text) to authenticated;

create function public.qa_report(p_type text,p_target uuid,p_reason text) returns void language plpgsql security definer set search_path='' as $$
declare actor uuid := (select auth.uid()); owner uuid;
begin
 if not app_private.qa_member(actor) then raise exception 'Member access required' using errcode='42501'; end if;
 if char_length(trim(coalesce(p_reason,''))) not between 5 and 500 then raise exception 'Add a short reason'; end if;
 if p_type='question' then select author_id into owner from public.qa_questions where id=p_target and archived_at is null;
 elsif p_type='answer' then select a.author_id into owner from public.qa_answers a join public.qa_questions q on q.id=a.question_id where a.id=p_target and a.hidden_at is null and q.archived_at is null;
 elsif p_type='reply' then select r.author_id into owner from public.qa_replies r join public.qa_answers a on a.id=r.answer_id join public.qa_questions q on q.id=a.question_id where r.id=p_target and r.hidden_at is null and q.archived_at is null;
 else raise exception 'Invalid report type'; end if;
 if owner is null or owner=actor then raise exception 'Report unavailable'; end if;
 insert into public.qa_reports(reporter_id,target_type,target_id,reason) values(actor,p_type,p_target,trim(p_reason)) on conflict(reporter_id,target_type,target_id) do nothing;
end; $$;
revoke all on function public.qa_report(text,uuid,text) from public,anon,authenticated;
grant execute on function public.qa_report(text,uuid,text) to authenticated;

create function public.qa_admin_action(p_action text,p_target uuid,p_value text default null) returns void language plpgsql security definer set search_path='' as $$
declare actor uuid := (select auth.uid()); owner uuid; question uuid; prior text;
begin
 if not app_private.qa_admin(actor) then raise exception 'Organizer access required' using errcode='42501'; end if;
 if p_action in ('pin','unpin','faq','unfaq','resolve','reopen','awaiting','lock','archive') then
  select author_id,status into owner,prior from public.qa_questions where id=p_target for update;
  if not found then raise exception 'Question unavailable'; end if;
  update public.qa_questions set
   pinned=case when p_action='pin' then true when p_action='unpin' then false else pinned end,
   faq=case when p_action='faq' then true when p_action='unfaq' then false else faq end,
   status=case when p_action='resolve' then 'resolved' when p_action='reopen' then 'open' when p_action='awaiting' then 'awaiting' when p_action='lock' then 'locked' else status end,
   archived_at=case when p_action='archive' then now() else archived_at end,updated_at=now() where id=p_target;
  question:=p_target;
  if p_action in ('resolve','reopen','awaiting') then perform app_private.qa_notify(owner,p_action||':'||p_target||':'||date_trunc('minute',now()),p_action,question,
   case when p_action='resolve' then 'An organizer resolved your question' when p_action='reopen' then 'Your question was reopened' else 'An organizer requested more information' end); end if;
 elsif p_action in ('pin_answer','unpin_answer','hide_answer') then
  select question_id into question from public.qa_answers where id=p_target and hidden_at is null for update;
  if not found then raise exception 'Answer unavailable'; end if;
  update public.qa_answers set pinned=case when p_action='pin_answer' then true when p_action='unpin_answer' then false else pinned end,
   hidden_at=case when p_action='hide_answer' then now() else hidden_at end where id=p_target;
  if p_action='hide_answer' then update public.qa_questions set answer_count=greatest(0,answer_count-1),
   official_count=greatest(0,official_count-(select official::integer from public.qa_answers where id=p_target)),
   accepted_answer_id=case when accepted_answer_id=p_target then null else accepted_answer_id end where id=question; end if;
 elsif p_action='hide_reply' then
  update public.qa_replies set hidden_at=now() where id=p_target and hidden_at is null;
  if not found then raise exception 'Reply unavailable'; end if;
 elsif p_action in ('review_report','dismiss_report') then
  update public.qa_reports set status=case when p_action='review_report' then 'reviewed' else 'dismissed' end,reviewed_at=now() where id=p_target and status='open';
  if not found then raise exception 'Report unavailable'; end if;
 else raise exception 'Invalid organizer action'; end if;
 insert into public.qa_admin_audit(actor_id,action,target_id,detail) values(actor,p_action,p_target,jsonb_build_object('value',left(coalesce(p_value,''),200)));
end; $$;
revoke all on function public.qa_admin_action(text,uuid,text) from public,anon,authenticated;
grant execute on function public.qa_admin_action(text,uuid,text) to authenticated;

create function public.qa_admin_categories(p_id uuid,p_name text,p_position integer,p_active boolean) returns void language plpgsql security definer set search_path='' as $$
declare actor uuid := (select auth.uid());
begin
 if not app_private.qa_admin(actor) then raise exception 'Organizer access required' using errcode='42501'; end if;
 if char_length(trim(coalesce(p_name,''))) not between 2 and 50 or p_position not between 0 and 1000 then raise exception 'Check category details'; end if;
 if p_id is null then insert into public.qa_categories(name,position,active) values(trim(p_name),p_position,coalesce(p_active,true));
 else update public.qa_categories set name=trim(p_name),position=p_position,active=p_active where id=p_id;
  if not found then raise exception 'Category unavailable'; end if; end if;
 insert into public.qa_admin_audit(actor_id,action,target_id,detail) values(actor,'category',p_id,jsonb_build_object('name',p_name,'active',p_active));
end; $$;
revoke all on function public.qa_admin_categories(uuid,text,integer,boolean) from public,anon,authenticated;
grant execute on function public.qa_admin_categories(uuid,text,integer,boolean) to authenticated;

create function public.qa_admin_overview() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid := (select auth.uid());
begin
 if not app_private.qa_admin(actor) then raise exception 'Organizer access required' using errcode='42501'; end if;
 return jsonb_build_object(
  'awaiting',(select count(*) from public.qa_questions where status in ('open','awaiting') and official_count=0 and archived_at is null),
  'questions',coalesce((select jsonb_agg(to_jsonb(x)) from (select id,title,status,category_id,answer_count,official_count,pinned,faq,created_at
   from public.qa_questions where archived_at is null order by last_activity_at desc limit 80) x),'[]'::jsonb),
  'reports',coalesce((select jsonb_agg(to_jsonb(r)) from (select id,target_type,target_id,reason,created_at from public.qa_reports where status='open' order by created_at limit 50) r),'[]'::jsonb),
  'tickets',coalesce((select jsonb_agg(to_jsonb(t)) from (select t.id,t.subject,t.status,t.updated_at,p.full_name as owner_name
   from public.qa_support_tickets t join public.member_profiles p on p.id=t.owner_id where t.status<>'closed' order by t.updated_at desc limit 50) t),'[]'::jsonb)
 );
end; $$;
revoke all on function public.qa_admin_overview() from public,anon,authenticated;
grant execute on function public.qa_admin_overview() to authenticated;

create function public.qa_support_list() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid := (select auth.uid());
begin
 if not app_private.qa_member(actor) then raise exception 'Member access required' using errcode='42501'; end if;
 return coalesce((select jsonb_agg(to_jsonb(t) order by t.updated_at desc) from (
  select id,subject,status,created_at,updated_at from public.qa_support_tickets where owner_id=actor order by updated_at desc limit 30
 ) t),'[]'::jsonb);
end; $$;
revoke all on function public.qa_support_list() from public,anon,authenticated;
grant execute on function public.qa_support_list() to authenticated;

create function public.qa_support_detail(p_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid := (select auth.uid()); ticket public.qa_support_tickets%rowtype;
begin
 if not app_private.qa_member(actor) then raise exception 'Member access required' using errcode='42501'; end if;
 select * into ticket from public.qa_support_tickets where id=p_id;
 if not found or (ticket.owner_id<>actor and not app_private.qa_admin(actor)) then raise exception 'Ticket unavailable' using errcode='42501'; end if;
 return jsonb_build_object('id',ticket.id,'subject',ticket.subject,'status',ticket.status,'owner_id',ticket.owner_id,
  'created_at',ticket.created_at,'messages',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'author_id',m.author_id,
   'author_name',p.full_name,'body',m.body,'created_at',m.created_at) order by m.created_at)
   from public.qa_support_messages m join public.member_profiles p on p.id=m.author_id where m.ticket_id=p_id),'[]'::jsonb),
  'attachments',coalesce((select jsonb_agg(jsonb_build_object('path',path,'width',width,'height',height)) from public.qa_media where ticket_id=p_id),'[]'::jsonb));
end; $$;
revoke all on function public.qa_support_detail(uuid) from public,anon,authenticated;
grant execute on function public.qa_support_detail(uuid) to authenticated;

create function public.qa_support_send(p_ticket uuid,p_subject text,p_body text,p_images text[] default '{}') returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid := (select auth.uid()); ticket public.qa_support_tickets%rowtype; target uuid; message uuid;
begin
 if not app_private.qa_member(actor) then raise exception 'Member access required' using errcode='42501'; end if;
 if char_length(trim(coalesce(p_body,''))) not between 3 and 4000 or p_body ~ '[<>]' then raise exception 'Check message content'; end if;
 if coalesce(array_length(p_images,1),0)>3 then raise exception 'Up to three images allowed'; end if;
 if p_ticket is null then
  if char_length(trim(coalesce(p_subject,''))) not between 5 and 140 then raise exception 'Check subject'; end if;
  if (select count(*) from public.qa_support_tickets where owner_id=actor and created_at>now()-interval '1 day')>=5 then raise exception 'Daily support limit reached'; end if;
  insert into public.qa_support_tickets(owner_id,subject) values(actor,trim(p_subject)) returning id into target;
 else
  select * into ticket from public.qa_support_tickets where id=p_ticket for update;
  if not found or (ticket.owner_id<>actor and not app_private.qa_admin(actor)) or ticket.status='closed' then raise exception 'Ticket unavailable' using errcode='42501'; end if;
  target:=p_ticket;
 end if;
 if exists(select 1 from public.qa_support_messages where author_id=actor and created_at>now()-interval '10 seconds') then raise exception 'Please wait before sending again'; end if;
 if exists(select 1 from unnest(p_images) path where not exists(select 1 from public.qa_media m where m.path=path and m.owner_id=actor and m.ticket_id is null and m.question_id is null)) then raise exception 'Image unavailable'; end if;
 insert into public.qa_support_messages(ticket_id,author_id,body) values(target,actor,trim(p_body)) returning id into message;
 update public.qa_media set ticket_id=target where path=any(p_images) and owner_id=actor;
 update public.qa_support_tickets set updated_at=now(),status=case when actor=owner_id then 'open' else 'waiting' end where id=target;
 if actor<>coalesce(ticket.owner_id,actor) then perform app_private.qa_notify(ticket.owner_id,'support:'||message,'support',null,'An organizer replied to your private support request'); end if;
 return target;
end; $$;
revoke all on function public.qa_support_send(uuid,text,text,text[]) from public,anon,authenticated;
grant execute on function public.qa_support_send(uuid,text,text,text[]) to authenticated;

create function public.qa_support_close(p_ticket uuid,p_close boolean) returns void language plpgsql security definer set search_path='' as $$
declare actor uuid := (select auth.uid());
begin
 if not app_private.qa_member(actor) then raise exception 'Member access required' using errcode='42501'; end if;
 update public.qa_support_tickets set status=case when p_close then 'closed' else 'open' end,updated_at=now()
 where id=p_ticket and (owner_id=actor or app_private.qa_admin(actor));
 if not found then raise exception 'Ticket unavailable' using errcode='42501'; end if;
 if app_private.qa_admin(actor) then insert into public.qa_admin_audit(actor_id,action,target_id) values(actor,case when p_close then 'close_ticket' else 'reopen_ticket' end,p_ticket); end if;
end; $$;
revoke all on function public.qa_support_close(uuid,boolean) from public,anon,authenticated;
grant execute on function public.qa_support_close(uuid,boolean) to authenticated;

create function public.qa_notification_snapshot() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc),'[]'::jsonb) from (
  select id,kind,question_id,title,created_at,read_at,
   case when kind='support' then (select ticket_id from public.qa_support_messages m where m.id=substring(event_key from 9)::uuid) end as ticket_id
  from public.qa_notifications
  where user_id=(select auth.uid()) and app_private.qa_member((select auth.uid()))
  order by created_at desc limit 30
 ) x;
$$;
revoke all on function public.qa_notification_snapshot() from public,anon,authenticated;
grant execute on function public.qa_notification_snapshot() to authenticated;
create function public.qa_mark_notifications(p_ids bigint[]) returns void language plpgsql security definer set search_path='' as $$
begin
 if not app_private.qa_member((select auth.uid())) then raise exception 'Member access required' using errcode='42501'; end if;
 update public.qa_notifications set read_at=coalesce(read_at,now()) where id=any(p_ids) and user_id=(select auth.uid());
end; $$;
revoke all on function public.qa_mark_notifications(bigint[]) from public,anon,authenticated;
grant execute on function public.qa_mark_notifications(bigint[]) to authenticated;

create function public.qa_media_upload_allowed() returns boolean language sql stable security definer set search_path='' as $$
 select app_private.qa_member((select auth.uid()))
  and (select count(*) from public.qa_media where owner_id=(select auth.uid()) and created_at>now()-interval '1 day')<12
  and (select count(*) from public.qa_media where owner_id=(select auth.uid()) and question_id is null and ticket_id is null)<6;
$$;
revoke all on function public.qa_media_upload_allowed() from public,anon,authenticated;
grant execute on function public.qa_media_upload_allowed() to authenticated;
