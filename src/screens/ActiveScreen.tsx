import { useCallback, useEffect, useState } from 'react';
import { PencilIcon, MinusIcon, ResetIcon, UndoIcon } from '../components/Icons';
import { TopBar } from '../components/TopBar';
import type { Session } from '../lib/session';
import { EditSheet } from './EditSheet';

interface ActiveScreenProps {
  session: Session;
  undoReps: number | null;
  onAdd: () => void;
  onMinus: () => void;
  onReset: () => void;
  onUndoReset: () => void;
  onApplyEdit: (exercise: string, goal: number) => void;
}

const RING_RADIUS = 126;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const TICKS = Array.from({ length: 60 }, (_, index) => {
  const angle = ((-90 + index * 6) * Math.PI) / 180;
  const major = index % 5 === 0;
  const inner = major ? 144 : 147.5;
  const outer = 154;

  return {
    major,
    x1: (160 + Math.cos(angle) * inner).toFixed(2),
    y1: (160 + Math.sin(angle) * inner).toFixed(2),
    x2: (160 + Math.cos(angle) * outer).toFixed(2),
    y2: (160 + Math.sin(angle) * outer).toFixed(2),
  };
});

export function ActiveScreen({
  session,
  undoReps,
  onAdd,
  onMinus,
  onReset,
  onUndoReset,
  onApplyEdit,
}: ActiveScreenProps) {
  const { reps, goal, exercise } = session;
  const [editOpen, setEditOpen] = useState(false);
  const [burstKey, setBurstKey] = useState(0);

  const progress = Math.min(1, Math.max(0, reps / goal));
  const remaining = Math.max(0, goal - reps);
  const dashOffset = RING_CIRCUMFERENCE * (1 - progress);
  const countClass = reps >= 1000 ? ' rep-count--4' : reps >= 100 ? ' rep-count--3' : '';
  const exerciseTitle = exercise || 'Workout';

  const closeEdit = useCallback(() => setEditOpen(false), []);

  const handleSaveEdit = useCallback(
    (nextExercise: string, nextGoal: number) => {
      setEditOpen(false);
      onApplyEdit(nextExercise, nextGoal);
    },
    [onApplyEdit],
  );

  const handleAdd = useCallback(() => {
    setBurstKey((key) => key + 1);
    onAdd();
  }, [onAdd]);

  useEffect(() => {
    if (editOpen) return undefined;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;

      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, button, a, [contenteditable="true"]')) return;

      if (
        event.key === ' ' ||
        event.key === 'Spacebar' ||
        event.key === 'ArrowUp' ||
        event.key === '+' ||
        event.key === '='
      ) {
        event.preventDefault();
        handleAdd();
      } else if (event.key === 'ArrowDown' || event.key === '-' || event.key === '_') {
        event.preventDefault();
        if (reps > 0) onMinus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [editOpen, handleAdd, onMinus, reps]);

  return (
    <section className="screen session-screen" aria-labelledby="exercise-title">
      <TopBar phase="active" />

      <div className="session-head">
        <div className="session-title-wrap">
          <p className="eyebrow">
            <span className="eyebrow-rule" aria-hidden="true" />
            EXERCISE
          </p>
          <h1 id="exercise-title" className="exercise-title" title={exerciseTitle}>
            {exerciseTitle}
          </h1>
        </div>
        <button
          type="button"
          data-haptic="light"
          className="edit-button"
          onClick={() => setEditOpen(true)}
          aria-label="Edit exercise or goal"
        >
          <PencilIcon />
          <span>Edit</span>
        </button>
      </div>

      <div className="session-stage">
        <div className="ring-area">
          <div
            className="ring-glow"
            aria-hidden="true"
            style={{
              opacity: 0.16 + progress * 0.46,
              transform: `scale(${0.78 + progress * 0.24})`,
            }}
          />
          <svg
            className="progress-ring"
            viewBox="0 0 320 320"
            role="img"
            aria-label={`${reps} of ${goal} reps complete`}
          >
            <defs>
              <linearGradient
                id="ring-gradient"
                x1="40"
                y1="300"
                x2="280"
                y2="20"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0" stopColor="#A2FF54" />
                <stop offset="0.55" stopColor="#C8FF3D" />
                <stop offset="1" stopColor="#F0FF8A" />
              </linearGradient>
            </defs>

            <g aria-hidden="true">
              {TICKS.map((tick, index) => (
                <line
                  key={index}
                  className={tick.major ? 'tick tick--major' : 'tick tick--minor'}
                  x1={tick.x1}
                  y1={tick.y1}
                  x2={tick.x2}
                  y2={tick.y2}
                />
              ))}
            </g>

            <circle className="ring-track" cx="160" cy="160" r={RING_RADIUS} />
            <circle
              className={`ring-progress${reps > 0 ? ' has-progress' : ''}`}
              cx="160"
              cy="160"
              r={RING_RADIUS}
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={dashOffset}
            />
          </svg>

          <div className="ring-center" aria-hidden="true">
            <span key={reps} className={`rep-count${countClass}`}>
              {reps}
            </span>
            <span className="rep-label">REPS</span>
          </div>
        </div>

        <div className="progress-meta">
          <p className="ratio" aria-label={`${reps} of ${goal} reps`}>
            <strong aria-hidden="true">{reps}</strong>
            <span aria-hidden="true">/ {goal}</span>
          </p>
          {undoReps !== null ? (
            <button
              type="button"
              className="undo-button"
              onClick={onUndoReset}
              aria-label={`Undo reset and restore ${undoReps} reps`}
            >
              <UndoIcon />
              Undo reset
            </button>
          ) : (
            <span className="remaining">{remaining} to go</span>
          )}
        </div>

        <p className="sr-only" aria-live="polite" aria-atomic="true">
          {reps} of {goal} reps complete
        </p>
      </div>

      <div className="session-controls">
        <div className="add-wrap">
          <button type="button" className="add-button" onClick={handleAdd}>
            <span className="add-button-label">+1 REP</span>
          </button>
          {burstKey > 0 && (
            <span key={burstKey} className="tap-burst" aria-hidden="true">
              +1
            </span>
          )}
        </div>

        <div className="secondary-controls">
          <button type="button" className="secondary-button" onClick={onMinus} disabled={reps === 0}>
            <MinusIcon />
            <span>Minus 1</span>
          </button>
          <button
            type="button"
            className="secondary-button secondary-button--reset"
            onClick={onReset}
            disabled={reps === 0}
          >
            <ResetIcon />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {editOpen && (
        <EditSheet exercise={exercise} goal={goal} reps={reps} onClose={closeEdit} onSave={handleSaveEdit} />
      )}
    </section>
  );
}
