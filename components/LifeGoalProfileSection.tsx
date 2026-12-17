'use client';

import { useEffect, useState } from 'react';
import { loadLifeGoalProfile, saveLifeGoalProfile, type LifeGoalAnswers } from '@/lib/life-goal-profile';
import LifeGoalForm from './LifeGoalForm';

export default function LifeGoalProfileSection({ userId }: { userId: string }) {
  const [answers, setAnswers] = useState<LifeGoalAnswers | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // Closed by default (Dec 17): the answers, with Edit to open the form.
  const [editing, setEditing] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  useEffect(() => {
    let active = true;
    loadLifeGoalProfile(userId).then((profile) => {
      if (active) setAnswers(profile);
    }).catch(() => {
      if (active) setLoadError(true);
    });
    return () => { active = false; };
  }, [userId, attempt]);

  return (
    <section aria-labelledby="life-goal-profile-heading" className="mb-4 rounded-2xl border border-border bg-card p-6 shadow-sm">
      <div className={`flex items-center justify-between gap-3 ${editing ? 'mb-4' : ''}`}>
        <h2 id="life-goal-profile-heading" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Life goal and background</h2>
        {answers && !editing && (
          <button type="button" aria-expanded={false} aria-controls="life-goal-profile-form" onClick={() => { setEditing(true); setJustSaved(false); }}
            className="rounded-lg border border-border px-3 py-1.5 text-sm font-medium text-foreground hover:bg-accent">
            {answers.goal || answers.background ? 'Edit' : 'Add'}
          </button>
        )}
      </div>
      {answers ? (editing ? <div id="life-goal-profile-form"><LifeGoalForm initial={answers} onCancel={() => setEditing(false)} onSave={async (updated) => {
        await saveLifeGoalProfile(userId, updated);
        setAnswers({ goal: updated.goal.trim(), background: updated.background.trim() });
        setEditing(false);
        setJustSaved(true);
      }} /></div> : (
        <p data-clarity-mask="True" className="mt-1 truncate text-sm text-muted-foreground">
          {justSaved ? 'Saved. ' : ''}{answers.goal || answers.background || 'Tell Ocreda what you’re working toward, so it can find the notes that matter to you.'}
        </p>
      )) : loadError ? (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <p role="alert" className="text-destructive">Couldn’t load your life goal and background.</p>
          <button type="button" className="font-medium text-primary hover:underline" onClick={() => {
            setLoadError(false);
            setAttempt(attempt + 1);
          }}>Try again</button>
        </div>
      ) : <p role="status" className="text-sm text-muted-foreground">Loading…</p>}
    </section>
  );
}
