import { describe, expect, it } from 'vitest';
import { getSubmissionReferralBreakdown, sanitizeReferralSourceOther } from './submissionReferralSource';

describe('submission referral attribution', () => {
  it('cleans custom source names to a trimmed, single-line 60-character value', () => {
    expect(sanitizeReferralSourceOther('  YouTube\r\n Gaming  ')).toBe('YouTube Gaming');
    expect(sanitizeReferralSourceOther('x'.repeat(70))).toHaveLength(60);
  });

  it('counts source selections and case-insensitively groups custom answers as plain text data', () => {
    const result = getSubmissionReferralBreakdown([
      { referral_source: 'reddit', referral_source_other: null },
      { referral_source: 'other', referral_source_other: 'YouTube' },
      { referral_source: 'other', referral_source_other: ' youtube ' },
      { referral_source: null, referral_source_other: null },
      { referral_source: 'other', referral_source_other: '<img src=x>' },
    ]);
    expect(result.totalResponses).toBe(4);
    expect(result.withoutSource).toBe(1);
    expect(result.counts).toEqual({ reddit: 1, discord: 0, itch_io: 0, other: 3 });
    expect(result.customAnswers).toEqual([
      { value: 'YouTube', count: 2 },
      { value: '<img src=x>', count: 1 },
    ]);
  });
});