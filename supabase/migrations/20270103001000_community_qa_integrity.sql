-- Keep status and cached counts coherent when moderators hide an answer.
create or replace function public.qa_admin_action(p_action text,p_target uuid,p_value text default null) returns void language plpgsql security definer set search_path='' as $$
declare actor uuid := (select auth.uid()); owner uuid; question uuid;
begin
 if not app_private.qa_admin(actor) then raise exception 'Organizer access required' using errcode='42501'; end if;
 if p_action in ('pin','unpin','faq','unfaq','resolve','reopen','awaiting','lock','archive') then
  select author_id into owner from public.qa_questions where id=p_target for update;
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
   accepted_answer_id=case when accepted_answer_id=p_target then null else accepted_answer_id end,
   status=case when status='locked' then status when answer_count<=1 then 'open' else status end
   where id=question; end if;
 elsif p_action='hide_reply' then
  update public.qa_replies set hidden_at=now() where id=p_target and hidden_at is null;
  if not found then raise exception 'Reply unavailable'; end if;
 elsif p_action in ('review_report','dismiss_report') then
  update public.qa_reports set status=case when p_action='review_report' then 'reviewed' else 'dismissed' end,reviewed_at=now() where id=p_target and status='open';
  if not found then raise exception 'Report unavailable'; end if;
 else raise exception 'Invalid organizer action'; end if;
 insert into public.qa_admin_audit(actor_id,action,target_id,detail) values(actor,p_action,p_target,jsonb_build_object('value',left(coalesce(p_value,''),200)));
end; $$;
