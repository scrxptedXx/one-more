import {
  memo,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { hapticAction, hapticSnap, hapticTick } from '../lib/feedback';
import {
  DIAL_MAX,
  MAX_GOAL,
  MIN_GOAL,
  clampGoal,
  parseTarget,
  sanitizeTargetInput,
  type HapticLevel,
} from '../lib/session';
import { MinusIcon, PlusIcon } from './Icons';

const VIEW = 320;
const CENTER = VIEW / 2;
const RING_RADIUS = 118;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const UNITS_PER_TURN = DIAL_MAX; // One full turn = 100 reps.
const DEGREES_PER_UNIT = 360 / UNITS_PER_TURN;
const TICK_COUNT = 100;

const TICKS = Array.from({ length: TICK_COUNT }, (_, index) => {
  const angle = ((index * 3.6 - 90) * Math.PI) / 180;
  const major = index % 5 === 0;
  const strong = index % 10 === 0;
  const inner = strong ? 138 : major ? 140 : 143;
  const outer = strong ? 154 : major ? 151 : 147;
  return {
    key: index,
    x1: (CENTER + Math.cos(angle) * inner).toFixed(2),
    y1: (CENTER + Math.sin(angle) * inner).toFixed(2),
    x2: (CENTER + Math.cos(angle) * outer).toFixed(2),
    y2: (CENTER + Math.sin(angle) * outer).toFixed(2),
    className: strong ? 'dial-tick dial-tick--strong' : major ? 'dial-tick dial-tick--major' : 'dial-tick',
  };
});

const DialTicks = memo(function DialTicks() {
  return (
    <g className="dial-ticks">
      {TICKS.map((tick) => (
        <line key={tick.key} className={tick.className} x1={tick.x1} y1={tick.y1} x2={tick.x2} y2={tick.y2} />
      ))}
    </g>
  );
});

function clampFloat(value: number): number {
  return Math.min(MAX_GOAL, Math.max(MIN_GOAL, value));
}

function pointerAngle(clientX: number, clientY: number, rect: DOMRect): number {
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  return (Math.atan2(clientY - cy, clientX - cx) * 180) / Math.PI;
}

function normalizeDelta(delta: number): number {
  let value = delta;
  while (value > 180) value -= 360;
  while (value < -180) value += 360;
  return value;
}

interface DragState {
  pointerId: number;
  lastAngle: number;
  lastTime: number;
  velocity: number;
}

interface GoalDialProps {
  value: number;
  onChange: (value: number) => void;
  onCommit: (value: number) => void;
  haptic: HapticLevel;
  suspended?: boolean;
}

function GoalDial({ value, onChange, onCommit, haptic, suspended = false }: GoalDialProps) {
  const [display, setDisplay] = useState(value);
  const gradientId = `dial-grad-${useId().replace(/:/g, '')}`;
  const displayRef = useRef(value);
  const lastEmittedRef = useRef(Math.round(value));
  const onChangeRef = useRef(onChange);
  const onCommitRef = useRef(onCommit);
  const hapticRef = useRef(haptic);
  const suspendedRef = useRef(suspended);
  const interactionRef = useRef<'idle' | 'drag' | 'momentum' | 'snap'>('idle');
  const dragRef = useRef<DragState | null>(null);
  const rafRef = useRef<number | null>(null);
  const reducedMotionRef = useRef(false);

  onChangeRef.current = onChange;
  onCommitRef.current = onCommit;
  hapticRef.current = haptic;
  suspendedRef.current = suspended;

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => {
      reducedMotionRef.current = media.matches;
    };
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  const cancelMotion = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  useEffect(() => cancelMotion, [cancelMotion]);

  // Follow external value changes (typed goal, trim buttons) when the dial is idle.
  useEffect(() => {
    if (dragRef.current || interactionRef.current !== 'idle') return;
    const next = clampFloat(value);
    if (Math.abs(displayRef.current - next) > 0.001) {
      displayRef.current = next;
      setDisplay(next);
    }
    lastEmittedRef.current = Math.round(next);
  }, [value]);

  // Freeze the dial while the exact-goal form is open.
  useEffect(() => {
    if (!suspended) return;
    cancelMotion();
    dragRef.current = null;
    interactionRef.current = 'idle';
    const next = clampFloat(value);
    displayRef.current = next;
    setDisplay(next);
    lastEmittedRef.current = Math.round(next);
  }, [suspended, value, cancelMotion]);

  const updateDisplay = useCallback((next: number) => {
    const clamped = clampFloat(next);
    displayRef.current = clamped;
    setDisplay(clamped);
    const rounded = clampGoal(clamped);
    if (rounded !== lastEmittedRef.current) {
      lastEmittedRef.current = rounded;
      hapticTick(hapticRef.current);
      onChangeRef.current(rounded);
    }
  }, []);

  const startSnap = useCallback(() => {
    cancelMotion();
    const from = displayRef.current;
    const to = clampGoal(Math.round(from));
    interactionRef.current = 'snap';
    hapticSnap(hapticRef.current);

    const finish = () => {
      rafRef.current = null;
      displayRef.current = to;
      setDisplay(to);
      if (lastEmittedRef.current !== to) {
        lastEmittedRef.current = to;
        onChangeRef.current(to);
      }
      interactionRef.current = 'idle';
      onCommitRef.current(to);
    };

    if (reducedMotionRef.current) {
      finish();
      return;
    }

    const duration = 130;
    const startTime = performance.now();
    const animate = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = from + (to - from) * eased;
      displayRef.current = current;
      setDisplay(current);
      if (progress < 1) {
        rafRef.current = requestAnimationFrame(animate);
        return;
      }
      finish();
    };
    rafRef.current = requestAnimationFrame(animate);
  }, [cancelMotion]);

  const startMomentum = useCallback(
    (initialVelocity: number) => {
      cancelMotion();
      interactionRef.current = 'momentum';
      let velocity = Math.max(-1600, Math.min(1600, initialVelocity));
      let last = performance.now();

      const step = (now: number) => {
        const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
        last = now;
        velocity *= Math.exp(-3.8 * dt);
        let next = displayRef.current + (velocity * dt) / DEGREES_PER_UNIT;
        if (next <= MIN_GOAL || next >= MAX_GOAL) {
          next = clampFloat(next);
          velocity = 0;
        }
        updateDisplay(next);
        if (Math.abs(velocity) < 12) {
          rafRef.current = null;
          startSnap();
          return;
        }
        rafRef.current = requestAnimationFrame(step);
      };
      rafRef.current = requestAnimationFrame(step);
    },
    [cancelMotion, startSnap, updateDisplay],
  );

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (suspendedRef.current) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (dragRef.current) return;
    cancelMotion();
    const rect = event.currentTarget.getBoundingClientRect();
    dragRef.current = {
      pointerId: event.pointerId,
      lastAngle: pointerAngle(event.clientX, event.clientY, rect),
      lastTime: event.timeStamp,
      velocity: 0,
    };
    interactionRef.current = 'drag';
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is not available in some browsers.
    }
    event.preventDefault();
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const angle = pointerAngle(event.clientX, event.clientY, rect);
    const delta = normalizeDelta(angle - drag.lastAngle);
    const dt = event.timeStamp - drag.lastTime;
    if (dt > 0 && dt < 200) {
      const instant = (delta / dt) * 1000;
      drag.velocity = drag.velocity * 0.65 + instant * 0.35;
    } else if (dt >= 200) {
      drag.velocity = 0;
    }
    drag.lastAngle = angle;
    drag.lastTime = event.timeStamp;
    updateDisplay(displayRef.current + delta / DEGREES_PER_UNIT);
  };

  const finishDrag = (event: PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Capture may already be released.
    }
    const idleFor = event.timeStamp - drag.lastTime;
    const velocity = cancelled || idleFor > 90 ? 0 : drag.velocity;
    if (!reducedMotionRef.current && Math.abs(velocity) > 35) {
      startMomentum(velocity);
    } else {
      startSnap();
    }
  };

  const applyDiscrete = (nextGoal: number) => {
    cancelMotion();
    dragRef.current = null;
    const next = clampGoal(nextGoal);
    displayRef.current = next;
    setDisplay(next);
    hapticSnap(hapticRef.current);
    if (lastEmittedRef.current !== next) {
      lastEmittedRef.current = next;
      onChangeRef.current(next);
    }
    onCommitRef.current(next);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (suspendedRef.current) return;
    const current = Math.round(displayRef.current);
    let next: number | null = null;
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowUp':
        next = current + 1;
        break;
      case 'ArrowLeft':
      case 'ArrowDown':
        next = current - 1;
        break;
      case 'PageUp':
        next = current + 10;
        break;
      case 'PageDown':
        next = current - 10;
        break;
      case 'Home':
        next = MIN_GOAL;
        break;
      case 'End':
        next = MAX_GOAL;
        break;
      default:
        return;
    }
    event.preventDefault();
    applyDiscrete(next);
  };

  const rounded = Math.max(MIN_GOAL, Math.round(display));
  const fraction = Math.max(0, Math.min(1, display / DIAL_MAX));
  const dashOffset = RING_CIRCUMFERENCE * (1 - fraction);
  const thumbAngle = (fraction * 2 * Math.PI) - Math.PI / 2;
  const thumbX = CENTER + Math.cos(thumbAngle) * RING_RADIUS;
  const thumbY = CENTER + Math.sin(thumbAngle) * RING_RADIUS;

  return (
    <div className="goal-dial">
      <div className="dial-aura" aria-hidden="true" />
      <div
        className="dial-surface"
        role="slider"
        tabIndex={0}
        aria-label="Goal reps"
        aria-valuemin={MIN_GOAL}
        aria-valuemax={MAX_GOAL}
        aria-valuenow={rounded}
        aria-valuetext={`${rounded} reps`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(event) => finishDrag(event, false)}
        onPointerCancel={(event) => finishDrag(event, true)}
        onLostPointerCapture={(event) => finishDrag(event, true)}
        onKeyDown={handleKeyDown}
      >
        <svg className="dial-svg" viewBox={`0 0 ${VIEW} ${VIEW}`} aria-hidden="true">
          <defs>
            <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" className="dial-grad-stop dial-grad-stop--deep" />
              <stop offset="55%" className="dial-grad-stop dial-grad-stop--accent" />
              <stop offset="100%" className="dial-grad-stop dial-grad-stop--bright" />
            </linearGradient>
          </defs>
          <DialTicks />
          <circle className="dial-track" cx={CENTER} cy={CENTER} r={RING_RADIUS} />
          <circle
            className="dial-arc"
            cx={CENTER}
            cy={CENTER}
            r={RING_RADIUS}
            stroke={`url(#${gradientId})`}
            strokeDasharray={RING_CIRCUMFERENCE}
            strokeDashoffset={dashOffset}
            transform={`rotate(-90 ${CENTER} ${CENTER})`}
          />
          <circle className="dial-thumb-glow" cx={thumbX} cy={thumbY} r={19} />
          <circle className="dial-thumb" cx={thumbX} cy={thumbY} r={10.5} />
        </svg>
        <div className="dial-center" aria-hidden="true">
          <span className="dial-value">{rounded}</span>
          <span className="dial-label">REPS</span>
        </div>
      </div>
    </div>
  );
}

