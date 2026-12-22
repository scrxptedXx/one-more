import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import type { Session } from '../lib/session';

interface ActiveScreenProps {
  session: Session;
  paused: boolean;
  onAdd: () => void;
  onOpenControls: () => void;
}

interface PointerInfo {
  startX: number;
  startY: number;
  timer: number;
  long: boolean;
  moved: boolean;
}

const LONG_PRESS_MS = 520;
const MOVE_TOLERANCE_PX = 18;
const VIEW = 320;
const CENTER = VIEW / 2;
const RING_RADIUS = 126;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const TICK_COUNT = 60;

const RING_TICKS = Array.from({ length: TICK_COUNT }, (_, index) => {
  const angle = ((index * 6 - 90) * Math.PI) / 180;
  const major = index % 5 === 0;
  const inner = major ? 143 : 147;
  const outer = major ? 155 : 152;
  return {
    key: index,
    x1: (CENTER + Math.cos(angle) * inner).toFixed(2),
    y1: (CENTER + Math.sin(angle) * inner).toFixed(2),
    x2: (CENTER + Math.cos(angle) * outer).toFixed(2),
    y2: (CENTER + Math.sin(angle) * outer).toFixed(2),
    className: major ? 'ring-tick ring-tick--major' : 'ring-tick',
  };
});

