revoke all on public.registration_payments from public, anon, authenticated;
grant select on public.registration_payments to authenticated;
revoke all on public.registration_payment_orders from public, anon, authenticated;
grant select on public.registration_payment_orders to authenticated;
