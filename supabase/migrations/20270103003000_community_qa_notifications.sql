-- Group bursts of answers on the same discussion and cap daily inbox growth.
create or replace function app_private.qa_notify(p_user uuid,p_key text,p_kind text,p_question uuid,p_title text)
 returns void language plpgsql security definer set search_path='' as $$
declare grouped_key text;
begin
 if p_user is null then return; end if;
 if (select count(*) from public.qa_notifications where user_id=p_user and created_at>now()-interval '1 day')>=60 then return; end if;
 grouped_key:=case when p_kind='answer' and p_question is not null
   then 'answer:'||p_question||':'||date_trunc('minute',now())::text else p_key end;
 insert into public.qa_notifications(user_id,event_key,kind,question_id,title)
 values(p_user,grouped_key,p_kind,p_question,left(p_title,140)) on conflict(user_id,event_key) do nothing;
end; $$;
