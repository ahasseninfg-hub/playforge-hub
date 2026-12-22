import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { PendingSubmissionsBadge, SubmissionLoadErrorBanner } from './GameSubmissionStatus';

describe('game submission admin status UI', () => {
  it('renders counts of 1, 3 and 99+ regardless of which tab is active', () => {
    for (const [count, label] of [[1, '1'], [3, '3'], [125, '99+']] as const) {
      const markup = renderToStaticMarkup(<PendingSubmissionsBadge count={count} countError={false} isArabic={false} />);
      expect(markup).toContain(label);
      expect(markup).toContain('pending');
    }
    expect(renderToStaticMarkup(<PendingSubmissionsBadge count={0} countError={false} isArabic={false} />)).toBe('');
    expect(renderToStaticMarkup(<PendingSubmissionsBadge count={null} countError isArabic={false} />)).toContain('>!</span>');
  });

  it('shows a visible read error, exact diagnostic, and retry action', () => {
    const markup = renderToStaticMarkup(
      <SubmissionLoadErrorBanner error="42501: permission denied" isArabic={false} onRetry={vi.fn()} />,
    );
    expect(markup).toContain('role="alert"');
    expect(markup).toContain('42501: permission denied');
    expect(markup).toContain('Refresh / Retry');
  });
});