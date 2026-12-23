import { describe, expect, it } from 'vitest';
import type { GameSubmission } from '../types';
import { gameFromSubmission } from './gameSubmissionPublish';

const baseSubmission: GameSubmission = {
  id: 'submission-optional-details',
  user_id: 'developer-1',
  developer_name: 'Studio One',
  contact_email: 'dev@example.com',
  platform: 'web',
  title: 'Neon Sprint',
  description: 'A quick game.',
  genre: 'Arcade',
  tags: [],
  game_url: 'https://games.example.com/neon',
  cover_image_url: 'https://images.example.com/neon.jpg',
  platform_meta: {
    controls: [{ key: 'Space', action: 'Jump', actionAr: 'قفز' }],
    difficulty: 'Hard',
    estimated_duration: '10-20 min',
  },
  status: 'pending',
  review_note: null,
  reviewed_by: null,
  reviewed_at: null,
  published_game_id: null,
  published_route: null,
  email_notification_status: 'pending',
  created_at: '2026-12-22T00:00:00.000Z',
  updated_at: '2026-12-22T00:00:00.000Z',
};

describe('game submission publishing metadata', () => {
  it('preserves optional controls, difficulty, and duration through approval for every platform', () => {
    for (const platform of ['web', 'pc', 'mobile'] as const) {
      const managed = gameFromSubmission({ ...baseSubmission, platform });
      const payload = managed.catalog === 'mobile_official'
        ? managed.payload?.mobileGame as Record<string, unknown>
        : managed.payload;

      expect(payload?.controls).toEqual([{ key: 'Space', action: 'Jump', actionAr: 'قفز' }]);
      expect(payload?.difficulty).toBe('Hard');
      expect(payload?.estimated_duration).toBe('10-20 min');
    }
  });

  it('keeps all optional details empty without blocking publication mapping', () => {
    const managed = gameFromSubmission({ ...baseSubmission, platform_meta: {} });

    expect(managed.payload?.controls).toEqual([]);
    expect(managed.payload?.difficulty).toBeNull();
    expect(managed.payload?.estimated_duration).toBeNull();
  });
});