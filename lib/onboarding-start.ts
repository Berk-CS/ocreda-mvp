import type { LifeGoalAnswers } from './life-goal-profile';

/**
 * What a visitor chose on the welcome page. They sign in last, so it waits in
 * this browser until they have an account. If the emailed sign-in link opens
 * in another browser, it is not there: the vault still arrives, as its link
 * rides in the address, and the questions are asked again after signing in.
 */
export type StartChoice = { kind: 'vault'; token: string } | { kind: 'sample' } | { kind: 'import' } | { kind: 'write' };
type PendingStart = { choice: StartChoice | null; answers: LifeGoalAnswers | null; savedAt: number };

const KEY = 'ocreda-pending-start';
/** Someone else may use this browser later. */
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

function read(): PendingStart | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as PendingStart | null;
    if (!saved) return null;
    if (!(Date.now() - saved.savedAt < MAX_AGE_MS)) { localStorage.removeItem(KEY); return null; }
    return saved;
  } catch { return null; }
}

function write(next: Omit<PendingStart, 'savedAt'>): void {
  try {
    if (!next.choice && !next.answers) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify({ ...next, savedAt: Date.now() }));
  } catch { /* Storage is off: they are asked again after signing in. */ }
}

export function rememberStart(choice: StartChoice, answers: LifeGoalAnswers): void {
  write({ choice, answers });
}

export function hasPendingStart(): boolean {
  return Boolean(read()?.choice);
}

export function pendingAnswers(): LifeGoalAnswers | null {
  return read()?.answers ?? null;
}

export function clearPendingAnswers(): void {
  write({ choice: read()?.choice ?? null, answers: null });
}

/** The choice, once: reading it clears it. With `token`, only the choice of that vault. */
export function takeStartChoice(token?: string): StartChoice | null {
  const saved = read();
  const choice = saved?.choice ?? null;
  if (!choice || (token !== undefined) !== (choice.kind === 'vault') || (choice.kind === 'vault' && choice.token !== token)) return null;
  write({ choice: null, answers: saved?.answers ?? null });
  return choice;
}
