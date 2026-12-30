import { describe, expect, it } from 'vitest';
import type { ManagedGame } from '../types';
import { prepareManagedGameSave } from './managedGameSave';

const webGame = (slug: string, payload: Record<string, unknown> = {}): ManagedGame => ({
  id: 'managed-developer-1',
  catalog: 'web_arcade',
  slug,
  title_en: 'Narrow One',
  title_ar: 'Narrow One',
  summary_en: 'A web game.',
  summary_ar: 'لعبة ويب.',
  genre: 'action_adventure',
  tags: ['archery'],
  screenshots: [],
  rating: 4.5,
  play_url: 'https://narrow.one/',
  cover_url: 'https://cdn.example/narrow.webp',
  featured_hero: false,
  hidden: false,
  allow_iframe: false,
  payload,
});

describe('prepareManagedGameSave developer slug preservation', () => {
  it('preserves valid developer-origin slugs and non-form metadata', () => {
    const game = webGame('narrow.one', {
      developerSubmissionId: 'submission-123',
      privateLinkage: { keep: true },
      controls: [{ key: 'Mouse', action: 'Aim' }],
    });

    const prepared = prepareManagedGameSave(game);

    expect(prepared.slug).toBe('narrow.one');
    expect(prepared.payload).toMatchObject({
      developerSubmissionId: 'submission-123',
      privateLinkage: { keep: true },
      controls: [{ key: 'Mouse', action: 'Aim' }],
    });
  });

  it('keeps existing slug normalization for curated catalog records', () => {
    expect(prepareManagedGameSave(webGame('narrow.one')).slug).toBe('narrow-one');
  });

  it('rejects invalid developer route identifiers rather than silently changing them', () => {
    expect(() => prepareManagedGameSave(webGame('unsafe/slug', { developerSubmissionId: 'submission-123' })))
      .toThrow(/valid published route identifier/i);
  });
});