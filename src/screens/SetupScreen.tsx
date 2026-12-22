import { useEffect, useId, useRef, type KeyboardEvent } from 'react';
import { GoalPicker } from '../components/GoalDial';
import { ArrowRightIcon, ArrowUpIcon, SlidersIcon } from '../components/Icons';
import {
  MAX_EXERCISE_LENGTH,
  sanitizeExercise,
  type HapticLevel,
} from '../lib/session';

interface SetupScreenProps {
  exercise: string;
  goal: number;
  haptic: HapticLevel;
  onExerciseChange: (value: string) => void;
  onGoalChange: (goal: number) => void;
  onGoalCommit: (goal: number) => void;
  onStart: () => void;
  onOpenSettings: () => void;
}

export function SetupScreen({
  exercise,
  goal,
  haptic,
  onExerciseChange,
  onGoalChange,
  onGoalCommit,
  onStart,
  onOpenSettings,
}: SetupScreenProps) {
  const exerciseId = `setup-exercise-${useId().replace(/:/g, '')}`;
  const titleRef = useRef<HTMLHeadingElement>(null);

  // When the screen opens with no focus target, start at the heading.
  useEffect(() => {
    if (document.activeElement === document.body) {
      titleRef.current?.focus({ preventScroll: true });
    }
  }, []);

  const handleExerciseKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      onStart();
    }
  };

  return (
    <section className="screen setup-screen" aria-labelledby="setup-title">
      <header className="screen-top">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <ArrowUpIcon />
          </span>
          <span className="brand-name">ONE MORE</span>
        </div>
        <button
          type="button"
          className="icon-button"
          onClick={onOpenSettings}
          aria-label="Open feedback settings"
        >
          <SlidersIcon />
        </button>
      </header>

      <div className="setup-body">
        <div className="setup-intro">
          <p className="eyebrow">NEW SET</p>
          <h1 id="setup-title" className="setup-title" ref={titleRef} tabIndex={-1}>
            SET YOUR <span>GOAL.</span>
          </h1>
        </div>

        <GoalPicker
          value={goal}
          onChange={onGoalChange}
          onCommit={onGoalCommit}
          haptic={haptic}
        />

        <div className="exercise-field">
          <label className="field-label" htmlFor={exerciseId}>
            <span>EXERCISE</span>
            <span>OPTIONAL</span>
          </label>
          <input
            id={exerciseId}
            className="exercise-input"
            type="text"
            value={exercise}
            onChange={(event) => onExerciseChange(sanitizeExercise(event.target.value))}
            onKeyDown={handleExerciseKeyDown}
            placeholder="e.g. Pull-ups"
            maxLength={MAX_EXERCISE_LENGTH}
            autoComplete="off"
            autoCapitalize="words"
            spellCheck={false}
            enterKeyHint="done"
          />
        </div>

        <button type="button" className="primary-button start-button" onClick={onStart}>
          <span>START SET</span>
          <span className="button-icon" aria-hidden="true">
            <ArrowRightIcon />
          </span>
        </button>
      </div>
    </section>
  );
}
