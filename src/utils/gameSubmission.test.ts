import { describe, expect, it } from 'vitest';
import { parseSafeSubmissionUrl, submissionPlatformFromQuery, validateGameSubmission } from './gameSubmission';

const base = {
  platform: 'web' as const,
  title: 'Neon Sprint',
  developerName: 'Studio One',
  contactEmail: 'dev@example.com',
  description: 'A quick browser game.',
  genre: 'Arcade',
  gameUrl: 'https://games.example.com/play',
  coverImageUrl: 'https://images.example.com/cover.jpg',
  platformMeta: {},
};

describe('game submission validation', () => {
  it('accepts a secure HTTPS web game and rejects unsafe protocols and portals', () => {
    expect(validateGameSubmission(base)).toBeNull();
    expect(parseSafeSubmissionUrl('http://games.example.com')).toBeNull();
    expect(parseSafeSubmissionUrl('javascript:alert(1)')).toBeNull();
    expect(validateGameSubmission({ ...base, gameUrl: 'https://poki.com/game' })).toBe('unofficial_portal');
    expect(validateGameSubmission({ ...base, gameUrl: 'https://example.com/embed/game' })).toBe('https_required');
  });

  it('requires the selected PC storefront host and a valid mobile store host', () => {
    expect(validateGameSubmission({ ...base, platform: 'pc', gameUrl: 'https://store.steampowered.com/app/1', platformMeta: { store: 'Steam' } })).toBeNull();
    expect(validateGameSubmission({ ...base, platform: 'pc', platformMeta: { store: 'Steam' } })).toBe('pc_store_mismatch');
    expect(validateGameSubmission({ ...base, platform: 'mobile', gameUrl: 'https://apps.apple.com/us/app/game/id123', platformMeta: { mobileOs: 'iOS' } })).toBeNull();
    expect(validateGameSubmission({ ...base, platform: 'mobile', platformMeta: { mobileOs: 'Android' } })).toBe('mobile_store_mismatch');
  });

  it('maps supported query values without accepting arbitrary platform input', () => {
    expect(submissionPlatformFromQuery('pc')).toBe('pc');
    expect(submissionPlatformFromQuery('mobile')).toBe('mobile');
    expect(submissionPlatformFromQuery('bad')).toBe('web');
  });
});