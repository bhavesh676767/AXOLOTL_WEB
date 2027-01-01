create or replace function public.qa_admin_overview() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid := (select auth.uid());
begin
 if not app_private.qa_admin(actor) then raise exception 'Organizer access required' using errcode='42501'; end if;
 return jsonb_build_object(
  'awaiting',(select count(*) from public.qa_questions where status in ('open','awaiting') and official_count=0 and archived_at is null),
  'questions',coalesce((select jsonb_agg(to_jsonb(x)) from (select id,title,status,category_id,answer_count,official_count,pinned,faq,created_at
   from public.qa_questions where archived_at is null order by last_activity_at desc limit 80) x),'[]'::jsonb),
  'reports',coalesce((select jsonb_agg(to_jsonb(r)) from (
   select reports.id,reports.target_type,reports.target_id,reports.reason,reports.created_at,
    case reports.target_type when 'question' then reports.target_id
      when 'answer' then (select a.question_id from public.qa_answers a where a.id=reports.target_id)
      when 'reply' then (select a.question_id from public.qa_replies reply join public.qa_answers a on a.id=reply.answer_id where reply.id=reports.target_id)
    end as question_id
   from public.qa_reports reports where reports.status='open' order by reports.created_at limit 50
  ) r),'[]'::jsonb),
  'tickets',coalesce((select jsonb_agg(to_jsonb(t)) from (select t.id,t.subject,t.status,t.updated_at,p.full_name as owner_name
   from public.qa_support_tickets t join public.member_profiles p on p.id=t.owner_id where t.status<>'closed' order by t.updated_at desc limit 50) t),'[]'::jsonb)
 );
end; $$;
