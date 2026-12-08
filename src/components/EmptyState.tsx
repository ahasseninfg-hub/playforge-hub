import React from 'react';
import { Ghost } from 'lucide-react';

interface EmptyStateProps {
  title: string;
  subtitle: string;
  action?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({ title, subtitle, action }) => (
  <div className="flex flex-col items-center justify-center rounded-[var(--radius-lg)] border border-dashed border-[var(--border-strong)] bg-[var(--surface-container)] px-6 py-14 text-center">
    <div className="mb-3 rounded-xl bg-[var(--accent-soft)] p-3 text-[var(--accent)]">
      <Ghost className="h-7 w-7" />
    </div>
    <h3 className="font-display text-lg font-semibold text-[var(--text-primary)]">{title}</h3>
    <p className="mt-1 max-w-md text-sm text-[var(--text-secondary)]">{subtitle}</p>
    {action && <div className="mt-5">{action}</div>}
  </div>
);
