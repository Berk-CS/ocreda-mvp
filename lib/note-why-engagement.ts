import { supabase } from './supabase';

export function recordNoteWhyEngagement(runId: string, event: 'shown' | 'opened' | 'acted'): void {
  // A telemetry failure must never stop the user from opening or acting on a card.
  void Promise.resolve(supabase.rpc('record_note_why_engagement', {
    run_id: runId,
    event_name: event,
  })).catch(() => undefined);
}
