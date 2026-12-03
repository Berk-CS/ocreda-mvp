'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { EMPTY_LIFE_GOAL_ANSWERS, lifeGoalOnboardingDue, saveLifeGoalProfile, type LifeGoalAnswers } from '@/lib/life-goal-profile';
import LifeGoalForm from './LifeGoalForm';

export default function LifeGoalOnboarding({ userId, children }: { userId: string; children: ReactNode }) {
  const [state, setState] = useState<'checking' | 'ready' | 'onboarding'>('checking');

  useEffect(() => {
    let active = true;
    lifeGoalOnboardingDue(userId).then((due) => {
      if (active) setState(due ? 'onboarding' : 'ready');
    }).catch(() => {
      // A settings read failure must never block access to the workspace.
      if (active) setState('ready');
    });
    return () => { active = false; };
  }, [userId]);

  if (state === 'ready') return <>{children}</>;
  if (state === 'checking') return (
    <div role="status" className="grid min-h-screen place-items-center bg-background">
      <span className="sr-only">Loading your workspace</span>
      <div aria-hidden="true" className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
    </div>
  );

  const finish = async (answers?: LifeGoalAnswers) => {
    if (answers) await saveLifeGoalProfile(userId, answers);
    // Skipping still opens the workspace if the settings service is unavailable.
    else await saveLifeGoalProfile(userId).catch(() => undefined);
    setState('ready');
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-10 text-foreground">
      <section aria-labelledby="life-goal-heading" className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
        <h1 id="life-goal-heading" className="text-2xl font-semibold tracking-tight">What matters to you?</h1>
        <p className="mb-6 mt-2 text-sm text-muted-foreground">Think about the bigger picture. You can change these answers in Profile anytime.</p>
        <LifeGoalForm initial={EMPTY_LIFE_GOAL_ANSWERS} onSave={finish} onSkip={() => finish()} />
      </section>
    </main>
  );
}
