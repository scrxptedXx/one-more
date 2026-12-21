import type { Phase } from '../lib/session';
import { ArrowUpIcon } from './Icons';

const STATUS_LABEL: Record<Phase, string> = {
  setup: 'NEW SET',
  active: 'IN PROGRESS',
  complete: 'COMPLETE',
};

export function TopBar({ phase }: { phase: Phase }) {
  return (
    <header className="topbar">
      <div className="brand">
        <span className="brand-mark" aria-hidden="true">
          <ArrowUpIcon />
        </span>
        <span className="brand-name">ONE MORE</span>
      </div>
      <span className={`status-pill status-pill--${phase}`}>
        <span className="status-dot" aria-hidden="true" />
        {STATUS_LABEL[phase]}
      </span>
    </header>
  );
}
