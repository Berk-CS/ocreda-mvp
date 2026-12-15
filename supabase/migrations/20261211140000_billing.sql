/*
  # Billing: a 30-day free trial, then a Stripe subscription

  Notes are never locked. When someone has no access, only the AI features
  stop (finding related notes, insight cards, chat, reading PDFs on import).
  The Edge Functions behind those features call public.billing_access()
  before any model call.

  ## Who has access
  - Admins (public.app_admins): always, and never pay.
  - Everyone, while billing has not launched (billing_settings.launched_at is
    null). Nothing changes for anyone until it is set.
  - Anyone within 30 days of their trial start. The trial starts at sign-up,
    or on launch day for people who signed up before launch, so nobody needs
    a backfill.
  - Subscribers whose Stripe status is active or trialing, and past_due while
    Stripe is still retrying a failed renewal. Stripe must be set (Billing →
    Revenue recovery) to cancel the subscription after the last retry; a
    status of canceled, unpaid, incomplete or paused means no access.

  ## Launching
  Once Stripe is live, run once in the SQL editor:
    update public.billing_settings set launched_at = now();

  ## Writes
  billing_customers is written only by the `billing` and `stripe-webhook`
  Edge Functions with the service role. People can read their own row.
*/

create table if not exists public.billing_settings (
  id boolean primary key default true check (id),
  launched_at timestamptz,
  trial_days integer not null default 30 check (trial_days between 0 and 365)
);

insert into public.billing_settings (id) values (true) on conflict (id) do nothing;

alter table public.billing_settings enable row level security;
-- No policies: people see it only through billing_access(). The billing
-- function reads it to refuse checkout before launch.
grant select on table public.billing_settings to service_role;

create table if not exists public.billing_customers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  stripe_customer_id text unique,
  stripe_subscription_id text unique,
  -- Stripe's own subscription status, or 'none' before the first subscription.
  status text not null default 'none' check (status in (
    'none', 'active', 'trialing', 'past_due', 'canceled', 'unpaid',
    'incomplete', 'incomplete_expired', 'paused'
  )),
  price_id text,
  plan_interval text check (plan_interval in ('month', 'year')),
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.billing_customers enable row level security;

create policy "Users can see their own billing row" on public.billing_customers
  for select to authenticated using (auth.uid() = user_id);

grant select on table public.billing_customers to authenticated;
-- Written by the billing and stripe-webhook functions. Newer Supabase projects
-- give the service role nothing on new tables, so it is said here.
grant select, insert, update on table public.billing_customers to service_role;

-- Each Stripe event id once, so a resent webhook changes nothing twice.
create table if not exists public.billing_events (
  id text primary key,
  type text not null,
  received_at timestamptz not null default now()
);

alter table public.billing_events enable row level security;
-- No policies: only the service role reads or writes it.
grant select, insert on table public.billing_events to service_role;

/*
  The signed-in person's access and what the profile page shows about it.
  reason is one of: admin, not_launched, subscribed, past_due, trial, ended.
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
  trial_end timestamptz;
begin
  if uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;

  select * into settings from public.billing_settings where id;
  select created_at into signed_up from auth.users where id = uid;
  select * into customer from public.billing_customers c where c.user_id = uid;

  if settings.launched_at is not null then
    trial_end := greatest(coalesce(signed_up, now()), settings.launched_at)
      + make_interval(days => settings.trial_days);
  end if;

  has_access := true;
  trial_ends_at := trial_end;
  status := coalesce(customer.status, 'none');
  plan_interval := customer.plan_interval;
  current_period_end := customer.current_period_end;
  cancel_at_period_end := coalesce(customer.cancel_at_period_end, false);

  if exists (select 1 from public.app_admins a where a.user_id = uid) then
    reason := 'admin';
  elsif customer.status in ('active', 'trialing') then
    reason := 'subscribed';
  elsif customer.status = 'past_due' then
    reason := 'past_due';
  elsif settings.launched_at is null then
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
