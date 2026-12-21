import { useCallback, useEffect, useRef, useState } from 'react';
import { ActiveScreen } from './screens/ActiveScreen';
import { CompleteScreen } from './screens/CompleteScreen';
import { SetupScreen } from './screens/SetupScreen';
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

function tapFeedback(duration: number) {
  try {
    if (typeof navigator.vibrate === 'function') navigator.vibrate(duration);
  } catch {
    // Vibration is optional and not available on every device.
  }
}

export default function App() {
  const [initialSession] = useState<Session>(loadSession);
  const [session, setSession] = useState<Session>(initialSession);
  const [draft, setDraft] = useState<Draft>(() => loadDraft(initialSession));
  const [celebrationKey, setCelebrationKey] = useState(0);
  const [undoReps, setUndoReps] = useState<number | null>(null);
  const undoTimeoutRef = useRef<number | null>(null);
  const previousPhaseRef = useRef<Phase>(session.phase);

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

  const handleDraftChange = useCallback((next: Draft) => {
    setDraft(next);
  }, []);

  const startSet = useCallback(
    (exercise: string, goal: number) => {
      const cleanExercise = finalizeExercise(exercise);
      setDraft({ exercise: cleanExercise, target: String(goal) });
      setSession({ phase: 'active', exercise: cleanExercise, goal, reps: 0 });
      clearUndo();
    },
    [clearUndo],
  );

  const addRep = useCallback(() => {
    setSession((previous) => {
      if (previous.phase !== 'active') return previous;

      const nextReps = Math.min(previous.goal, previous.reps + 1);
      if (nextReps >= previous.goal) {
        return { ...previous, reps: previous.goal, phase: 'complete' };
      }

      return { ...previous, reps: nextReps };
    });
    clearUndo();
    tapFeedback(8);
  }, [clearUndo]);

  const removeRep = useCallback(() => {
    setSession((previous) => {
      if (previous.phase !== 'active' || previous.reps <= 0) return previous;
      return { ...previous, reps: previous.reps - 1 };
    });
    clearUndo();
    tapFeedback(5);
  }, [clearUndo]);

  const resetSet = useCallback(() => {
    if (session.phase !== 'active' || session.reps <= 0) return;

    const previousReps = session.reps;
    setSession({ ...session, reps: 0 });
    clearUndoTimer();
    setUndoReps(previousReps);
    undoTimeoutRef.current = window.setTimeout(() => {
      setUndoReps(null);
      undoTimeoutRef.current = null;
    }, UNDO_WINDOW_MS);
    tapFeedback(14);
  }, [session, clearUndoTimer]);

  const undoReset = useCallback(() => {
    if (undoReps === null) return;

    setSession((previous) => {
      if (previous.phase !== 'active') return previous;
      return { ...previous, reps: Math.max(0, Math.min(previous.goal - 1, undoReps)) };
    });
    clearUndo();
  }, [undoReps, clearUndo]);

  const applyEdit = useCallback(
    (exercise: string, goal: number) => {
      const cleanExercise = finalizeExercise(exercise);
      setDraft({ exercise: cleanExercise, target: String(goal) });
      setSession((previous) => {
        if (previous.phase !== 'active') return previous;

        if (goal <= previous.reps) {
          return { ...previous, exercise: cleanExercise, goal, reps: goal, phase: 'complete' };
        }

        return { ...previous, exercise: cleanExercise, goal };
      });
      clearUndo();
    },
    [clearUndo],
  );

  const startAnotherSet = useCallback(() => {
    setSession((previous) => (previous.phase === 'complete' ? { ...previous, phase: 'active', reps: 0 } : previous));
    clearUndo();
  }, [clearUndo]);

  const changeGoal = useCallback(() => {
    setDraft({ exercise: session.exercise, target: String(session.goal) });
    setSession((previous) => (previous.phase === 'complete' ? { ...previous, phase: 'setup', reps: 0 } : previous));
    clearUndo();
  }, [session.exercise, session.goal, clearUndo]);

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
