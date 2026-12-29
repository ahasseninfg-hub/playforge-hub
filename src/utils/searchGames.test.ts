import { describe, expect, it } from 'vitest';
import type { ExternalGame } from '../types';
import { searchAllGames } from './searchGames';

const legacyActionGame: ExternalGame = {
  id: 'legacy-action', slug: 'legacy-action', title_ar: 'لعبة قديمة', title_en: 'Legacy action game',
  summary_ar: 'وصف', summary_en: 'Description', guide_ar: '', guide_en: '', tips_ar: [], tips_en: [], controls_json: [],
  external_url: 'https://games.example/action', platform: 'Web', genre: 'Action', genres: ['Action'], cover_url: '', screenshots: [],
  tags: ['multiplayer'], created_at: '2026-01-01T00:00:00Z', rating: 4,
};

describe('unified category search', () => {
  it('finds legacy genre records by the unified English or Arabic category label', () => {
    expect(searchAllGames('Action & Adventure', [legacyActionGame]).external).toEqual([legacyActionGame]);
    expect(searchAllGames('أكشن ومغامرات', [legacyActionGame]).external).toEqual([legacyActionGame]);
  });
});