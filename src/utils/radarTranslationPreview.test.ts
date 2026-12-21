import { describe, expect, it } from 'vitest';
import { getRadarPreviewDirection } from './radarTranslationPreview';

describe('Radar translation preview direction', () => {
  it('uses LTR for an English fallback sentence', () => {
    expect(getRadarPreviewDirection('The new tool helps game creators.')).toBe('ltr');
  });

  it('uses RTL for an Arabic translation containing English product names', () => {
    expect(getRadarPreviewDirection('أداة OpenAI الجديدة لبناء الألعاب.')).toBe('rtl');
  });
});