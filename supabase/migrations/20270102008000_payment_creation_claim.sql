-- Serialize order creation across browsers and devices. A short lease avoids
-- stranded claims after an Edge Function crash; the token prevents an older
-- request from releasing a newer claim.
create table public.registration_payment_creation_claims (
  user_id uuid primary key references auth.users(id) on delete cascade,
  token uuid not null,
  expires_at timestamptz not null
);
alter table public.registration_payment_creation_claims enable row level security;
revoke all on public.registration_payment_creation_claims from public,anon,authenticated;

create function public.acquire_payment_creation(p_user_id uuid,p_token uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_rows integer;
begin
  if current_setting('request.jwt.claim.role',true) is distinct from 'service_role' then
    raise exception 'Service role required' using errcode='42501';
  end if;
  insert into public.registration_payment_creation_claims(user_id,token,expires_at)
    values(p_user_id,p_token,now()+interval '60 seconds')
    on conflict(user_id) do update set token=excluded.token,expires_at=excluded.expires_at
      where public.registration_payment_creation_claims.expires_at<now();
  get diagnostics v_rows = row_count;
  return v_rows=1;
end;
$$;
revoke all on function public.acquire_payment_creation(uuid,uuid) from public,anon,authenticated;
grant execute on function public.acquire_payment_creation(uuid,uuid) to service_role;

create function public.release_payment_creation(p_user_id uuid,p_token uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
  if current_setting('request.jwt.claim.role',true) is distinct from 'service_role' then
    raise exception 'Service role required' using errcode='42501';
  end if;
  delete from public.registration_payment_creation_claims where user_id=p_user_id and token=p_token;
end;
$$;
revoke all on function public.release_payment_creation(uuid,uuid) from public,anon,authenticated;
grant execute on function public.release_payment_creation(uuid,uuid) to service_role;