export function ActiveScreen({ session, paused, onAdd, onOpenControls }: ActiveScreenProps) {
  const { reps, goal, exercise } = session;
  const [pulseKey, setPulseKey] = useState(0);
  const pointersRef = useRef(new Map<number, PointerInfo>());
  const surfaceRef = useRef<HTMLDivElement>(null);
  const pausedRef = useRef(paused);
  const onAddRef = useRef(onAdd);
  const onOpenControlsRef = useRef(onOpenControls);
  pausedRef.current = paused;
  onAddRef.current = onAdd;
  onOpenControlsRef.current = onOpenControls;

  const clearAllPointers = useCallback(() => {
    pointersRef.current.forEach((entry) => window.clearTimeout(entry.timer));
    pointersRef.current.clear();
  }, []);

  useEffect(() => {
    if (paused) clearAllPointers();
  }, [paused, clearAllPointers]);

  useEffect(() => () => clearAllPointers(), [clearAllPointers]);

  // Move screen-reader and keyboard focus onto the tap surface when a set begins.
  useEffect(() => {
    surfaceRef.current?.focus({ preventScroll: true });
  }, []);

  const countOne = useCallback(() => {
    if (pausedRef.current) return;
    setPulseKey((key) => key + 1);
    onAddRef.current();
  }, []);

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (pausedRef.current) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (pointersRef.current.has(event.pointerId)) return;

    const pointerId = event.pointerId;
    try {
      event.currentTarget.setPointerCapture(pointerId);
    } catch {
      // Pointer capture is not available in some browsers.
    }

    const entry: PointerInfo = {
      startX: event.clientX,
      startY: event.clientY,
      timer: 0,
      long: false,
      moved: false,
    };
    entry.timer = window.setTimeout(() => {
      if (pausedRef.current) return;
      const current = pointersRef.current.get(pointerId);
      if (!current || current.moved) return;
      current.long = true;
      onOpenControlsRef.current();
    }, LONG_PRESS_MS);

    pointersRef.current.set(pointerId, entry);
    event.preventDefault();
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const entry = pointersRef.current.get(event.pointerId);
    if (!entry || entry.long || entry.moved) return;
    const dx = event.clientX - entry.startX;
    const dy = event.clientY - entry.startY;
    if (dx * dx + dy * dy > MOVE_TOLERANCE_PX * MOVE_TOLERANCE_PX) {
      entry.moved = true;
      window.clearTimeout(entry.timer);
    }
  };

  const releasePointer = (event: PointerEvent<HTMLDivElement>, allowCount: boolean) => {
    const entry = pointersRef.current.get(event.pointerId);
    if (!entry) return;
    window.clearTimeout(entry.timer);
    pointersRef.current.delete(event.pointerId);
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Capture may already be released.
    }
    if (!allowCount || entry.long || entry.moved) return;
    countOne();
  };

  // Screen readers and keyboard activation send a click with detail 0.
  // Pointer taps are handled by pointerup so the click that follows (detail 1) is ignored.
  const handleClick = (event: MouseEvent<HTMLDivElement>) => {
    if (event.detail === 0) countOne();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!event.repeat) countOne();
    }
  };

  useEffect(() => {
    if (paused) return undefined;
    const handleWindowKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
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
        countOne();
      }
    };
    window.addEventListener('keydown', handleWindowKeyDown);
    return () => window.removeEventListener('keydown', handleWindowKeyDown);
  }, [paused, countOne]);

  const progress = Math.max(0, Math.min(1, reps / goal));
  const dashOffset = RING_CIRCUMFERENCE * (1 - progress);
  const countClass = reps >= 1000 ? ' rep-number--4' : reps >= 100 ? ' rep-number--3' : '';
  const title = exercise.trim() || 'WORKOUT';

  const ticks = useMemo(
    () =>
      RING_TICKS.map((tick) => (
        <line
          key={tick.key}
          className={tick.className}
          x1={tick.x1}
          y1={tick.y1}
          x2={tick.x2}
          y2={tick.y2}
        />
      )),
    [],
  );

  return (
    <section className="screen workout-screen" aria-label="Workout">
      <div
        className="workout-surface"
        ref={surfaceRef}
        role="button"
        tabIndex={0}
        aria-label="Count one rep. Press and hold anywhere for controls."
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(event) => releasePointer(event, true)}
        onPointerCancel={(event) => releasePointer(event, false)}
        onLostPointerCapture={(event) => releasePointer(event, false)}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        onContextMenu={(event) => event.preventDefault()}
      >
        <div
          className="workout-glow"
          aria-hidden="true"
          style={{
            opacity: 0.35 + progress * 0.45,
            transform: `scale(${0.82 + progress * 0.26})`,
          }}
        />

        <header className="workout-header">
          <span className="workout-title">{title}</span>
        </header>

        <div className="ring-stage">
          <div
            className="ring-aura"
            aria-hidden="true"
            style={{ opacity: 0.28 + progress * 0.4 }}
          />
          <svg className="progress-ring" viewBox={`0 0 ${VIEW} ${VIEW}`} aria-hidden="true">
            <defs>
              <linearGradient id="ringGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" className="ring-grad-stop ring-grad-stop--deep" />
                <stop offset="55%" className="ring-grad-stop ring-grad-stop--accent" />
                <stop offset="100%" className="ring-grad-stop ring-grad-stop--bright" />
              </linearGradient>
            </defs>
            <g className="ring-ticks">{ticks}</g>
            <circle className="ring-track" cx={CENTER} cy={CENTER} r={RING_RADIUS} />
            <circle
              className="ring-progress"
              cx={CENTER}
              cy={CENTER}
              r={RING_RADIUS}
              stroke="url(#ringGradient)"
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={dashOffset}
              transform={`rotate(-90 ${CENTER} ${CENTER})`}
            />
          </svg>

          <div className="ring-center" aria-hidden="true">
            <span key={reps} className={`rep-number${countClass}`}>
              {reps}
            </span>
            <span className="rep-goal">
              <strong>{reps}</strong>
              <span> / {goal}</span>
            </span>
          </div>

          {pulseKey > 0 && <span key={`wave-${pulseKey}`} className="tap-wave" aria-hidden="true" />}
        </div>

        <footer className="workout-footer">
          <span className="workout-hint">HOLD ANYWHERE FOR CONTROLS</span>
        </footer>

        {pulseKey > 0 && <span key={`flash-${pulseKey}`} className="screen-pulse" aria-hidden="true" />}
      </div>

      <button type="button" className="skip-controls" onClick={onOpenControls}>
        Open controls
      </button>

      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {reps} of {goal} reps
      </p>
    </section>
  );
}
