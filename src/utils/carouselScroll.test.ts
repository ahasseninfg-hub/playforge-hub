import { describe, expect, it } from 'vitest';
import { easeOutCubic, getCarouselScrollStep, getLogicalScrollOffset, getPhysicalScrollLeft } from './carouselScroll';

describe('carousel scroll helpers', () => {
  it('uses an 82-percent visible-width step and clamps easing progress', () => {
    expect(getCarouselScrollStep(500)).toBe(410);
    expect(getCarouselScrollStep(320)).toBe(262);
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeOutCubic(2)).toBe(1);
  });

  it.each([
    ['default', 500, 0],
    ['default', 250, 250],
    ['default', 0, 500],
    ['negative', 0, 0],
    ['negative', -250, 250],
    ['negative', -500, 500],
    ['reverse', 0, 0],
    ['reverse', 250, 250],
    ['reverse', 500, 500],
  ] as const)('normalizes %s RTL model at scrollLeft=%s', (model, raw, expected) => {
    expect(getLogicalScrollOffset(raw, 500, true, model)).toBe(expected);
    expect(getPhysicalScrollLeft(expected, 500, true, model)).toBe(raw);
  });

  it('clamps LTR and RTL offsets at either edge', () => {
    expect(getLogicalScrollOffset(-10, 500, false)).toBe(0);
    expect(getLogicalScrollOffset(600, 500, false)).toBe(500);
    expect(getPhysicalScrollLeft(600, 500, true, 'negative')).toBe(-500);
  });
});