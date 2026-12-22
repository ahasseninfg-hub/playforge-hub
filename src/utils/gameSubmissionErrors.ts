import type { GameSubmission } from '../types';

type SubmissionErrorLike = {
  code?: unknown;
  message?: unknown;
  error?: unknown;
};

export function formatGameSubmissionError(error: unknown): string {
  const value = typeof error === 'object' && error !== null ? error as SubmissionErrorLike : {};
  const code = typeof value.code === 'string' ? value.code.trim() : '';
  const rawMessage = typeof value.message === 'string'
    ? value.message
    : typeof error === 'string' ? error : '';
  const message = rawMessage
    .replace(/Bearer\s+\S+/gi, 'Bearer [redacted]')
    .replace(/(api[_-]?key|access[_-]?token|password)\s*[:=]\s*\S+/gi, '$1=[redacted]')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, 500);
  const nested = typeof value.error === 'string' ? value.error.trim().slice(0, 120) : '';
  return [code, message || nested || 'No additional error detail was returned.'].filter(Boolean).join(': ');
}

export function countPendingSubmissions(rows: Pick<GameSubmission, 'status'>[]): number {
  return rows.reduce((count, row) => count + (row.status === 'pending' ? 1 : 0), 0);
}

export function getPendingCountAfterReview(
  rows: GameSubmission[],
  submissionId: string,
  decision: Exclude<GameSubmission['status'], 'pending'>,
): number {
  return countPendingSubmissions(rows.map((row) => row.id === submissionId ? { ...row, status: decision } : row));
}