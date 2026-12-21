import { describe, expect, it } from 'vitest';
import {
  autoFillRadarMessage,
  RADAR_POST_PRESETS,
  radarCaptionCharacterCount,
  radarTelegramLimit,
} from './radarBotFormatter';

describe('manual Radar Bot post formatting', () => {
  it('provides all bilingual post presets and fills a concise Arabic title/summary body', () => {
    expect(RADAR_POST_PRESETS.map(({ id }) => id)).toEqual(['radar', 'breaking', 'model', 'tool', 'gaming', 'update', 'custom']);
    expect(autoFillRadarMessage('عنوان الخبر', 'ملخص الخبر')).toBe('عنوان الخبر\n\nملخص الخبر');
  });

  it('counts formatted text and selects Telegram caption/text limits', () => {
    expect(radarCaptionCharacterCount('رادار', '🤖', 'عنوان', 'تفاصيل')).toBe('🤖\nرادار\nعنوان\nتفاصيل'.length);
    expect(radarTelegramLimit(true, true)).toBe(1024);
    expect(radarTelegramLimit(false, true)).toBe(4096);
    expect(radarTelegramLimit(true, false)).toBe(4096);
  });
});