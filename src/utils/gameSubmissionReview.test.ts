import { describe, expect, it } from 'vitest';
import type { GameSubmission } from '../types';
import { createSubmissionDraftUpdates, filterGameSubmissions, getSubmissionEmailErrorCode, getSubmissionEmailErrorMessage, getSubmissionEmailStatus, getSubmissionFilterCounts } from './gameSubmissionReview';

const submissions: GameSubmission[] = [
  { id: 'one', user_id: 'u1', developer_name: 'Studio One', contact_email: 'one@example.com', platform: 'pc', title: 'Star Quest', description: 'Space adventure', genre: 'RPG', tags: ['space'], game_url: 'https://store.example.com/game', cover_image_url: 'https://cdn.example.com/cover.jpg', platform_meta: { store: 'Steam' }, status: 'pending', review_note: null, reviewed_by: null, reviewed_at: null, published_game_id: null, published_route: null, email_notification_status: 'pending', created_at: '2026-12-20T12:00:00Z', updated_at: '2026-12-20T12:00:00Z' },
  { id: 'two', user_id: 'u2', developer_name: 'Mobile Lab', contact_email: 'two@example.com', platform: 'mobile', title: 'Puzzle Orbit', description: 'A relaxing puzzle', genre: 'Puzzle', tags: ['casual'], game_url: 'https://play.google.com/store/apps/details?id=example', cover_image_url: '', platform_meta: { mobileOs: 'Android' }, status: 'approved', review_note: null, reviewed_by: 'admin', reviewed_at: '2026-12-21T12:00:00Z', published_game_id: 'db1', published_route: '/mobile-games/puzzle-orbit', email_notification_status: 'failed', created_at: '2026-12-19T12:00:00Z', updated_at: '2026-12-21T12:00:00Z' },
  { id: 'three', user_id: 'u3', developer_name: 'Web Works', contact_email: 'three@example.com', platform: 'web', title: 'Neon Arena', description: 'A fast arcade duel', genre: 'Arcade', tags: ['arena'], game_url: 'https://neon.example.com/play', cover_image_url: '', platform_meta: {}, status: 'rejected', review_note: 'Use a direct official link', reviewed_by: 'admin', reviewed_at: '2026-12-21T13:00:00Z', published_game_id: null, published_route: null, email_notification_status: 'skipped_not_configured', created_at: '2026-12-18T12:00:00Z', updated_at: '2026-12-21T13:00:00Z' },
];

describe('developer game submission review helpers', () => {
  it('combines platform, status, and broad search filters across description, metadata, and URL', () => {
    expect(filterGameSubmissions(submissions, 'pc', 'pending', 'steam')).toHaveLength(1);
    expect(filterGameSubmissions(submissions, 'mobile', 'approved', 'google.com')).toHaveLength(1);
    expect(filterGameSubmissions(submissions, 'web', 'rejected', 'neon.example.com')).toHaveLength(1);
    expect(filterGameSubmissions(submissions, 'pc', 'approved', 'star')).toHaveLength(0);
  });

  it('shows independent platform and status counters while applying search to both groups', () => {
    expect(getSubmissionFilterCounts(submissions, '').platforms).toEqual({ all: 3, pc: 1, mobile: 1, web: 1 });
    expect(getSubmissionFilterCounts(submissions, '').statuses).toEqual({ all: 3, pending: 1, approved: 1, rejected: 1 });
    expect(getSubmissionFilterCounts(submissions, 'example.com').platforms.all).toBe(3);
  });

  it('creates a mutable-only draft payload, excluding status, owner, and review fields', () => {
    const updates = createSubmissionDraftUpdates({ ...submissions[0], title: '  Star Quest  ', tags: [' space ', '', 'co-op'] });
    expect(updates).toEqual({
      developer_name: 'Studio One', platform: 'pc', title: 'Star Quest', description: 'Space adventure', genre: 'RPG',
      tags: ['space', 'co-op'], game_url: 'https://store.example.com/game', cover_image_url: 'https://cdn.example.com/cover.jpg', platform_meta: { store: 'Steam' },
    });
    expect(updates).not.toHaveProperty('status');
    expect(updates).not.toHaveProperty('reviewed_by');
    expect(updates).not.toHaveProperty('contact_email');
  });

  it('maps retry statuses and safe Resend error diagnostics', () => {
    expect(getSubmissionEmailStatus('failed')).toBe('failed');
    expect(getSubmissionEmailStatus('skipped_not_configured')).toBe('skipped');
    expect(getSubmissionEmailErrorCode(403)).toBe('sender_domain_or_address_not_verified');
    expect(getSubmissionEmailErrorCode(429)).toBe('provider_rate_limited');
    expect(getSubmissionEmailErrorMessage('sender_domain_or_address_not_verified', true)).toContain('Resend');
    expect(getSubmissionEmailErrorMessage('provider_http_403', false)).toContain('403');
  });
});