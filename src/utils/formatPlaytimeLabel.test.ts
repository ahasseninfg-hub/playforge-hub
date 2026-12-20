import { describe, expect, it } from 'vitest';
import { formatPlaytimeLabel } from './formatPlaytimeLabel';

describe('formatPlaytimeLabel', () => {
  it('localizes minute ranges, open-ended times, and endless play', () => {
    expect(formatPlaytimeLabel('10-25 min', 'ar')).toBe('10-25 دقيقة');
    expect(formatPlaytimeLabel('5-15 min', 'ar')).toBe('5-15 دقيقة');
    expect(formatPlaytimeLabel('30+ min', 'ar')).toBe('+30 دقيقة');
    expect(formatPlaytimeLabel('Endless', 'ar')).toBe('لا نهائي');
  });

  it('preserves English and unknown labels', () => {
    expect(formatPlaytimeLabel('10-25 min', 'en')).toBe('10-25 min');
    expect(formatPlaytimeLabel('Varies', 'ar')).toBe('Varies');
  });
});