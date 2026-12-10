import { describe, expect, it } from 'vitest';
import { getOptimizedImageUrl } from './GameCoverImage';

describe('getOptimizedImageUrl', () => {
  it('keeps Supabase public storage URLs unchanged', () => {
    const source =
      'https://project-id.supabase.co/storage/v1/object/public/game-assets/covers/game%20cover.webp';

    expect(getOptimizedImageUrl(source, 640)).toBe(source);
  });

  it('keeps other supported image optimizations', () => {
    const result = new URL(
      getOptimizedImageUrl(
        'https://imgs.crazygames.com/covers/game.png?width=1200&height=630',
        640
      )
    );

    expect(result.searchParams.get('width')).toBe('640');
    expect(result.searchParams.get('quality')).toBe('78');
  });
});
