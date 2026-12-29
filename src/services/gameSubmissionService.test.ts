import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { GameSubmission } from '../types';
import { submitGameSubmissionWithClient, type NewGameSubmission } from './gameSubmissionService';

const input: NewGameSubmission = {
  user_id: 'user-123',
  developer_name: 'Studio One',
  contact_email: 'dev@example.com',
  platform: 'web',
  title: 'Neon Sprint',
  description: 'A quick browser game.',
  genre: 'Arcade',
  tags: ['arcade'],
  game_url: 'https://games.example.com/play',
  cover_image_url: 'https://images.example.com/cover.jpg',
  platform_meta: {
    controls: [{ key: 'Touch', action: 'Select', actionAr: 'اختيار' }],
    difficulty: 'Medium',
    estimated_duration: '5-10 min',
  },
};

function makeClient(options: {
  session?: { access_token: string; user: { id: string }; expires_at: number } | null;
  insertError?: { code: string; message: string };
  insertErrors?: Array<{ code: string; message: string } | null>;
} = {}) {
  const row: GameSubmission = {
    ...input,
    id: 'submission-1',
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
  const single = vi.fn(async () => {
    const error = options.insertErrors ? options.insertErrors.shift() ?? null : options.insertError ?? null;
    return error ? { data: null, error } : { data: row, error: null };
  });
  const select = vi.fn(() => ({ single }));
  const insert = vi.fn((payload: unknown) => ({ select, payload }));
  const from = vi.fn(() => ({ insert }));
  const auth = {
    getSession: vi.fn(async () => ({
      data: { session: options.session === undefined ? {
        access_token: 'fresh-access-token',
        user: { id: 'user-123' },
        expires_at: Math.floor(Date.now() / 1000) + 3600,
      } : options.session },
      error: null,
    })),
    refreshSession: vi.fn(),
  };
  return {
    client: { auth, from } as unknown as SupabaseClient,
    from,
    insert,
    select,
    single,
  };
}

describe('game submission persistence', () => {
  it('inserts the schema fields for the authenticated user and requires a returned pending row', async () => {
    const mock = makeClient();
    const result = await submitGameSubmissionWithClient(mock.client, input);
    expect(result.submission.id).toBe('submission-1');
    expect(result.referralSourceSaved).toBe(true);
    expect(mock.from).toHaveBeenCalledWith('game_submissions');
    expect(mock.insert).toHaveBeenCalledWith({ ...input, status: 'pending' });
    expect(mock.select).toHaveBeenCalledWith(expect.stringContaining('created_at,updated_at'));
    expect(mock.single).toHaveBeenCalledOnce();
  });

  it('surfaces a Supabase insert error with its exact code instead of returning success', async () => {
    const mock = makeClient({ insertError: { code: '42501', message: 'new row violates row-level security policy' } });
    await expect(submitGameSubmissionWithClient(mock.client, input))
      .rejects.toThrow('42501: new row violates row-level security policy');
  });

  it('refuses missing or mismatched auth sessions before attempting the insert', async () => {
    const missing = makeClient({ session: null });
    await expect(submitGameSubmissionWithClient(missing.client, input)).rejects.toThrow('auth_session_missing');
    expect(missing.insert).not.toHaveBeenCalled();

    const mismatched = makeClient({ session: {
      access_token: 'token', user: { id: 'other-user' }, expires_at: Math.floor(Date.now() / 1000) + 3600,
    } });
    await expect(submitGameSubmissionWithClient(mismatched.client, input)).rejects.toThrow('auth_user_mismatch');
    expect(mismatched.insert).not.toHaveBeenCalled();
  });

  it('retries without optional referral fields if the additive migration is not applied', async () => {
    const mock = makeClient({ insertErrors: [
      { code: 'PGRST204', message: "Could not find the 'referral_source' column in the schema cache" },
      null,
    ] });
    const result = await submitGameSubmissionWithClient(mock.client, {
      ...input,
      referral_source: 'other',
      referral_source_other: 'YouTube',
    });
    expect(mock.insert).toHaveBeenCalledTimes(2);
    expect(mock.insert.mock.calls[0][0]).toMatchObject({ referral_source: 'other', referral_source_other: 'YouTube' });
    expect(mock.insert.mock.calls[1][0]).not.toHaveProperty('referral_source');
    expect(result.submission.id).toBe('submission-1');
    expect(result.referralSourceSaved).toBe(false);
  });
});