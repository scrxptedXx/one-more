import type { FormEvent } from 'react';
import { ArrowRightIcon, MinusIcon, PlusIcon } from '../components/Icons';
import { TopBar } from '../components/TopBar';
import {
  EXERCISE_SUGGESTIONS,
  MAX_EXERCISE_LENGTH,
  MAX_GOAL,
  MIN_GOAL,
  TARGET_PRESETS,
  finalizeExercise,
  parseTarget,
  sanitizeExercise,
  sanitizeTargetInput,
  type Draft,
} from '../lib/session';

interface SetupScreenProps {
  draft: Draft;
  onDraftChange: (next: Draft) => void;
  onStart: (exercise: string, goal: number) => void;
}

export function SetupScreen({ draft, onDraftChange, onStart }: SetupScreenProps) {
  const target = parseTarget(draft.target);
  const normalizedExercise = finalizeExercise(draft.exercise).toLowerCase();
  const numericTarget = target ?? 0;

  const setTarget = (value: string) => {
    onDraftChange({ ...draft, target: sanitizeTargetInput(value) });
  };

  const stepTarget = (delta: number) => {
    const next = Math.min(MAX_GOAL, Math.max(MIN_GOAL, numericTarget + delta));
    setTarget(String(next));
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (target === null) return;
    onStart(finalizeExercise(draft.exercise), target);
  };

  return (
    <section className="screen setup-screen" aria-labelledby="setup-title">
      <TopBar phase="setup" />

      <form className="setup-content" onSubmit={handleSubmit} noValidate>
        <div className="intro">
          <p className="eyebrow">
            <span className="eyebrow-rule" aria-hidden="true" />
            NEW SESSION
          </p>
          <h1 id="setup-title" className="hero-title">
            SET YOUR <br />
            <span className="accent">TARGET.</span>
          </h1>
          <p className="lede">Choose a goal, name your exercise, and count every rep.</p>
        </div>

        <div className="setup-fields">
          <div className="panel">
            <label className="field-label" htmlFor="exercise-input">
              EXERCISE
              <span className="field-optional">OPTIONAL</span>
            </label>
            <input
              id="exercise-input"
              className="text-input"
              type="text"
              value={draft.exercise}
              onChange={(event) => {
                onDraftChange({ ...draft, exercise: sanitizeExercise(event.target.value) });
              }}
              placeholder="e.g. Neck Flexors"
              maxLength={MAX_EXERCISE_LENGTH}
              autoComplete="off"
              autoCapitalize="words"
              spellCheck={false}
              enterKeyHint="done"
            />
            <div className="chip-row" role="group" aria-label="Exercise suggestions">
              {EXERCISE_SUGGESTIONS.map((option) => {
                const isActive = normalizedExercise === option.toLowerCase();
                return (
                  <button
                    key={option}
                    type="button"
                    data-haptic="selection"
                    className={`chip${isActive ? ' is-active' : ''}`}
                    aria-pressed={isActive}
                    onClick={() => onDraftChange({ ...draft, exercise: option })}
                  >
                    {option}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="panel target-panel">
            <div className="label-row">
              <label className="field-label" htmlFor="target-input">
                TARGET REPS
              </label>
              <span className="target-range">1–9,999</span>
            </div>

            <div className="target-row">
              <input
                id="target-input"
                className="target-input"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={draft.target}
                onChange={(event) => setTarget(event.target.value)}
                placeholder="50"
                maxLength={4}
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="go"
                aria-invalid={target === null}
                aria-describedby={target === null ? 'target-error' : undefined}
              />
              <div className="stepper" role="group" aria-label="Adjust target">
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
            </div>

            {target === null && (
              <p id="target-error" className="field-error" role="alert">
                Enter a target from 1 to 9,999 reps.
              </p>
            )}

            <div className="preset-row" role="group" aria-label="Target presets">
              {TARGET_PRESETS.map((preset) => {
                const isActive = target === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    data-haptic="selection"
                    className={`preset-button${isActive ? ' is-active' : ''}`}
                    aria-pressed={isActive}
                    onClick={() => setTarget(String(preset))}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="setup-actions">
          <button type="submit" className="primary-button" disabled={target === null}>
            <span>START SET</span>
            <span className="button-icon" aria-hidden="true">
              <ArrowRightIcon />
            </span>
          </button>
        </div>
      </form>
    </section>
  );
}
