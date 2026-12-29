import type { GameSubmission } from '../types';

export const SUBMISSION_REFERRAL_SOURCES = ['reddit', 'discord', 'itch_io', 'other'] as const;
export type SubmissionReferralSource = typeof SUBMISSION_REFERRAL_SOURCES[number];

export function sanitizeReferralSourceOther(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
}

export interface SubmissionReferralBreakdown {
  totalResponses: number;
  withoutSource: number;
  counts: Record<SubmissionReferralSource, number>;
  customAnswers: Array<{ value: string; count: number }>;
}

export function getSubmissionReferralBreakdown(
  submissions: readonly Pick<GameSubmission, 'referral_source' | 'referral_source_other'>[],
): SubmissionReferralBreakdown {
  const counts: Record<SubmissionReferralSource, number> = { reddit: 0, discord: 0, itch_io: 0, other: 0 };
  const customAnswers = new Map<string, { value: string; count: number }>();
  let totalResponses = 0;

  for (const submission of submissions) {
    const source = submission.referral_source;
    if (!source || !SUBMISSION_REFERRAL_SOURCES.includes(source as SubmissionReferralSource)) continue;
    const typedSource = source as SubmissionReferralSource;
    counts[typedSource] += 1;
    totalResponses += 1;
    if (typedSource !== 'other') continue;
    const value = sanitizeReferralSourceOther(submission.referral_source_other ?? '');
    if (!value) continue;
    const normalized = value.normalize('NFKC').toLocaleLowerCase('en');
    const existing = customAnswers.get(normalized);
    if (existing) existing.count += 1;
    else customAnswers.set(normalized, { value, count: 1 });
  }

  return {
    totalResponses,
    withoutSource: submissions.length - totalResponses,
    counts,
    customAnswers: [...customAnswers.values()].sort((a, b) => b.count - a.count || a.value.localeCompare(b.value, 'en')),
  };
}