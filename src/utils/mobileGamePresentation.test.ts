import { describe, expect, it } from 'vitest';
import {
  cleanMobileGameDescription,
  formatMobileGameSize,
  getDeduplicatedMobileDeveloper,
  getLocalizedMobileOrientation,
  getMobileGameOriginLabel,
} from './mobileGamePresentation';

describe('mobile game presentation', () => {
  it.each(['', 'See official store', 'Varies with device', 'Check store', 'TBD', 'N/A'])('localizes placeholder size %s', (size) => {
    expect(formatMobileGameSize(size, 'ar')).toBe('حسب المتجر');
    expect(formatMobileGameSize(size, 'en')).toBe('Per store');
  });

  it('preserves actual sizes after trimming', () => {
    expect(formatMobileGameSize(' 145 MB ', 'ar')).toBe('145 MB');
  });

  it('removes pasted store links while preserving normal gameplay sentences', () => {
    const description = 'Defend your base and upgrade your units.\nAndroid: https://play.google.com/store/apps/details?id=example | iPhone: https://apps.apple.com/app/example';
    expect(cleanMobileGameDescription(description)).toBe('Defend your base and upgrade your units.');
    expect(cleanMobileGameDescription('Explore the world. More info: https://apps.apple.com/app/id123')).toBe('Explore the world. More info:');
  });

  it('returns one localized developer attribution and avoids duplicate handles', () => {
    expect(getDeduplicatedMobileDeveloper({
      developer: 'Jihun Jung (Alba Defense) @jihun6968',
      profile_display_name: 'Jihun Jung (Alba Defense)',
      profile_username: 'jihun6968',
    }, 'ar')).toEqual({ name: 'Jihun Jung (Alba Defense)', handle: 'jihun6968', prefix: 'بواسطة' });
    expect(getDeduplicatedMobileDeveloper({ developer: 'Studio', profile_username: 'studio' }, 'en')).toEqual({ name: 'Studio', handle: null, prefix: 'By' });
  });

  it('labels developer games separately from curated store games', () => {
    expect(getMobileGameOriginLabel({ developerSubmitted: true }, 'ar')).toBe('لعبة مطوّر');
    expect(getMobileGameOriginLabel({}, 'en')).toBe('Official Store');
  });

  it('localizes mobile orientations', () => {
    expect(getLocalizedMobileOrientation('portrait', 'ar')).toBe('عمودي');
    expect(getLocalizedMobileOrientation('landscape', 'en')).toBe('Landscape');
    expect(getLocalizedMobileOrientation('both', 'ar')).toBe('عمودي أو أفقي');
  });
});