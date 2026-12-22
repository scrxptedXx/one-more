import { useMemo, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { CheckIcon, ResetIcon } from '../components/Icons';
import { TopBar } from '../components/TopBar';
import type { Session } from '../lib/session';

interface CompleteScreenProps {
  session: Session;
  celebrationKey: number;
  onAgain: () => void;
  onChangeGoal: () => void;
}

interface ConfettiPiece {
  id: number;
  left: number;
  drift: number;
  delay: number;
  duration: number;
  rotate: number;
  width: number;
  height: number;
  color: string;
  round: boolean;
}

const CONFETTI_COLORS = ['#C8FF3D', '#F4F7F1', '#6FE9FF', '#FFE36A', '#8CFF9B'];

function makeConfetti(seed: number): ConfettiPiece[] {
  let state = (seed * 1664525 + 1013904223) >>> 0;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };

  return Array.from({ length: 86 }, (_, index) => {
    const round = random() > 0.78;
    const width = 6 + random() * 6;

    return {
      id: index,
      left: random() * 100,
      drift: (random() - 0.5) * 220,
      delay: random() * 0.55,
      duration: 2.5 + random() * 1.7,
      rotate: (random() > 0.5 ? 1 : -1) * (420 + random() * 540),
      width,
      height: round ? width : 11 + random() * 9,
      color: CONFETTI_COLORS[index % CONFETTI_COLORS.length],
      round,
    };
  });
}

export function CompleteScreen({ session, celebrationKey, onAgain, onChangeGoal }: CompleteScreenProps) {
  const { goal, exercise } = session;
  const pieces = useMemo(
    () => (celebrationKey > 0 ? makeConfetti(celebrationKey) : []),
    [celebrationKey],
  );

  return (
    <section className="screen complete-screen" aria-labelledby="complete-title">
      <TopBar phase="complete" />

      {pieces.length > 0 &&
        createPortal(
          <div className="confetti-layer" aria-hidden="true">
            {pieces.map((piece) => (
              <span
                key={piece.id}
                className="confetti-piece"
                style={
                  {
                    left: `${piece.left}%`,
                    width: `${piece.width}px`,
                    height: `${piece.height}px`,
                    backgroundColor: piece.color,
                    borderRadius: piece.round ? '50%' : '2px',
                    animationDelay: `${piece.delay}s`,
                    animationDuration: `${piece.duration}s`,
                    '--drift': `${piece.drift}px`,
                    '--rotate': `${piece.rotate}deg`,
                  } as CSSProperties
                }
              />
            ))}
          </div>,
          document.body,
        )}

      <div className="complete-content">
        <div className="complete-badge-wrap" aria-hidden="true">
          <span className="pulse-ring" />
          <span className="pulse-ring pulse-ring--two" />
          <div className="complete-badge">
            <CheckIcon className="complete-check" />
          </div>
        </div>

        <div className="complete-copy">
          <p className="eyebrow">
            <span className="eyebrow-rule" aria-hidden="true" />
            TARGET HIT
          </p>
          <h1 id="complete-title" className="complete-title">
            GOAL <br />
            <span className="accent">COMPLETE!</span>
          </h1>
          <p className="complete-ratio">
            {goal} / {goal} REPS COMPLETED
          </p>
          {exercise && <p className="complete-exercise">{exercise}</p>}
        </div>
      </div>

      <div className="complete-actions">
        <button type="button" className="primary-button" onClick={onAgain}>
          <span>START ANOTHER SET</span>
          <span className="button-icon" aria-hidden="true">
            <ResetIcon />
          </span>
        </button>
        <button type="button" data-haptic="light" className="text-button" onClick={onChangeGoal}>
          Change goal
        </button>
      </div>
    </section>
  );
}
