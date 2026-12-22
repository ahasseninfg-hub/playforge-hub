import { describe, expect, it } from 'vitest';
import type { GameSubmission } from '../types';
import { countPendingSubmissions, formatGameSubmissionError, getPendingCountAfterReview } from './gameSubmissionErrors';

const rows: GameSubmission[] = [
  { id: 'one', status: 'pending' } as GameSubmission,
  { id: 'two', status: 'pending' } as GameSubmission,
  { id: 'three', status: 'approved' } as GameSubmission,
];

describe('submission errors and pending counters', () => {
  it('preserves useful Supabase codes/messages while redacting bearer tokens', () => {
    expect(formatGameSubmissionError({ code: '42501', message: 'Bearer secret-token denied' }))
      .toBe('42501: Bearer [redacted] denied');
    expect(formatGameSubmissionError({ error: 'Request failed?access_token=secret' }))
      .toBe('Request failed?access_token=[redacted]');
  });

  it('counts pending rows and decrements after approval or rejection', () => {
    expect(countPendingSubmissions(rows)).toBe(2);
    expect(getPendingCountAfterReview(rows, 'one', 'approved')).toBe(1);
    expect(getPendingCountAfterReview(rows, 'two', 'rejected')).toBe(1);
    expect(getPendingCountAfterReview(rows, 'three', 'approved')).toBe(2);
  });
});