interface GoalPickerProps {
  value: number;
  onChange: (value: number) => void;
  onCommit: (value: number) => void;
  haptic: HapticLevel;
  compact?: boolean;
}

export function GoalPicker({ value, onChange, onCommit, haptic, compact = false }: GoalPickerProps) {
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState('');
  const typeButtonRef = useRef<HTMLButtonElement>(null);
  const inputId = `goal-input-${useId().replace(/:/g, '')}`;
  const errorId = `${inputId}-error`;
  const parsed = parseTarget(typed);
  const invalid = typed.length > 0 && parsed === null;

  const openTyping = () => {
    setTyped(String(clampGoal(value)));
    setTyping(true);
  };

  const closeTyping = () => {
    setTyping(false);
    setTyped('');
    // The form unmounts with its buttons; return focus to the control that opened it.
    typeButtonRef.current?.focus({ preventScroll: true });
  };

  const submitTyped = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (parsed === null) return;
    hapticAction(haptic, 'medium');
    onChange(parsed);
    onCommit(parsed);
    closeTyping();
  };

  const step = (delta: number) => {
    const next = clampGoal(Math.round(value) + delta);
    hapticSnap(haptic);
    if (next === value) return;
    onChange(next);
    onCommit(next);
  };

  return (
    <div className={`goal-picker${compact ? ' goal-picker--compact' : ''}`}>
      <GoalDial
        value={value}
        onChange={onChange}
        onCommit={onCommit}
        haptic={haptic}
        suspended={typing}
      />

      <div className="dial-trims">
        <button
          type="button"
          className="trim-button"
          onClick={() => step(-1)}
          disabled={value <= MIN_GOAL}
          aria-label="Decrease goal by one rep"
        >
          <MinusIcon />
        </button>
        <button
          type="button"
          className="type-button"
          ref={typeButtonRef}
          onClick={openTyping}
          aria-label={`Type exact goal. Current goal is ${value} reps`}
        >
          Type exact goal
        </button>
        <button
          type="button"
          className="trim-button"
          onClick={() => step(1)}
          disabled={value >= MAX_GOAL}
          aria-label="Increase goal by one rep"
        >
          <PlusIcon />
        </button>
      </div>

      {typing && (
        <form className="goal-type-form" onSubmit={submitTyped} noValidate>
          <label className="sr-only" htmlFor={inputId}>
            Exact goal reps, 1 to 9999
          </label>
          <input
            id={inputId}
            className="goal-type-input"
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="off"
            enterKeyHint="done"
            maxLength={4}
            value={typed}
            onChange={(event) => setTyped(sanitizeTargetInput(event.target.value))}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                closeTyping();
              }
            }}
            aria-invalid={invalid}
            aria-describedby={invalid ? errorId : undefined}
            autoFocus
          />
          <button type="submit" className="goal-type-apply" disabled={parsed === null}>
            Set
          </button>
          <button
            type="button"
            className="goal-type-cancel"
            data-escape-cancel="true"
            onClick={() => closeTyping()}
          >
            Cancel
          </button>
          {invalid && (
            <p id={errorId} className="goal-type-error" role="alert">
              Enter a goal from 1 to 9,999.
            </p>
          )}
        </form>
      )}
    </div>
  );
}
