import { useEffect, useId, useState, type CSSProperties } from 'react';
import type { Capabilities } from '../lib/feedback';
import {
  ACCENTS,
  HAPTIC_LEVELS,
  MAX_EXERCISE_LENGTH,
  getAccent,
  sanitizeExercise,
  type AccentId,
  type HapticLevel,
} from '../lib/session';
import { GoalPicker } from './GoalDial';
import { CloseIcon, MinusIcon, ResetIcon, UndoIcon } from './Icons';
import { Sheet } from './Sheet';

interface ControlsSheetProps {
  mode: 'active' | 'settings';
  exercise: string;
  goal: number;
  reps: number;
  undoReps: number | null;
  haptic: HapticLevel;
  sound: boolean;
  accent: AccentId;
  capabilities: Capabilities;
  onClose: () => void;
  onExerciseChange: (value: string) => void;
  onGoalCommit: (goal: number) => void;
  onRemoveRep: () => void;
  onReset: () => void;
  onUndoReset: () => void;
  onHapticChange: (level: HapticLevel) => void;
  onSoundChange: (on: boolean) => void;
  onAccentChange: (id: AccentId) => void;
}

export function ControlsSheet({
  mode,
  exercise,
  goal,
  reps,
  undoReps,
  haptic,
  sound,
  accent,
  capabilities,
  onClose,
  onExerciseChange,
  onGoalCommit,
  onRemoveRep,
  onReset,
  onUndoReset,
  onHapticChange,
  onSoundChange,
  onAccentChange,
}: ControlsSheetProps) {
  const titleId = `sheet-title-${useId().replace(/:/g, '')}`;
  const exerciseId = `sheet-exercise-${useId().replace(/:/g, '')}`;
  const [goalDraft, setGoalDraft] = useState(goal);
  const isActive = mode === 'active';
  const accentTheme = getAccent(accent);

  useEffect(() => {
    setGoalDraft(goal);
  }, [goal]);

  const handleGoalCommit = (next: number) => {
    setGoalDraft(next);
    onGoalCommit(next);
  };

  const soundHint =
    capabilities.sound === 'native'
      ? 'A subtle click for each rep and a short chime at the goal. Follows the silent switch, mixes with your music, and stays quiet if headphones disconnect.'
      : capabilities.sound === 'web'
        ? 'A subtle click for each rep and a short chime at the goal. Uses browser audio; the silent switch is not controlled.'
        : 'Sound is not available in this browser.';

  const hapticNote =
    capabilities.haptics === 'core'
      ? 'Taptic Engine · Core Haptics'
      : capabilities.haptics === 'basic'
        ? 'Basic vibration'
        : 'Not supported here';
  const soundNote =
    capabilities.sound === 'native'
      ? 'Native · silent switch aware'
      : capabilities.sound === 'web'
        ? 'Browser audio'
        : 'Not supported here';
  const wakeNote =
    capabilities.keepAwake === 'native'
      ? 'Kept awake in a set'
      : capabilities.keepAwake === 'web'
        ? 'Browser wake lock'
        : 'Not supported here';

  const limited =
    capabilities.haptics !== 'core' ||
    capabilities.sound !== 'native' ||
    capabilities.keepAwake !== 'native' ||
    !capabilities.routeGuard;

  return (
    <Sheet labelledBy={titleId} onClose={onClose}>
      <div className="sheet-header">
        <div>
          <p className="sheet-eyebrow">{isActive ? 'WORKOUT' : 'FEEDBACK'}</p>
          <h2 id={titleId} className="sheet-title">
            {isActive ? 'Controls' : 'Settings'}
          </h2>
        </div>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
          <CloseIcon />
        </button>
      </div>

      {isActive && (
        <>
          <section className="sheet-section">
            <div className="section-head">
              <h3>EXERCISE</h3>
              <span>Optional</span>
            </div>
            <div className="exercise-field exercise-field--sheet">
              <label className="sr-only" htmlFor={exerciseId}>
                Exercise name
              </label>
              <input
                id={exerciseId}
                className="exercise-input"
                type="text"
                value={exercise}
                onChange={(event) => onExerciseChange(sanitizeExercise(event.target.value))}
                placeholder="e.g. Pull-ups"
                maxLength={MAX_EXERCISE_LENGTH}
                autoComplete="off"
                autoCapitalize="words"
                spellCheck={false}
                enterKeyHint="done"
              />
            </div>
          </section>

          <section className="sheet-section sheet-section--goal">
            <div className="section-head section-head--wide">
              <h3>GOAL</h3>
              <span>{goalDraft} reps</span>
            </div>
            <GoalPicker
              value={goalDraft}
              onChange={setGoalDraft}
              onCommit={handleGoalCommit}
              haptic={haptic}
              compact
            />
          </section>

          <section className="sheet-section">
            <div className="section-head">
              <h3>SET</h3>
              <span>
                {reps} / {goalDraft}
              </span>
            </div>
            <div className="control-actions">
              <button
                type="button"
                className="control-row"
                onClick={onRemoveRep}
                disabled={reps === 0}
              >
                <span className="control-row-icon" aria-hidden="true">
                  <MinusIcon />
                </span>
                <span className="control-row-text">
                  <strong>Remove one rep</strong>
                  <small>{reps > 0 ? `${reps} counted so far` : 'No reps to remove'}</small>
                </span>
              </button>
              {undoReps !== null ? (
                <button
                  type="button"
                  className="control-row control-row--undo"
                  onClick={onUndoReset}
                >
                  <span className="control-row-icon" aria-hidden="true">
                    <UndoIcon />
                  </span>
                  <span className="control-row-text">
                    <strong>Undo reset</strong>
                    <small>Restore {undoReps} reps</small>
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  className="control-row control-row--danger"
                  onClick={onReset}
                  disabled={reps === 0}
                >
                  <span className="control-row-icon" aria-hidden="true">
                    <ResetIcon />
                  </span>
                  <span className="control-row-text">
                    <strong>Reset set</strong>
                    <small>Back to zero reps</small>
                  </span>
                </button>
              )}
            </div>
          </section>
        </>
      )}

      <section className="sheet-section">
        <div className="section-head">
          <h3>HAPTICS</h3>
          <span>
            {capabilities.haptics === 'none'
              ? 'Unavailable'
              : haptic === 'off'
                ? 'Off'
                : `${HAPTIC_LEVELS.find((level) => level.id === haptic)?.label ?? haptic} strength`}
          </span>
        </div>
        <div className="segmented" role="group" aria-label="Haptic strength">
          {HAPTIC_LEVELS.map((level) => (
            <button
              key={level.id}
              type="button"
              className={`segment${haptic === level.id ? ' is-active' : ''}`}
              aria-pressed={haptic === level.id}
              disabled={capabilities.haptics === 'none' && level.id !== 'off'}
              onClick={() => onHapticChange(level.id)}
            >
              {level.label}
            </button>
          ))}
        </div>
        {capabilities.haptics === 'none' && (
          <p className="inline-note">
            Haptics are not supported on this device. Open One More on an iPhone to use the Taptic
            Engine.
          </p>
        )}
      </section>

      <section className="sheet-section">
        <div className="toggle-row">
          <div className="toggle-copy">
            <h3>SOUND</h3>
            <p className="inline-note">{soundHint}</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={sound}
            aria-label="Rep sounds"
            className={`switch${sound ? ' is-on' : ''}`}
            disabled={capabilities.sound === 'none'}
            onClick={() => onSoundChange(!sound)}
          >
            <span className="switch-knob" aria-hidden="true" />
          </button>
        </div>
      </section>

      <section className="sheet-section">
        <div className="section-head">
          <h3>ACCENT</h3>
          <span>{accentTheme.name}</span>
        </div>
        <div className="swatches" role="group" aria-label="Accent colour">
          {ACCENTS.map((theme) => (
            <button
              key={theme.id}
              type="button"
              className={`swatch${accent === theme.id ? ' is-active' : ''}`}
              style={
                {
                  '--swatch': theme.accent,
                  '--swatch-bright': theme.bright,
                } as CSSProperties
              }
              aria-label={`${theme.name} accent`}
              aria-pressed={accent === theme.id}
              onClick={() => onAccentChange(theme.id)}
            >
              <span className="swatch-dot" aria-hidden="true" />
            </button>
          ))}
        </div>
      </section>

      <section className="sheet-section">
        <div className="section-head">
          <h3>DEVICE</h3>
          <span>{limited ? 'Web limits' : 'Full native'}</span>
        </div>
        <div className="device-grid">
          <div className="device-row">
            <span>Haptics</span>
            <strong>{hapticNote}</strong>
          </div>
          <div className="device-row">
            <span>Sound</span>
            <strong>{soundNote}</strong>
          </div>
          <div className="device-row">
            <span>Screen</span>
            <strong>{wakeNote}</strong>
          </div>
        </div>
        {limited && (
          <p className="device-note">
            {capabilities.routeGuard
              ? 'Some feedback features are limited on this device. Core Haptics needs an iPhone with a Taptic Engine.'
              : 'This is the web version. The iPhone app adds Core Haptics, silent-switch aware sound, headphone-unplug protection, and native screen wake lock.'}
          </p>
        )}
      </section>

      <button type="button" className="sheet-done" onClick={onClose}>
        Done
      </button>
    </Sheet>
  );
}
