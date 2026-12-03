alter table public.user_settings
  add column life_goal text check (char_length(life_goal) <= 1000),
  add column life_background text check (char_length(life_background) <= 2000),
  add column life_goal_onboarding_completed_at timestamptz;

-- The existing user_settings policies restrict reads and writes to the owner.

-- Fix the cutoff at rollout so existing accounts can edit Profile without
-- being prompted, while new accounts can return to finish onboarding later.
do $migration$
begin
  execute format($definition$
    create function public.life_goal_onboarding_due()
    returns boolean
    language sql stable security definer set search_path = ''
    as $body$
      select exists (
        select 1
        from auth.users as account
        left join public.user_settings as settings on settings.user_id = account.id
        where account.id = auth.uid()
          and account.created_at >= %L::timestamptz
          and settings.life_goal_onboarding_completed_at is null
      );
    $body$;
  $definition$, statement_timestamp());
end;
$migration$;

revoke all on function public.life_goal_onboarding_due() from public, anon;
grant execute on function public.life_goal_onboarding_due() to authenticated;
