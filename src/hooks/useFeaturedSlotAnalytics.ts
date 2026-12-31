import { useCallback, useEffect, useRef } from 'react';
import type { FeaturedDeveloperGameSlot } from '../utils/featuredDeveloperGames';
import {
  buildFeaturedSlotEvent,
  isAutomatedFeaturedAnalyticsClient,
  sendFeaturedSlotEvent,
  shouldRecordFeaturedSlotEvent,
  type FeaturedSlotEventType,
  type FeaturedSlotLocale,
} from '../utils/featuredSlotAnalytics';
import { supabase, supabasePublicConfig } from '../services/supabaseClient';

export function useFeaturedSlotAnalytics(
  game: FeaturedDeveloperGameSlot,
  locale: FeaturedSlotLocale,
  enabled: boolean,
) {
  const impressionRef = useRef<HTMLAnchorElement | null>(null);

  const track = useCallback((eventType: FeaturedSlotEventType) => {
    if (!enabled || !supabase || typeof window === 'undefined' || typeof navigator === 'undefined') return;
    if (isAutomatedFeaturedAnalyticsClient({
      webdriver: (navigator as Navigator & { webdriver?: boolean }).webdriver,
      userAgent: navigator.userAgent,
    })) return;

    const isMobile = window.innerWidth < 768
      || (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);
    const event = buildFeaturedSlotEvent({ game, eventType, locale, isMobile });
    if (!event) return;

    let storage: Storage | null = null;
    try { storage = window.sessionStorage; } catch { /* use the in-memory dedupe fallback */ }
    if (!shouldRecordFeaturedSlotEvent(event, storage)) return;

    sendFeaturedSlotEvent(event, {
      endpoint: `${supabasePublicConfig?.url}/rest/v1/rpc/track_featured_slot_event`,
      anonKey: supabasePublicConfig?.anonKey ?? '',
    });
  }, [enabled, game, locale]);

  useEffect(() => {
    const element = impressionRef.current;
    if (!enabled || !element || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting && entry.intersectionRatio >= 0.5) track('impression');
      }
    }, { threshold: 0.5 });
    observer.observe(element);
    return () => observer.disconnect();
  }, [enabled, track]);

  const trackClick = useCallback(() => track('click'), [track]);
  return { impressionRef, trackClick };
}