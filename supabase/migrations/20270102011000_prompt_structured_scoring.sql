-- Structured deliverables and judging criteria share the same safe, text-only
-- document format as the other prompt blocks.
create or replace function app_private.event_validate_document(p_document jsonb)
returns boolean language sql immutable set search_path='' as $$
  select jsonb_typeof(p_document)='object'
    and jsonb_typeof(p_document->'blocks')='array'
    and jsonb_array_length(p_document->'blocks')<=80
    and length(p_document::text)<=50000
    and coalesce(p_document->>'scoring_mode','points') in ('points','weights')
    and not exists(select 1 from jsonb_array_elements(p_document->'blocks') b
      where jsonb_typeof(b)<>'object'
        or b->>'type' not in ('heading','paragraph','bullets','numbers','checklist',
          'divider','image','link','table','deliverable','criterion')
        or length(coalesce(b->>'text',''))>4000
        or length(coalesce(b->>'url',''))>500
        or length(coalesce(b->>'description',''))>1000
        or (b->>'type'='link' and coalesce(b->>'url','') !~* '^https://[^[:space:]<>]+$')
        or (b->>'type'='image' and coalesce(b->>'path','') !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}[.]webp$')
        or (b->>'type' in ('deliverable','criterion') and length(trim(coalesce(b->>'text',''))) not between 2 and 120)
        or (b->>'type'='deliverable' and b ? 'mandatory' and jsonb_typeof(b->'mandatory')<>'boolean')
        or (b->>'type'='criterion' and case when coalesce(b->>'points','') ~ '^[0-9]{1,3}$'
          then (b->>'points')::integer not between 1 and 100 else true end))
    and (coalesce(p_document->>'scoring_mode','points')<>'weights'
      or 100=(select coalesce(sum(case when coalesce(b->>'points','') ~ '^[0-9]{1,3}$'
          then (b->>'points')::integer else 0 end),0)
        from jsonb_array_elements(p_document->'blocks') b where b->>'type'='criterion'));
$$;

create function app_private.event_color_luminance(p_color text)
returns numeric language plpgsql immutable set search_path='' as $$
declare channel numeric; channels numeric[] := '{}'::numeric[]; i integer;
begin
  if p_color !~* '^#[0-9a-f]{6}$' then return null; end if;
  for i in 0..2 loop
    channel := get_byte(decode(substr(p_color,2+i*2,2),'hex'),0)::numeric/255;
    channels := array_append(channels,case when channel<=0.04045 then channel/12.92
      else power((channel+0.055)/1.055,2.4) end);
  end loop;
  return 0.2126*channels[1]+0.7152*channels[2]+0.0722*channels[3];
end;
$$;
revoke all on function app_private.event_color_luminance(text) from public,anon,authenticated;

create function app_private.event_validate_appearance(p_appearance jsonb)
returns boolean language sql immutable set search_path='' as $$
  select jsonb_typeof(p_appearance)='object' and length(p_appearance::text)<=3000
    and coalesce(p_appearance->>'direction','diagonal') in ('diagonal','right','left','up','down')
    and length(coalesce(p_appearance->>'heading',''))<=120
    and coalesce(p_appearance->>'cover_path','') ~ '^$|^[0-9a-f-]{36}/[0-9a-f-]{36}[.]webp$'
    and coalesce(p_appearance->>'background_path','') ~ '^$|^[0-9a-f-]{36}/[0-9a-f-]{36}[.]webp$'
    and coalesce((select (greatest(t,s)+0.05)/(least(t,s)+0.05)>=4.5
      from (select app_private.event_color_luminance(coalesce(p_appearance->>'text_color','#111317')) t,
        app_private.event_color_luminance(coalesce(p_appearance->>'gradient_start','#ffe585')) s) x),false)
    and coalesce((select (greatest(t,s)+0.05)/(least(t,s)+0.05)>=4.5
      from (select app_private.event_color_luminance(coalesce(p_appearance->>'text_color','#111317')) t,
        app_private.event_color_luminance(coalesce(p_appearance->>'gradient_end','#f5cbe0')) s) x),false);
$$;
revoke all on function app_private.event_validate_appearance(jsonb) from public,anon,authenticated;

create or replace function public.save_event_prompt_draft(
  p_document jsonb,p_appearance jsonb,p_locked_title text,p_expected_revision integer
) returns integer language plpgsql security definer set search_path='' as $$
declare actor uuid := (select auth.uid()); new_revision integer;
begin
  if not app_private.event_is_admin(actor) then raise exception 'Admin access required' using errcode='42501'; end if;
  if not app_private.event_validate_document(p_document)
    or length(coalesce(p_document->>'title','')) not between 2 and 120
    or length(coalesce(p_document->>'subtitle',''))>240
    or not app_private.event_validate_appearance(p_appearance)
    or length(trim(coalesce(p_locked_title,''))) not between 2 and 100 then
    raise exception 'Invalid prompt document or low-contrast appearance';
  end if;
  update public.event_prompt_state set draft=p_document,appearance=p_appearance,
    locked_title=trim(p_locked_title),revision=revision+1,updated_at=now(),updated_by=actor
    where id and revision=p_expected_revision returning revision into new_revision;
  if new_revision is null then raise exception 'Prompt changed in another session. Reload before saving.'; end if;
  insert into public.event_admin_audit(actor_id,action,detail)
    values(actor,'prompt_draft_saved',jsonb_build_object('revision',new_revision));
  return new_revision;
end;
$$;
