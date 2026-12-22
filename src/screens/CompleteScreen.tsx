import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRightIcon, ArrowUpIcon } from '../components/Icons';
import { usePrefersReducedMotion } from '../lib/motion';
import type { Session } from '../lib/session';

interface CompleteScreenProps {
  session: Session;
  celebrationKey: number;
  onAgain: () => void;
  onChangeGoal: () => void;
}

interface Particle {
  id: number;
  tx: number;
  ty: number;
  delay: number;
  duration: number;
  rotate: number;
  width: number;
  height: number;
  color: string;
  round: boolean;
  opacity: number;
}

const VIEW = 320;
const CENTER = VIEW / 2;
const RING_RADIUS = 126;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function makeParticles(seed: number): Particle[] {
  let state = (Math.imul(seed, 2654435761) >>> 0) || 1;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const palette = [
    'var(--accent)',
    'var(--accent-bright)',
    '#F4F7F1',
    'var(--accent-extra)',
    'var(--accent-deep)',
  ];
  return Array.from({ length: 46 }, (_, index) => {
    const angle = (index / 46) * Math.PI * 2 + random() * 0.55;
    const distance = 105 + random() * 185;
    const width = 5 + random() * 6;
    const round = random() > 0.68;
    return {
      id: index,
      tx: Math.cos(angle) * distance,
      ty: Math.sin(angle) * distance * 0.92 + 86,
      delay: random() * 0.08,
      duration: 0.9 + random() * 0.65,
      rotate: (random() > 0.5 ? 1 : -1) * (200 + random() * 520),
      width,
      height: round ? width : 8 + random() * 10,
      color: palette[index % palette.length],
      round,
      opacity: 0.65 + random() * 0.35,
    };
  });
}

export function CompleteScreen({ session, celebrationKey, onAgain, onChangeGoal }: CompleteScreenProps) {
  const { goal, exercise } = session;
  const reducedMotion = usePrefersReducedMotion();
  const [armed, setArmed] = useState(celebrationKey === 0);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const celebrating = celebrationKey > 0;

  // Move screen-reader and keyboard focus to the result heading.
  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (celebrationKey === 0) {
      setArmed(true);
      return undefined;
    }
    setArmed(false);
    const timer = window.setTimeout(() => setArmed(true), reducedMotion ? 450 : 700);
    return () => window.clearTimeout(timer);
  }, [celebrationKey, reducedMotion]);

  const particles = useMemo(
    () => (celebrating && !reducedMotion ? makeParticles(celebrationKey) : []),
    [celebrating, celebrationKey, reducedMotion],
  );

  const handleAgain = () => {
    if (!armed) return;
    onAgain();
  };

  const handleGoal = () => {
    if (!armed) return;
    onChangeGoal();
  };

  const meta = `${goal} / ${goal} REPS${exercise.trim() ? ` · ${exercise.trim()}` : ''}`;
  const countClass = goal >= 1000 ? ' complete-count--4' : goal >= 100 ? ' complete-count--3' : '';

  return (
    <section className="screen complete-screen" aria-labelledby="complete-title">
      <header className="complete-top">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <ArrowUpIcon />
          </span>
          <span className="brand-name">ONE MORE</span>
        </div>
      </header>

      <div className="complete-stage">
        <div className="complete-ring-wrap">
          <div className="complete-halo" aria-hidden="true" />
          <div
            key={celebrationKey}
            className={celebrating ? 'complete-ring-pop' : 'complete-ring-static'}
            aria-hidden="true"
          >
            <svg className="complete-ring" viewBox={`0 0 ${VIEW} ${VIEW}`}>
              <defs>
                <linearGradient id="completeGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" className="ring-grad-stop ring-grad-stop--deep" />
                  <stop offset="55%" className="ring-grad-stop ring-grad-stop--accent" />
                  <stop offset="100%" className="ring-grad-stop ring-grad-stop--bright" />
                </linearGradient>
              </defs>
              <circle className="complete-ring-track" cx={CENTER} cy={CENTER} r={RING_RADIUS} />
              <circle
                className="complete-ring-value"
                cx={CENTER}
                cy={CENTER}
                r={RING_RADIUS}
                stroke="url(#completeGradient)"
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={0}
                transform={`rotate(-90 ${CENTER} ${CENTER})`}
              />
            </svg>
          </div>
          <div className="complete-center" aria-hidden="true">
            <span className={`complete-count${countClass}`}>{goal}</span>
            <span className="complete-ratio">
              {goal} / {goal}
            </span>
          </div>
        </div>

        <div className="complete-copy">
          <p className="eyebrow">TARGET HIT</p>
          <h1 id="complete-title" className="complete-title" ref={titleRef} tabIndex={-1}>
            GOAL COMPLETE
          </h1>
          <p className="complete-meta">{meta}</p>
        </div>
      </div>

      <div className={`complete-actions${armed ? ' is-armed' : ''}`}>
        <button type="button" className="primary-button" onClick={handleAgain} disabled={!armed}>
          <span>START ANOTHER SET</span>
          <span className="button-icon" aria-hidden="true">
            <ArrowRightIcon />
          </span>
        </button>
        <button type="button" className="text-button" onClick={handleGoal} disabled={!armed}>
          Change goal
        </button>
      </div>

      {particles.length > 0 &&
        createPortal(
          <div className="particle-layer" aria-hidden="true">
            {particles.map((particle) => (
              <span
                key={particle.id}
                className="particle"
                style={
                  {
                    width: particle.width,
                    height: particle.height,
                    backgroundColor: particle.color,
                    borderRadius: particle.round ? '50%' : '2px',
                    '--tx': `${particle.tx.toFixed(1)}px`,
                    '--ty': `${particle.ty.toFixed(1)}px`,
                    '--rot': `${particle.rotate.toFixed(0)}deg`,
                    '--dur': `${particle.duration.toFixed(2)}s`,
                    '--delay': `${particle.delay.toFixed(2)}s`,
                    '--p-opacity': particle.opacity.toFixed(2),
                  } as CSSProperties
                }
              />
            ))}
          </div>,
          document.body,
        )}
    </section>
  );
}
