import { describe, expect, it } from 'vitest';
import { buildChallengeUrl, parseChallengeParams } from './challengeLinks';

describe('challengeLinks', () => {
  it.each(['1', '52', '1000000000'])('accepts a valid positive challenge score: %s', (beat) => {
    expect(parseChallengeParams(`?beat=${beat}`).score).toBe(Number(beat));
  });

  it.each(['', '0', '-1', '1.5', '1e3', '1000000001', '99999999999'])('rejects invalid challenge scores: %s', (beat) => {
    expect(parseChallengeParams(`?beat=${encodeURIComponent(beat)}`).score).toBeNull();
  });

  it('strips HTML brackets and control characters from challenger names', () => {
    expect(parseChallengeParams('?beat=42&from=%3Cimg%3EJo%00hn%3C/script%3E').challengerName).toBe('imgJohn/script');
  });

  it('trims and limits challenger names to 24 characters', () => {
    expect(parseChallengeParams(`?beat=8&from=${'a'.repeat(30)}`).challengerName).toBe('a'.repeat(24));
  });

  it('builds a clean URL and includes a sanitized challenger name when present', () => {
    expect(buildChallengeUrl('https://playforgehub.me', 'pixel-runner', 900, '<Ace>'))
      .toBe('https://playforgehub.me/play/pixel-runner?beat=900&from=Ace');
    expect(buildChallengeUrl('https://playforgehub.me/', 'pixel runner', 7))
      .toBe('https://playforgehub.me/play/pixel%20runner?beat=7');
  });

  it('rejects invalid scores, origins, and slugs when building a URL', () => {
    expect(() => buildChallengeUrl('https://playforgehub.me', 'game', 0)).toThrow('INVALID_CHALLENGE_SCORE');
    expect(() => buildChallengeUrl('javascript:alert(1)', 'game', 1)).toThrow('INVALID_CHALLENGE_ORIGIN');
    expect(() => buildChallengeUrl('https://playforgehub.me', ' ', 1)).toThrow('INVALID_GAME_SLUG');
  });
});