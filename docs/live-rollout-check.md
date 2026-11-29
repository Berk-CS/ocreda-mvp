# Live rollout checks

Use the Supabase URL and public anon key configured for the production app. From the app directory, run `node scripts/check-life-goal-rollout.cjs`. The check requests zero settings rows and verifies that anonymous access to the onboarding function is denied. It exits with an error if either check fails. Use the printed host to confirm the project you tested.

## 2.4 Life-goal onboarding

The production Supabase project needs `20261129190000_add_life_goal_onboarding.sql`. After the backend check passes, use an existing test account to open Profile, save a life goal and background, and reload to confirm both persisted. With a test account created after the migration, verify that onboarding appears on the first sign-in. Save the answers, then verify them in Profile.

## 3.4 Decided contradiction

Verify that production is running the updated `find-relevant-notes` Edge Function. On a test account, create two notes with opposing decisions about the same situation. Run a related-notes search on the second note and choose one side on the contradiction card. Create a third note that explicitly takes the opposite side in the same situation, then run a fresh related-notes search. The Insight should quote the chosen stance and show the decision date. Check that a fresh note agreeing with the chosen stance gives no decision reminder.

## 2.6 Note-why pilot

For an enrolled test account, follow the [pilot setup and reporting guide](note-why-experiment.md). Run a fresh related-notes search from a saved personal note in a Domain after saving a life goal. A completed pair with a usable inferred why should record the shown arm and match counts. Open a surfaced note or take an affirmative card action, then verify the corresponding engagement timestamp. The pilot has no separate user-facing toggle or comparison screen.
