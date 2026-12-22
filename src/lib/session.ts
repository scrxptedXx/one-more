export type Phase = 'setup' | 'active' | 'complete';

export interface Session {
  phase: Phase;
  exercise: string;
  goal: number;
  reps: number;
}

export type HapticLevel = 'off' | 'soft' | 'medium' | 'strong';
export type AccentId = 'lime' | 'aqua' | 'violet' | 'ember' | 'rose';

export interface Settings {
  haptic: HapticLevel;
  sound: boolean;
  accent: AccentId;
}

export interface AccentTheme {
  id: AccentId;
  name: string;
  accent: string;
  bright: string;
  deep: string;
  rgb: string;
  extra: string;
}

export const ACCENTS: AccentTheme[] = [
  {
    id: 'lime',
    name: 'Lime',
    accent: '#C8FF3D',
    bright: '#EEFF9A',
    deep: '#8FE61F',
    rgb: '200, 255, 61',
    extra: '#6FE9FF',
  },
  {
    id: 'aqua',
    name: 'Aqua',
    accent: '#4FE7FF',
    bright: '#B4F5FF',
    deep: '#1FB4E0',
    rgb: '79, 231, 255',
    extra: '#C8FF3D',
  },
  {
    id: 'violet',
    name: 'Violet',
    accent: '#A78BFF',
    bright: '#D8C9FF',
    deep: '#7A5AF0',
    rgb: '167, 139, 255',
    extra: '#FF9BD2',
  },
  {
    id: 'ember',
    name: 'Ember',
    accent: '#FFB24D',
    bright: '#FFDFA6',
    deep: '#F0852A',
    rgb: '255, 178, 77',
    extra: '#6FE9FF',
  },
  {
    id: 'rose',
    name: 'Rose',
    accent: '#FF6FA5',
    bright: '#FFB3CF',
    deep: '#F04483',
    rgb: '255, 111, 165',
    extra: '#7FE9FF',
  },
];

export const HAPTIC_LEVELS: { id: HapticLevel; label: string }[] = [
  { id: 'off', label: 'Off' },
  { id: 'soft', label: 'Soft' },
  { id: 'medium', label: 'Medium' },
  { id: 'strong', label: 'Strong' },
];

export const MIN_GOAL = 1;
export const MAX_GOAL = 9999;
export const DIAL_MAX = 100;
export const MAX_EXERCISE_LENGTH = 24;
export const DEFAULT_GOAL = 50;
export const UNDO_WINDOW_MS = 6000;
export const SESSION_STORAGE_KEY = 'onemore.session.v1';
export const SETTINGS_STORAGE_KEY = 'onemore.settings.v1';

export const DEFAULT_SESSION: Session = {
  phase: 'setup',
  exercise: '',
  goal: DEFAULT_GOAL,
  reps: 0,
};

export const DEFAULT_SETTINGS: Settings = {
  haptic: 'strong',
  sound: false,
  accent: 'lime',
};

const HAPTIC_IDS: HapticLevel[] = ['off', 'soft', 'medium', 'strong'];
const ACCENT_IDS: AccentId[] = ['lime', 'aqua', 'violet', 'ember', 'rose'];

export function getAccent(id: AccentId): AccentTheme {
  return ACCENTS.find((theme) => theme.id === id) ?? ACCENTS[0];
}

export function clampGoal(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_GOAL;
  return Math.min(MAX_GOAL, Math.max(MIN_GOAL, Math.round(value)));
}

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

export function saveSession(session: Session): void {
  try {
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Storage can be unavailable in private mode. The app still works in memory.
  }
}

export function loadSettings(): Settings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;

  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;

    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== 'object') return DEFAULT_SETTINGS;

    const stored = data as Partial<Record<keyof Settings, unknown>>;
    const haptic = HAPTIC_IDS.includes(stored.haptic as HapticLevel)
      ? (stored.haptic as HapticLevel)
      : DEFAULT_SETTINGS.haptic;
    const accent = ACCENT_IDS.includes(stored.accent as AccentId)
      ? (stored.accent as AccentId)
      : DEFAULT_SETTINGS.accent;
    const sound = typeof stored.sound === 'boolean' ? stored.sound : DEFAULT_SETTINGS.sound;

    return { haptic, sound, accent };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: Settings): void {
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage can be unavailable in private mode. The app still works in memory.
  }
}
