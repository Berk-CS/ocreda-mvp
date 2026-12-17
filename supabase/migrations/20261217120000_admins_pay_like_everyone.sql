/*
  # Admins pay like everyone else

  Run after 20261214120000_admin_billing_tests.sql.

  Until now billing_access() answered "admin" first for anyone in
  public.app_admins: free AI features forever, no plan box, no paywall.
  From here, admins go through the same trial, paywall and subscription as
  everyone else (Dec 17). An admin who should not pay subscribes with a
  100%-off Stripe promotion code.

  Only billing changes. app_admins still opens /admin and /admin/analytics,
  and before launch admins can still use "Test the subscription".

  Same function as in 20261214120000_admin_billing_tests.sql, minus the
  admin branch.
*/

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

  if customer.status in ('active', 'trialing') then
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
