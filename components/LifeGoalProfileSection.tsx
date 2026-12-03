'use client';

import { useEffect, useState } from 'react';
import { loadLifeGoalProfile, saveLifeGoalProfile, type LifeGoalAnswers } from '@/lib/life-goal-profile';
import LifeGoalForm from './LifeGoalForm';

export default function LifeGoalProfileSection({ userId }: { userId: string }) {
  const [answers, setAnswers] = useState<LifeGoalAnswers | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);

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
      <h2 id="life-goal-profile-heading" className="mb-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Life goal and background</h2>
      {answers ? <LifeGoalForm initial={answers} onSave={async (updated) => {
        await saveLifeGoalProfile(userId, updated);
        setAnswers({ goal: updated.goal.trim(), background: updated.background.trim() });
      }} /> : loadError ? (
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
