/*
  # Admins can try the subscription on the live site before launch

  Run after 20261211140000_billing.sql. An admin (public.app_admins) can put
  their own account in "free trial" or "trial ended" from the profile page, then
  subscribe with one of Stripe's test cards. While testing they are treated like
  anyone else: "trial ended" really stops the AI features for them, on the
  server too. Nobody else is affected.

  Only before launch: once billing_settings.launched_at has passed, these rows
  are ignored and admins are back to free access.

  ## At launch
  Stripe's test customers do not exist under the live keys. Before switching
  keys, remove what testing left behind:
    delete from public.billing_admin_tests;
    delete from public.billing_customers;  -- only admins can have rows before launch
*/

create table if not exists public.billing_admin_tests (
  user_id uuid primary key references auth.users(id) on delete cascade,
  status text not null check (status in ('trial', 'ended')),
  set_at timestamptz not null default now()
);

alter table public.billing_admin_tests enable row level security;
-- No policies: read and written only through the functions below.

/* Whether the signed-in person may test: an admin, before launch. */
create or replace function public.billing_can_test()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (select 1 from public.app_admins a where a.user_id = auth.uid())
    and not exists (select 1 from public.billing_settings s where s.launched_at <= now());
$$;

/* Sets the signed-in admin's own test status. 'admin' stops testing. */
create or replace function public.set_billing_admin_test(new_status text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.billing_can_test() then
    raise exception 'Only admins can test billing, and only before launch' using errcode = '42501';
  end if;
  if new_status = 'admin' then
    delete from public.billing_admin_tests where user_id = auth.uid();
  else
    insert into public.billing_admin_tests (user_id, status) values (auth.uid(), new_status)
    on conflict (user_id) do update set status = excluded.status, set_at = now();
  end if;
end;
$$;

revoke all on function public.billing_can_test() from public;
revoke all on function public.set_billing_admin_test(text) from public;
grant execute on function public.billing_can_test() to authenticated;
grant execute on function public.set_billing_admin_test(text) to authenticated;

/* As in 20261211140000_billing.sql, plus an admin's own test status. */
create or replace function public.billing_access()
returns table (
  has_access boolean,
  reason text,
  trial_ends_at timestamptz,
  status text,
  plan_interval text,
  current_period_end timestamptz,
  cancel_at_period_end boolean
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  settings public.billing_settings%rowtype;
  signed_up timestamptz;
  customer public.billing_customers%rowtype;
  test public.billing_admin_tests%rowtype;
  trial_end timestamptz;
begin
  if uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;

  select * into settings from public.billing_settings where id;
  select created_at into signed_up from auth.users where id = uid;
  select * into customer from public.billing_customers c where c.user_id = uid;
  if public.billing_can_test() then
    select * into test from public.billing_admin_tests t where t.user_id = uid;
  end if;

  if test.status = 'trial' then
    trial_end := test.set_at + make_interval(days => settings.trial_days);
  elsif test.status = 'ended' then
    trial_end := test.set_at;
  elsif settings.launched_at is not null then
    trial_end := greatest(coalesce(signed_up, now()), settings.launched_at)
      + make_interval(days => settings.trial_days);
  end if;

  has_access := true;
  trial_ends_at := trial_end;
  status := coalesce(customer.status, 'none');
  plan_interval := customer.plan_interval;
  current_period_end := customer.current_period_end;
  cancel_at_period_end := coalesce(customer.cancel_at_period_end, false);

  if test.status is null and exists (select 1 from public.app_admins a where a.user_id = uid) then
    reason := 'admin';
  elsif customer.status in ('active', 'trialing') then
    reason := 'subscribed';
  elsif customer.status = 'past_due' then
    reason := 'past_due';
  elsif test.status is null and settings.launched_at is null then
    reason := 'not_launched';
  elsif now() < trial_end then
    reason := 'trial';
  else
    reason := 'ended';
    has_access := false;
  end if;

  return next;
end;
$$;

revoke all on function public.billing_access() from public;
grant execute on function public.billing_access() to authenticated;
