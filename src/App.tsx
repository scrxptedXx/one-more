import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ControlsSheet } from './components/ControlsSheet';
import {
  detectCapabilities,
  hapticAction,
  hapticCompletion,
  hapticRep,
  initialCapabilities,
  setKeepAwake,
  soundComplete,
  soundPreview,
  soundRep,
  type Capabilities,
} from './lib/feedback';
import {
  UNDO_WINDOW_MS,
  clampGoal,
  finalizeExercise,
  getAccent,
  loadSession,
  loadSettings,
  sanitizeExercise,
  saveSession,
  saveSettings,
  type AccentId,
  type HapticLevel,
  type Session,
  type Settings,
} from './lib/session';
import { ActiveScreen } from './screens/ActiveScreen';
import { CompleteScreen } from './screens/CompleteScreen';
import { SetupScreen } from './screens/SetupScreen';

type ControlsMode = 'active' | 'settings';

export default function App() {
  const [session, setSession] = useState<Session>(loadSession);
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [controls, setControls] = useState<ControlsMode | null>(null);
  const [celebrationKey, setCelebrationKey] = useState(0);
  const [undoReps, setUndoReps] = useState<number | null>(null);
  const [capabilities, setCapabilities] = useState<Capabilities>(initialCapabilities);

  const sessionRef = useRef(session);
  const settingsRef = useRef(settings);
  const controlsRef = useRef<ControlsMode | null>(controls);
  const undoSnapshotRef = useRef<number | null>(null);
  const undoTimerRef = useRef<number | null>(null);

  sessionRef.current = session;
  settingsRef.current = settings;
  controlsRef.current = controls;

  // Apply accent tokens to the root so portalled sheets inherit them too.
  useLayoutEffect(() => {
    const theme = getAccent(settings.accent);
    const root = document.documentElement.style;
    root.setProperty('--accent', theme.accent);
    root.setProperty('--accent-bright', theme.bright);
    root.setProperty('--accent-deep', theme.deep);
    root.setProperty('--accent-extra', theme.extra);
    root.setProperty('--accent-rgb', theme.rgb);
  }, [settings.accent]);

  useEffect(() => {
    saveSession(session);
  }, [session]);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    let active = true;
    void detectCapabilities().then((next) => {
      if (active) setCapabilities(next);
    });
    return () => {
      active = false;
    };
  }, []);

  // Keep the screen awake while a set is in progress and controls are closed.
  useEffect(() => {
    void setKeepAwake(session.phase === 'active' && controls === null);
  }, [session.phase, controls]);

  // Browsers release the web wake lock when the tab hides. Ask again on return.
  useEffect(() => {
    const onVisibility = () => {
      const current = sessionRef.current;
      if (
        document.visibilityState === 'visible' &&
        current.phase === 'active' &&
        controlsRef.current === null
      ) {
        void setKeepAwake(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const clearUndo = useCallback(() => {
    undoSnapshotRef.current = null;
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setUndoReps(null);
  }, []);

  const armUndo = useCallback((reps: number) => {
    if (undoTimerRef.current !== null) window.clearTimeout(undoTimerRef.current);
    undoSnapshotRef.current = reps;
    setUndoReps(reps);
    undoTimerRef.current = window.setTimeout(() => {
      undoSnapshotRef.current = null;
      undoTimerRef.current = null;
      setUndoReps(null);
    }, UNDO_WINDOW_MS);
  }, []);

  useEffect(
    () => () => {
      if (undoTimerRef.current !== null) window.clearTimeout(undoTimerRef.current);
    },
    [],
  );

  const completeSet = useCallback(
    (base: Session) => {
      const completed: Session = { ...base, phase: 'complete', reps: base.goal };
      clearUndo();
      sessionRef.current = completed;
      setSession(completed);
      setCelebrationKey((key) => key + 1);
      setControls(null);
      controlsRef.current = null;
      hapticCompletion(settingsRef.current.haptic);
      soundComplete(settingsRef.current);
    },
    [clearUndo],
  );

  const addRep = useCallback(() => {
    const current = sessionRef.current;
    if (current.phase !== 'active') return;
    clearUndo();
    const nextReps = Math.min(current.goal, current.reps + 1);
    if (nextReps >= current.goal) {
      completeSet(current);
      return;
    }
    const next: Session = { ...current, reps: nextReps };
    sessionRef.current = next;
    setSession(next);
    hapticRep(settingsRef.current.haptic);
    soundRep(settingsRef.current);
  }, [clearUndo, completeSet]);

  const startSet = useCallback(() => {
    const current = sessionRef.current;
    const next: Session = {
      ...current,
      exercise: finalizeExercise(current.exercise),
      phase: 'active',
      reps: 0,
    };
    clearUndo();
    sessionRef.current = next;
    setSession(next);
    hapticAction(settingsRef.current.haptic, 'medium');
  }, [clearUndo]);

  const startAnotherSet = useCallback(() => {
    const current = sessionRef.current;
    if (current.phase !== 'complete') return;
    const next: Session = { ...current, phase: 'active', reps: 0 };
    clearUndo();
    sessionRef.current = next;
    setSession(next);
    hapticAction(settingsRef.current.haptic, 'medium');
  }, [clearUndo]);

  const changeCompleteGoal = useCallback(() => {
    const current = sessionRef.current;
    if (current.phase !== 'complete') return;
    const next: Session = { ...current, phase: 'setup', reps: 0 };
    sessionRef.current = next;
    setSession(next);
    controlsRef.current = 'active';
    setControls('active');
    hapticAction(settingsRef.current.haptic, 'light');
  }, []);

  const handleSetupGoalChange = useCallback((goal: number) => {
    const current = sessionRef.current;
    const nextGoal = clampGoal(goal);
    if (current.phase !== 'setup' || nextGoal === current.goal) return;
    const next: Session = { ...current, goal: nextGoal, reps: 0 };
    sessionRef.current = next;
    setSession(next);
  }, []);

  const handleGoalCommit = useCallback(
    (goal: number) => {
      const current = sessionRef.current;
      const nextGoal = clampGoal(goal);

      if (current.phase === 'active') {
        if (nextGoal === current.goal) return;
        clearUndo();
        if (nextGoal <= current.reps) {
          completeSet({ ...current, goal: nextGoal });
          return;
        }
        const next: Session = { ...current, goal: nextGoal };
        sessionRef.current = next;
        setSession(next);
        hapticAction(settingsRef.current.haptic, 'medium');
        return;
      }

      if (current.phase === 'setup') {
        if (nextGoal !== current.goal) {
          const next: Session = { ...current, goal: nextGoal, reps: 0 };
          sessionRef.current = next;
          setSession(next);
          hapticAction(settingsRef.current.haptic, 'medium');
        }
        if (controlsRef.current !== null) {
          controlsRef.current = null;
          setControls(null);
        }
        return;
      }

      // Complete screen: a new goal starts a fresh setup.
      if (nextGoal === current.goal) {
        controlsRef.current = null;
        setControls(null);
        return;
      }
      const next: Session = { ...current, phase: 'setup', goal: nextGoal, reps: 0 };
      clearUndo();
      sessionRef.current = next;
      setSession(next);
      controlsRef.current = null;
      setControls(null);
      hapticAction(settingsRef.current.haptic, 'medium');
    },
    [clearUndo, completeSet],
  );

  const handleExerciseChange = useCallback((value: string) => {
    const current = sessionRef.current;
    const cleaned = sanitizeExercise(value);
    if (cleaned === current.exercise) return;
    const next: Session = { ...current, exercise: cleaned };
    sessionRef.current = next;
    setSession(next);
  }, []);

  const removeRep = useCallback(() => {
    const current = sessionRef.current;
    if (current.phase === 'setup' || current.reps <= 0) return;
    clearUndo();
    const next: Session = {
      ...current,
      phase: 'active',
      reps: Math.max(0, current.reps - 1),
    };
    sessionRef.current = next;
    setSession(next);
    hapticAction(settingsRef.current.haptic, 'light');
  }, [clearUndo]);

  const resetSet = useCallback(() => {
    const current = sessionRef.current;
    if (current.phase !== 'active' || current.reps <= 0) return;
    armUndo(current.reps);
    const next: Session = { ...current, reps: 0 };
    sessionRef.current = next;
    setSession(next);
    hapticAction(settingsRef.current.haptic, 'strong');
  }, [armUndo]);

  const undoReset = useCallback(() => {
    const snapshot = undoSnapshotRef.current;
    const current = sessionRef.current;
    if (snapshot === null || current.phase !== 'active') {
      clearUndo();
      return;
    }
    clearUndo();
    const restored = Math.min(snapshot, current.goal - 1);
    if (restored <= 0) return;
    const next: Session = { ...current, reps: restored };
    sessionRef.current = next;
    setSession(next);
    hapticAction(settingsRef.current.haptic, 'light');
  }, [clearUndo]);

  const openControls = useCallback(() => {
    const phase = sessionRef.current.phase;
    if (phase === 'setup') {
      controlsRef.current = 'settings';
      setControls('settings');
      hapticAction(settingsRef.current.haptic, 'light');
      return;
    }
    if (phase === 'active') {
      controlsRef.current = 'active';
      setControls('active');
      hapticAction(settingsRef.current.haptic, 'medium');
    }
  }, []);

  const closeControls = useCallback(() => {
    if (controlsRef.current === null) return;
    controlsRef.current = null;
    setControls(null);
    hapticAction(settingsRef.current.haptic, 'light');
  }, []);

  const handleHapticChange = useCallback((level: HapticLevel) => {
    const next = { ...settingsRef.current, haptic: level };
    settingsRef.current = next;
    setSettings(next);
    if (level !== 'off') hapticRep(level);
  }, []);

  const handleSoundChange = useCallback((on: boolean) => {
    const next = { ...settingsRef.current, sound: on };
    settingsRef.current = next;
    setSettings(next);
    if (on) soundPreview();
    hapticAction(next.haptic, 'light');
  }, []);

  const handleAccentChange = useCallback((id: AccentId) => {
    const current = settingsRef.current;
    if (current.accent === id) return;
    const next = { ...current, accent: id };
    settingsRef.current = next;
    setSettings(next);
    hapticAction(next.haptic, 'medium');
  }, []);

  return (
    <main className={`app app--${session.phase}`} data-accent={settings.accent}>
      {session.phase === 'setup' && (
        <SetupScreen
          exercise={session.exercise}
          goal={session.goal}
          haptic={settings.haptic}
          onExerciseChange={handleExerciseChange}
          onGoalChange={handleSetupGoalChange}
          onGoalCommit={handleGoalCommit}
          onStart={startSet}
          onOpenSettings={openControls}
        />
      )}

      {session.phase === 'active' && (
        <ActiveScreen
          session={session}
          paused={controls !== null}
          onAdd={addRep}
          onOpenControls={openControls}
        />
      )}

      {session.phase === 'complete' && (
        <CompleteScreen
          session={session}
          celebrationKey={celebrationKey}
          onAgain={startAnotherSet}
          onChangeGoal={changeCompleteGoal}
        />
      )}

      {controls !== null && (
        <ControlsSheet
          mode={controls}
          exercise={session.exercise}
          goal={session.goal}
          reps={session.phase === 'active' ? session.reps : 0}
          undoReps={undoReps}
          haptic={settings.haptic}
          sound={settings.sound}
          accent={settings.accent}
          capabilities={capabilities}
          onClose={closeControls}
          onExerciseChange={handleExerciseChange}
          onGoalCommit={handleGoalCommit}
          onRemoveRep={removeRep}
          onReset={resetSet}
          onUndoReset={undoReset}
          onHapticChange={handleHapticChange}
          onSoundChange={handleSoundChange}
          onAccentChange={handleAccentChange}
        />
      )}
    </main>
  );
}
