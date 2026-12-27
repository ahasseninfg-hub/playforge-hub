import { useCallback, useEffect, useState } from 'react';
import { CATALOG_UPDATED_EVENT } from '../services/catalogInvalidation';
import { listGameHeroPlacements } from '../services/gameHeroPlacementService';
import type { GameHeroPlacement } from '../utils/gameHeroPlacements';

export function useGameHeroPlacements() {
  const [placements, setPlacements] = useState<GameHeroPlacement[]>([]);
  const [error, setError] = useState(false);

  const refresh = useCallback(async (forceRefresh = false) => {
    try {
      setPlacements(await listGameHeroPlacements(forceRefresh));
      setError(false);
    } catch {
      setPlacements([]);
      setError(true);
    }
  }, []);

  useEffect(() => {
    void refresh(true);
    const handleRefresh = () => { void refresh(true); };
    window.addEventListener(CATALOG_UPDATED_EVENT, handleRefresh);
    window.addEventListener('focus', handleRefresh);
    return () => {
      window.removeEventListener(CATALOG_UPDATED_EVENT, handleRefresh);
      window.removeEventListener('focus', handleRefresh);
    };
  }, [refresh]);

  return { placements, error, refresh };
}