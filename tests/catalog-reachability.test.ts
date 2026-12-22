import { describe, expect, it } from 'vitest';
import { shouldRetryHeadWithGet } from '../scripts/reachability.mjs';

describe('catalog reachability verification', () => {
  it('retries HEAD 404 and 405 responses with a ranged GET before classifying a URL', () => {
    expect(shouldRetryHeadWithGet(404)).toBe(true);
    expect(shouldRetryHeadWithGet(405)).toBe(true);
    expect(shouldRetryHeadWithGet(403)).toBe(false);
    expect(shouldRetryHeadWithGet(200)).toBe(false);
  });
});