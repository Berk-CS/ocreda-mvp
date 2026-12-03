create table public.note_why_experiments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  shown_variant text not null check (shown_variant in ('A', 'B')),
  a_matches integer not null check (a_matches >= 0),
  b_matches integer not null check (b_matches >= 0),
  overlap integer not null check (overlap between 0 and least(a_matches, b_matches)),
  shown_at timestamptz,
  opened_at timestamptz,
  acted_at timestamptz
);

alter table public.note_why_experiments enable row level security;
revoke all on table public.note_why_experiments from public, anon, authenticated;
grant select, insert on table public.note_why_experiments to service_role;

create function public.record_note_why_engagement(run_id uuid, event_name text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.note_why_experiments
  set shown_at = coalesce(shown_at, now()),
      opened_at = case when event_name = 'opened' then coalesce(opened_at, now()) else opened_at end,
      acted_at = case when event_name = 'acted' then coalesce(acted_at, now()) else acted_at end
  where id = run_id
    and user_id = auth.uid()
    and created_at > now() - interval '24 hours'
    and event_name in ('shown', 'opened', 'acted');
$$;

revoke all on function public.record_note_why_engagement(uuid, text) from public, anon;
grant execute on function public.record_note_why_engagement(uuid, text) to authenticated;
