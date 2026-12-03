# Live rollout checks

Use the Supabase URL and public anon key configured for the production app. From the app directory, run `node scripts/check-life-goal-rollout.cjs`. The check requests zero settings rows and verifies that anonymous access to the onboarding function is denied. It exits with an error if either check fails. Use the printed host to confirm the project you tested.

## 2.4 Life-goal onboarding

The production Supabase project needs `20261129190000_add_life_goal_onboarding.sql`. After the backend check passes, use an existing test account to open Profile, save a life goal and background, and reload to confirm both persisted. With a test account created after the migration, verify that onboarding appears on the first sign-in. Save the answers, then verify them in Profile.

## 3.4 Decided contradiction

Verify that production is running the updated `find-relevant-notes` Edge Function. On a test account, create two notes with opposing decisions about the same situation. Run a related-notes search on the second note and choose one side on the contradiction card. Create a third note that explicitly takes the opposite side in the same situation, then run a fresh related-notes search. The Insight should quote the chosen stance and show the decision date. Check that a fresh note agreeing with the chosen stance gives no decision reminder.

## 2.6 Note-why pilot

For an enrolled test account, follow the [pilot setup and reporting guide](note-why-experiment.md). Run a fresh related-notes search from a saved personal note in a Domain after saving a life goal. A completed pair with a usable inferred why should record the shown arm and match counts. Open a surfaced note or take an affirmative card action, then verify the corresponding engagement timestamp. The pilot has no separate user-facing toggle or comparison screen.

## Production rollout on November 29, 2026

The Profile load failed because production Supabase was missing the life-goal columns and onboarding RPC. Production was also running a retrieval function that predated the decided-contradiction changes.

- Applied `20261129190000_add_life_goal_onboarding.sql` and `20261129200000_add_note_why_experiments.sql`.
- Deployed `find-relevant-notes` from the merged code.
- Ran the read-only schema check and verified onboarding eligibility, Profile save and edit, and persisted values through the production API with a disposable test account.
- Verified that the live model returned a dated reminder for an opposing draft and a saved contradiction decision. The same search produced no experiment run for the unenrolled test account. The pilot remains off, so live A/B engagement is pending.

The older shared-note vault migration still has a production history discrepancy. Its schema was already present, and the rollout excluded its data backfill because rerunning it could move existing shared notes and remove saved retrievals.
