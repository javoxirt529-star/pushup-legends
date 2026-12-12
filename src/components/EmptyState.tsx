import type { ReactNode } from 'react';

interface EmptyStateProps {
  emoji: string;
  title: string;
  sub?: string;
  action?: ReactNode;
}

export function EmptyState({ emoji, title, sub, action }: EmptyStateProps) {
  return (
    <div className="empty-state">
      <div className="emoji">{emoji}</div>
      <div className="title">{title}</div>
      {sub && <div className="sub">{sub}</div>}
      {action}
    </div>
  );
}
