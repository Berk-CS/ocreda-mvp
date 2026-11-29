# 2.6 Note why experiment

The pilot is off until the Edge Function's `NOTE_WHY_EXPERIMENT_USERS` secret contains enrolled account IDs (comma-separated). Apply the migration before enabling it. Enroll only consenting testers who understand that their Profile life goal and draft will go to the existing retrieval model and that opens and card actions are recorded. Removing an ID stops new experimental searches for that account. No Profile background is sent.

Each fresh relevant search from a saved note in a Domain, with a nonempty Profile life goal, runs both arms against the same snapshot, model, and idea split. A receives a tentative why inferred from the draft, life goal, and Domain. B receives the same context without the inference. The app delivers one randomly assigned arm and keeps its result with the note as usual. Sample and similar-note searches are outside the pilot. If inference is unclear or either run is incomplete, the user still gets a result, and the search is excluded from the comparison.

The experiment rows contain assignment, candidate counts and overlap, and up to one timestamp per event. They contain no note IDs, written answers, draft text, or inferred why. The normal AI usage records include the cost of both arms under `note-why-experiment`.

Compare the delivered-search engagement rate after allowing each search a full 24 hours. Engagement means opening a surfaced source note or saving an affirmative action on a current card. Dismissal and undo are excluded. Delivery means the result loaded in the note reader, including zero-result searches. Check both component rates and the participant counts, since repeated searches from one tester are not independent.

```sql
select
  shown_variant,
  count(distinct user_id) as participants,
  count(*) as paired_runs,
  count(shown_at) as delivered,
  count(opened_at) as opened,
  count(acted_at) as acted,
  count(*) filter (where opened_at is not null or acted_at is not null) as engaged,
  round(
    100.0 * count(*) filter (where opened_at is not null or acted_at is not null)
    / nullif(count(shown_at), 0), 1
  ) as engaged_pct,
  round(avg(a_matches), 1) as avg_a_matches,
  round(avg(b_matches), 1) as avg_b_matches,
  round(avg(overlap), 1) as avg_shared_matches
from public.note_why_experiments
where created_at <= now() - interval '24 hours'
group by shown_variant
order by shown_variant;
```
