import { useState, type FormEvent } from 'react';
import { BottomSheet } from '../components/BottomSheet';
import { CloseIcon, MinusIcon, PlusIcon } from '../components/Icons';
import {
  MAX_EXERCISE_LENGTH,
  MAX_GOAL,
  MIN_GOAL,
  TARGET_PRESETS,
  finalizeExercise,
  parseTarget,
  sanitizeExercise,
  sanitizeTargetInput,
} from '../lib/session';

interface EditSheetProps {
  exercise: string;
  goal: number;
  reps: number;
  onClose: () => void;
  onSave: (exercise: string, goal: number) => void;
}

export function EditSheet({ exercise, goal, reps, onClose, onSave }: EditSheetProps) {
  const [exerciseValue, setExerciseValue] = useState(exercise);
  const [targetValue, setTargetValue] = useState(String(goal));

  const target = parseTarget(targetValue);
  const numericTarget = target ?? 0;
  const valid = target !== null;
  const willComplete = valid && target <= reps && reps > 0;

  const stepTarget = (delta: number) => {
    const next = Math.min(MAX_GOAL, Math.max(MIN_GOAL, numericTarget + delta));
    setTargetValue(String(next));
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (target === null) return;
    onSave(finalizeExercise(exerciseValue), target);
  };

  return (
    <BottomSheet labelledBy="edit-sheet-title" onClose={onClose}>
      <div className="sheet-header">
        <h2 id="edit-sheet-title" className="sheet-title">
          EDIT SET
        </h2>
        <button
          type="button"
          data-haptic="light"
          className="icon-button icon-button--small"
          onClick={onClose}
          aria-label="Close edit set"
        >
          <CloseIcon />
        </button>
      </div>

      <form className="sheet-form" onSubmit={handleSubmit} noValidate>
        <div className="sheet-field">
          <label className="field-label" htmlFor="edit-exercise">
            EXERCISE
            <span className="field-optional">OPTIONAL</span>
          </label>
          <input
            id="edit-exercise"
            className="sheet-input"
            type="text"
            value={exerciseValue}
            onChange={(event) => setExerciseValue(sanitizeExercise(event.target.value))}
            placeholder="e.g. Neck Flexors"
            maxLength={MAX_EXERCISE_LENGTH}
            autoComplete="off"
            autoCapitalize="words"
            spellCheck={false}
            enterKeyHint="done"
          />
        </div>

        <div className="sheet-field">
          <label className="field-label" htmlFor="edit-target">
            TARGET REPS
          </label>
          <div className="sheet-target-row">
            <button
              type="button"
              data-haptic="selection"
              className="step-button"
              onClick={() => stepTarget(-1)}
              disabled={numericTarget <= MIN_GOAL}
              aria-label="Decrease target by 1"
            >
              <MinusIcon />
            </button>
            <input
              id="edit-target"
              className="sheet-target-input"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              value={targetValue}
              onChange={(event) => setTargetValue(sanitizeTargetInput(event.target.value))}
              placeholder="50"
              maxLength={4}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="done"
              aria-invalid={!valid}
              aria-describedby={valid ? 'edit-target-note' : 'edit-target-error'}
            />
            <button
              type="button"
              data-haptic="selection"
              className="step-button"
              onClick={() => stepTarget(1)}
              disabled={numericTarget >= MAX_GOAL}
              aria-label="Increase target by 1"
            >
              <PlusIcon />
            </button>
          </div>

          {!valid && (
            <p id="edit-target-error" className="field-error" role="alert">
              Enter a target from 1 to 9,999 reps.
            </p>
          )}

          <div className="preset-row preset-row--compact" role="group" aria-label="Target presets">
            {TARGET_PRESETS.map((preset) => {
              const isActive = target === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  data-haptic="selection"
                  className={`preset-button${isActive ? ' is-active' : ''}`}
                  aria-pressed={isActive}
                  onClick={() => setTargetValue(String(preset))}
                >
                  {preset}
                </button>
              );
            })}
          </div>

          <p id="edit-target-note" className="sheet-note" aria-live="polite">
            {willComplete
              ? `Target is at or below your ${reps} reps. Saving finishes the set now.`
              : `Changes apply to this set. Your count stays at ${reps} ${reps === 1 ? 'rep' : 'reps'}.`}
          </p>
        </div>

        <div className="sheet-actions">
          <button type="submit" className="primary-button primary-button--center" disabled={!valid}>
            SAVE CHANGES
          </button>
          <button type="button" data-haptic="light" className="ghost-button" onClick={onClose}>
            CANCEL
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
