import { useCallback, useEffect, useRef, useState } from 'react';
import { ActiveScreen } from './screens/ActiveScreen';
import { CompleteScreen } from './screens/CompleteScreen';
import { SetupScreen } from './screens/SetupScreen';
import { impact, notify, selection } from './lib/haptics';
import {
  finalizeExercise,
  loadDraft,
  loadSession,
  saveDraft,
  saveSession,
  type Draft,
  type Phase,
  type Session,
} from './lib/session';

const UNDO_WINDOW_MS = 6000;

export default function App() {
  const [initialSession] = useState<Session>(loadSession);
  const [session, setSession] = useState<Session>(initialSession);
  const [draft, setDraft] = useState<Draft>(() => loadDraft(initialSession));
  const [celebrationKey, setCelebrationKey] = useState(0);
  const [undoReps, setUndoReps] = useState<number | null>(null);
  const sessionRef = useRef<Session>(initialSession);
  const undoTimeoutRef = useRef<number | null>(null);
  const previousPhaseRef = useRef<Phase>(session.phase);

  const commitSession = useCallback((next: Session) => {
    sessionRef.current = next;
    setSession(next);
  }, []);

  useEffect(() => {
    saveSession(session);
  }, [session]);

  useEffect(() => {
    saveDraft(draft);
  }, [draft]);

  const clearUndoTimer = useCallback(() => {
    if (undoTimeoutRef.current !== null) {
      window.clearTimeout(undoTimeoutRef.current);
      undoTimeoutRef.current = null;
    }
  }, []);

  const clearUndo = useCallback(() => {
    clearUndoTimer();
    setUndoReps(null);
  }, [clearUndoTimer]);

  useEffect(() => {
    if (previousPhaseRef.current !== 'complete' && session.phase === 'complete') {
      setCelebrationKey((key) => key + 1);
    }
    if (session.phase !== 'active') {
      clearUndo();
    }
    previousPhaseRef.current = session.phase;
  }, [session.phase, clearUndo]);

  useEffect(() => clearUndoTimer, [clearUndoTimer]);

  // Tick feedback for the small controls. The main action buttons fire their
  // own haptics in the handlers below, so they are not listed here.
  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      const button = (event.target as Element | null)?.closest<HTMLButtonElement>('button');
      if (!button || button.disabled) return;

      if (button.matches('.chip, .preset-button, .step-button')) {
        selection();
      } else if (button.matches('.edit-button, .icon-button, .text-button, .ghost-button')) {
        impact('light');
      }
    };

    document.addEventListener('click', handleClick, true);
    return () => document.removeEventListener('click', handleClick, true);
  }, []);

  const handleDraftChange = useCallback((next: Draft) => {
    setDraft(next);
  }, []);

  const startSet = useCallback(
    (exercise: string, goal: number) => {
      const cleanExercise = finalizeExercise(exercise);
      setDraft({ exercise: cleanExercise, target: String(goal) });
      commitSession({ phase: 'active', exercise: cleanExercise, goal, reps: 0 });
      clearUndo();
      impact('medium');
    },
    [clearUndo, commitSession],
  );

  const addRep = useCallback(() => {
    const current = sessionRef.current;
    if (current.phase !== 'active') return;

    const nextReps = Math.min(current.goal, current.reps + 1);
    const completes = nextReps >= current.goal;
    commitSession(
      completes
        ? { ...current, reps: current.goal, phase: 'complete' }
        : { ...current, reps: nextReps },
    );
    clearUndo();

    if (completes) {
      notify('success');
    } else if (current.goal - nextReps <= 3) {
      impact('medium');
    } else {
      impact('light');
    }
  }, [clearUndo, commitSession]);

  const removeRep = useCallback(() => {
    const current = sessionRef.current;
    if (current.phase !== 'active' || current.reps <= 0) return;

    commitSession({ ...current, reps: current.reps - 1 });
    clearUndo();
    impact('light');
  }, [clearUndo, commitSession]);

  const resetSet = useCallback(() => {
    const current = sessionRef.current;
    if (current.phase !== 'active' || current.reps <= 0) return;

    const previousReps = current.reps;
    commitSession({ ...current, reps: 0 });
    clearUndoTimer();
    setUndoReps(previousReps);
    undoTimeoutRef.current = window.setTimeout(() => {
      setUndoReps(null);
      undoTimeoutRef.current = null;
    }, UNDO_WINDOW_MS);
    impact('medium');
  }, [clearUndoTimer, commitSession]);

  const undoReset = useCallback(() => {
    if (undoReps === null) return;

    const current = sessionRef.current;
    if (current.phase !== 'active') return;

    commitSession({
      ...current,
      reps: Math.max(0, Math.min(current.goal - 1, undoReps)),
    });
    clearUndo();
    impact('light');
  }, [undoReps, clearUndo, commitSession]);

  const applyEdit = useCallback(
    (exercise: string, goal: number) => {
      const cleanExercise = finalizeExercise(exercise);
      setDraft({ exercise: cleanExercise, target: String(goal) });

      const current = sessionRef.current;
      if (current.phase !== 'active') return;

      if (goal <= current.reps) {
        commitSession({ ...current, exercise: cleanExercise, goal, reps: goal, phase: 'complete' });
        notify('success');
      } else {
        commitSession({ ...current, exercise: cleanExercise, goal });
        impact('medium');
      }
      clearUndo();
    },
    [clearUndo, commitSession],
  );

  const startAnotherSet = useCallback(() => {
    const current = sessionRef.current;
    if (current.phase !== 'complete') return;

    commitSession({ ...current, phase: 'active', reps: 0 });
    clearUndo();
    impact('medium');
  }, [clearUndo, commitSession]);

  const changeGoal = useCallback(() => {
    const current = sessionRef.current;
    if (current.phase !== 'complete') return;

    setDraft({ exercise: current.exercise, target: String(current.goal) });
    commitSession({ ...current, phase: 'setup', reps: 0 });
    clearUndo();
  }, [clearUndo, commitSession]);

  return (
    <div className="app">
      <div className="ambient" aria-hidden="true" />

      {session.phase === 'setup' && (
        <SetupScreen draft={draft} onDraftChange={handleDraftChange} onStart={startSet} />
      )}

      {session.phase === 'active' && (
        <ActiveScreen
          session={session}
          undoReps={undoReps}
          onAdd={addRep}
          onMinus={removeRep}
          onReset={resetSet}
          onUndoReset={undoReset}
          onApplyEdit={applyEdit}
        />
      )}

      {session.phase === 'complete' && (
        <CompleteScreen
          session={session}
          celebrationKey={celebrationKey}
          onAgain={startAnotherSet}
          onChangeGoal={changeGoal}
        />
      )}
    </div>
  );
}
