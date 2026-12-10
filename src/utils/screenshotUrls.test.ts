import { describe, expect, it } from 'vitest';
import { normalizeScreenshotUrls } from './screenshotUrls';

describe('normalizeScreenshotUrls', () => {
  it('removes temporary previews and empty values before persistence', () => {
    expect(
      normalizeScreenshotUrls([
        ' blob:https://playforgehub.me/temporary-id ',
        'data:image/png;base64,abc',
        '   ',
        'https://storage.example.com/game/screenshot.webp',
      ])
    ).toEqual(['https://storage.example.com/game/screenshot.webp']);
  });

  it('preserves valid HTTP URLs', () => {
    expect(normalizeScreenshotUrls(['http://localhost:54321/storage/screenshot.jpg'])).toEqual([
      'http://localhost:54321/storage/screenshot.jpg',
    ]);
  });
});
