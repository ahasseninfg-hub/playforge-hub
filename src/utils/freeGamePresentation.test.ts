import { describe, expect, it } from 'vitest';
import { formatFreeGameCountdown, formatFreeGameDate, getFreeGameDescription } from './freeGamePresentation';

describe('free game presentation', () => {
  it.each([
    ['2026-12-31T23:59:00.000Z', '31 ديسمبر 2026'],
    ['2027-01-02T00:00:00.000Z', '2 يناير 2027'],
    ['2027-01-10T00:00:00.000Z', '10 يناير 2027'],
  ])('formats Arabic dates as day month year: %s', (value, expected) => {
    expect(formatFreeGameDate(value, 'ar')).toBe(expected);
  });

  it.each([
    [1, 'متبقي يوم'],
    [2, 'متبقي يومان'],
    [4, 'متبقي 4 أيام'],
    [12, 'متبقي 12 يوماً'],
  ])('pluralizes Arabic countdown day %i', (days, expected) => {
    const now = Date.UTC(2027, 0, 1);
    expect(formatFreeGameCountdown(new Date(now + days * 86_400_000).toISOString(), 'ar', now)).toBe(expected);
  });

  it('formats an under-24-hour Arabic countdown and missing/invalid expiry safely', () => {
    const now = Date.UTC(2027, 0, 1);
    expect(formatFreeGameCountdown(new Date(now + (18 * 60 + 11) * 60_000).toISOString(), 'ar', now)).toBe('متبقي 18 س و11 د');
    expect(formatFreeGameCountdown(null, 'ar', now)).toBe('لفترة محدودة');
    expect(formatFreeGameCountdown('not-a-date', 'ar', now)).toBe('لفترة محدودة');
  });

  it('uses a localized offer fallback for empty or title-echoing descriptions', () => {
    const offer = { title: 'The Survivalists', rawTitle: 'The Survivalists (Epic Games) Giveaway', description: 'the survivalists', store: 'Epic Games' as const };
    expect(getFreeGameDescription(offer, 'en')).toBe('Limited-time free offer on Epic Games.');
    expect(getFreeGameDescription(offer, 'ar')).toBe('عرض مجاني لفترة محدودة على Epic Games.');
    expect(getFreeGameDescription({ ...offer, store: null, description: '' }, 'en')).toBe('Limited-time free offer.');
  });
});