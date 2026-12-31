// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FeaturedDeveloperGameSlot } from '../utils/featuredDeveloperGames';
import { useFeaturedSlotAnalytics } from './useFeaturedSlotAnalytics';

const fetchMock = vi.hoisted(() => vi.fn());
vi.mock('../services/supabaseClient', () => ({
  supabase: { supabaseUrl: 'https://project.supabase.co', supabaseKey: 'public-key' },
  supabasePublicConfig: { url: 'https://project.supabase.co', anonKey: 'public-key' },
}));

const game: FeaturedDeveloperGameSlot = {
  slot_number: 1,
  submission_id: '5e8a5112-4088-47d6-82cf-60903c149b10',
  title: 'Featured Game',
  description: 'A featured game.',
  developer_name: 'Studio',
  genre: 'Arcade',
  platform: 'web',
  cover_image_url: '',
  published_route: '/game/featured-game',
  starts_at: '2026-12-30T00:00:00.000Z',
  expires_at: null,
};

let lastObserver: TestIntersectionObserver | null = null;
class TestIntersectionObserver {
  constructor(private readonly callback: IntersectionObserverCallback) { lastObserver = this; }
  observe = vi.fn();
  disconnect = vi.fn();
  unobserve = vi.fn();
  takeRecords = vi.fn(() => []);
  root = null;
  rootMargin = '0px';
  thresholds = [0.5];
  trigger(ratio: number) {
    this.callback([{ isIntersecting: ratio > 0, intersectionRatio: ratio } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
  }
}

const AnalyticsCard = () => {
  const { impressionRef, trackClick } = useFeaturedSlotAnalytics(game, 'en', true);
  return <a ref={impressionRef} href="/game/featured-game" onClick={(event) => { event.preventDefault(); trackClick(); }}>Featured Game</a>;
};

describe('useFeaturedSlotAnalytics', () => {
  afterEach(() => {
    cleanup();
    window.sessionStorage.clear();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    lastObserver = null;
  });

  it('records a half-visible slot impression once per session and sends clicks as keepalive', async () => {
    fetchMock.mockResolvedValue(undefined);
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('IntersectionObserver', TestIntersectionObserver);
    render(<AnalyticsCard />);

    expect(lastObserver?.observe).toHaveBeenCalledWith(screen.getByRole('link', { name: 'Featured Game' }));
    lastObserver?.trigger(0.49);
    expect(fetchMock).not.toHaveBeenCalled();
    lastObserver?.trigger(0.5);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    lastObserver?.trigger(0.9);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('link', { name: 'Featured Game' }));
    fireEvent.click(screen.getByRole('link', { name: 'Featured Game' }));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][1].keepalive).toBe(true);
    expect(fetchMock.mock.calls[1][1].keepalive).toBe(true);
  });

  it('does not install observers or send events when tracking is disabled', () => {
    fetchMock.mockResolvedValue(undefined);
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('IntersectionObserver', TestIntersectionObserver);
    const DisabledCard = () => {
      const { impressionRef, trackClick } = useFeaturedSlotAnalytics(game, 'en', false);
      return <a ref={impressionRef} href="/game/featured-game" onClick={(event) => { event.preventDefault(); trackClick(); }}>Featured Game</a>;
    };
    render(<DisabledCard />);
    expect(lastObserver).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: 'Featured Game' }));
    expect(fetchMock).not.toHaveBeenCalled();
  });
});