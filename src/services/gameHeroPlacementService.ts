import { supabase } from './supabaseClient';
import { notifyCatalogUpdated } from './catalogInvalidation';
import type { GameHeroPlacement, HeroPlacementTarget } from '../utils/gameHeroPlacements';
import type { ManagedGameCatalog } from '../types';

let placementsCache: GameHeroPlacement[] | null = null;

export async function listGameHeroPlacements(forceRefresh = false): Promise<GameHeroPlacement[]> {
  if (!forceRefresh && placementsCache) return placementsCache;
  if (!supabase) return (placementsCache = []);
  const { data, error } = await supabase
    .from('game_hero_placements')
    .select('catalog,slug,placement,display_order')
    .order('display_order', { ascending: true });
  if (error) throw error;
  placementsCache = (data ?? []) as GameHeroPlacement[];
  return placementsCache;
}

export async function setGameHeroPlacement(input: {
  catalog: ManagedGameCatalog;
  slug: string;
  placement: HeroPlacementTarget;
  enabled: boolean;
  displayOrder?: number;
}): Promise<void> {
  if (!supabase) throw new Error('Hero placement management requires Supabase.');
  const { error } = await supabase.rpc('set_game_hero_placement', {
    p_catalog: input.catalog,
    p_slug: input.slug,
    p_placement: input.placement,
    p_enabled: input.enabled,
    p_display_order: input.displayOrder ?? null,
  });
  if (error) throw error;
  placementsCache = null;
  notifyCatalogUpdated();
}

export function clearGameHeroPlacementCache(): void {
  placementsCache = null;
}