import { describe, expect, it } from 'vitest';
import { COVER_PRESETS, generateTitleCover } from './coverPresets';

describe('Studio cover presets', () => {
  it('uses the brand-aligned Indigo Circuit preset instead of the former green theme', () => {
    const preset = COVER_PRESETS.find(({ id }) => id === 'indigo-circuit');
    expect(preset?.labelEn).toBe('Indigo Circuit');
    expect(preset?.labelAr).toBe('دائرة نيليّة');
    expect(COVER_PRESETS.some(({ id, labelEn }) => id === 'emerald-circuit' || /emerald/i.test(labelEn))).toBe(false);
    for (const dataUri of [...COVER_PRESETS.map(({ dataUri: cover }) => cover), generateTitleCover('Test', 'Arcade')]) {
      expect(decodeURIComponent(dataUri.split(',', 2)[1] ?? '')).not.toMatch(/#10B981|#34D399|#06B6D4|#22D3EE/i);
    }
  });
});