export type Phase = 'setup' | 'active' | 'complete';

export interface Session {
  phase: Phase;
  exercise: string;
  goal: number;
  reps: number;
}

export interface Draft {
  exercise: string;
  target: string;
}

export const MIN_GOAL = 1;
export const MAX_GOAL = 9999;
export const MAX_EXERCISE_LENGTH = 24;
export const DEFAULT_GOAL = 50;
export const EXERCISE_SUGGESTIONS = ['Neck Flexors', 'Pull-ups', 'Push-ups', 'Bicep Curls'] as const;
export const TARGET_PRESETS = [10, 25, 50, 100] as const;
export const SESSION_STORAGE_KEY = 'onemore.session.v1';
export const DRAFT_STORAGE_KEY = 'onemore.draft.v1';

export const DEFAULT_SESSION: Session = {
  phase: 'setup',
  exercise: '',
  goal: DEFAULT_GOAL,
  reps: 0,
};

export const DEFAULT_DRAFT: Draft = {
  exercise: '',
  target: String(DEFAULT_GOAL),
};

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

/** Clean text while the user types. Keeps a trailing space so they can start a new word. */
export function sanitizeExercise(value: string): string {
  return value.replace(/\s+/g, ' ').replace(/^\s+/, '').slice(0, MAX_EXERCISE_LENGTH);
}

/** Clean text for saving and display. */
export function finalizeExercise(value: string): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, MAX_EXERCISE_LENGTH);
}

export function sanitizeTargetInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  return digits.replace(/^0+(?=\d)/, '');
}

export function parseTarget(value: string): number | null {
  if (!/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < MIN_GOAL || parsed > MAX_GOAL) return null;
  return parsed;
}

export function loadSession(): Session {
  if (typeof window === 'undefined') return DEFAULT_SESSION;

  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return DEFAULT_SESSION;

    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== 'object') return DEFAULT_SESSION;

    const stored = data as Partial<Record<keyof Session, unknown>>;
    const phase: Phase =
      stored.phase === 'active' || stored.phase === 'complete' || stored.phase === 'setup'
        ? stored.phase
        : 'setup';
    const goal = clampInt(stored.goal, MIN_GOAL, MAX_GOAL, DEFAULT_GOAL);
    const exercise = typeof stored.exercise === 'string' ? finalizeExercise(stored.exercise) : '';

    if (phase === 'setup') {
      return { phase, exercise, goal, reps: 0 };
    }

    if (phase === 'complete') {
      return { phase, exercise, goal, reps: goal };
    }

    const reps = clampInt(stored.reps, 0, goal, 0);
    if (reps >= goal) {
      return { phase: 'complete', exercise, goal, reps: goal };
    }

    return { phase, exercise, goal, reps };
  } catch {
    return DEFAULT_SESSION;
  }
}

export function loadDraft(session: Session): Draft {
  if (typeof window === 'undefined') {
    return { exercise: session.exercise, target: String(session.goal) };
  }

  try {
    const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
    if (raw) {
      const data: unknown = JSON.parse(raw);
      if (data && typeof data === 'object') {
        const stored = data as Partial<Record<keyof Draft, unknown>>;
        const exercise = typeof stored.exercise === 'string' ? sanitizeExercise(stored.exercise) : '';
        const target =
          typeof stored.target === 'string' && /^\d{0,4}$/.test(stored.target)
            ? stored.target
            : String(session.goal);
        return { exercise, target };
      }
    }
  } catch {
    // Ignore storage errors and use the last session values.
  }

  return { exercise: session.exercise, target: String(session.goal) };
}

export function saveSession(session: Session): void {
  try {
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Storage can be unavailable in private mode. The app still works in memory.
  }
}

export function saveDraft(draft: Draft): void {
  try {
    window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // Storage can be unavailable in private mode. The app still works in memory.
  }
}
