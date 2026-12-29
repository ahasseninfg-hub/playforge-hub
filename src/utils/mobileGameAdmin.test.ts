import { describe, expect, it } from 'vitest';
import type { MobileGame } from '../types/mobileGame';
import { mobileGameToManagedGame } from './mobileGameAdmin';

const mobileGame: MobileGame = {
  id: 'mobile-action',
  slug: 'mobile-action',
  title: 'Mobile Action',
  developer: 'Studio',
  mode: 'mobile_web',
  platforms: ['mobile_web'],
  genre: 'action',
  orientation: 'both',
  pricing: 'free',
  offlinePlayable: false,
  multiplayer: false,
  sizeLabel: 'Instant Web',
  summary_ar: 'لعبة',
  summary_en: 'A game',
  coverUrl: 'https://cdn.example.com/cover.jpg',
  officialLinks: { webPlay: 'https://studio.example.com/play' },
};

describe('mobile category persistence', () => {
  it('stores the unified key while retaining the legacy mobile genre as a secondary tag and payload alias', () => {
    const managed = mobileGameToManagedGame(mobileGame);
    const payloadGame = managed.payload?.mobileGame as MobileGame;
    expect(managed.genre).toBe('action_adventure');
    expect(managed.tags).toEqual(['mobile_web', 'action']);
    expect(payloadGame.genre).toBe('action');
    expect(payloadGame.genreAliases).toEqual(['action']);
  });

  it('does not duplicate a legacy subgenre already preserved in tags', () => {
    const managed = mobileGameToManagedGame({ ...mobileGame, genreAliases: ['Action'] });
    expect(managed.tags.filter((tag) => tag.toLowerCase() === 'action')).toHaveLength(1);
    expect((managed.payload?.mobileGame as MobileGame).genreAliases).toEqual(['Action']);
  });
});