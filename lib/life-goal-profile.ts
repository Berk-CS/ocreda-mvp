import { IS_LOCAL_MODE } from '@/dev/local-mode';
import { supabase } from './supabase';

export const LIFE_GOAL_MAX_LENGTH = 1000;
export const LIFE_BACKGROUND_MAX_LENGTH = 2000;

export type LifeGoalAnswers = { goal: string; background: string };

export const EMPTY_LIFE_GOAL_ANSWERS: LifeGoalAnswers = { goal: '', background: '' };

function localKey(userId: string): string {
  return `ocreda-life-goal-profile:${userId}`;
}

function readLocalProfile(userId: string): LifeGoalAnswers & { completed: boolean } {
  const saved = localStorage.getItem(localKey(userId));
  return saved ? JSON.parse(saved) : { ...EMPTY_LIFE_GOAL_ANSWERS, completed: false };
}

export async function lifeGoalOnboardingDue(userId: string): Promise<boolean> {
  if (IS_LOCAL_MODE) return !readLocalProfile(userId).completed;
  const { data, error } = await supabase.rpc('life_goal_onboarding_due');
  if (error) throw error;
  return data === true;
}

export async function loadLifeGoalProfile(userId: string): Promise<LifeGoalAnswers> {
  if (IS_LOCAL_MODE) {
    return readLocalProfile(userId);
  }

  const { data, error } = await supabase
    .from('user_settings')
    .select('life_goal, life_background')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return {
    goal: data?.life_goal ?? '',
    background: data?.life_background ?? '',
  };
}

/** When skipping, update only the completion marker so any existing answers survive. */
export async function saveLifeGoalProfile(userId: string, answers?: LifeGoalAnswers): Promise<void> {
  const goal = answers?.goal.trim();
  const background = answers?.background.trim();
  if ((goal?.length ?? 0) > LIFE_GOAL_MAX_LENGTH || (background?.length ?? 0) > LIFE_BACKGROUND_MAX_LENGTH) {
    throw new Error('Life goal or background exceeds its length limit.');
  }

  if (IS_LOCAL_MODE) {
    const values = goal !== undefined && background !== undefined
      ? { goal, background }
      : readLocalProfile(userId);
    localStorage.setItem(localKey(userId), JSON.stringify({ ...values, completed: true }));
    return;
  }

  const now = new Date().toISOString();
  const { error } = await supabase.from('user_settings').upsert({
    user_id: userId,
    life_goal_onboarding_completed_at: now,
    updated_at: now,
    ...(answers ? { life_goal: goal || null, life_background: background || null } : {}),
  }, { onConflict: 'user_id' });
  if (error) throw error;
}
