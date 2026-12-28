import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useToast } from '../contexts/ToastContext';
import { listSavedGames, setSavedGame } from '../services/savedGamesService';
import {
  normalizeSavedGameSlug,
  savedGameKey,
  type SavedGameCatalog,
  type SavedGameInput,
  type SavedGameRecord,
} from '../utils/savedGames';

function safeErrorCode(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string' && /^[A-Z0-9_]{2,24}$/.test(code)) return code;
  }
  return 'UNKNOWN';
}

export function useSavedGames({ enabled = true }: { enabled?: boolean } = {}) {
  const { user, openAuthModal } = useAuth();
  const { t } = useLanguage();
  const { showToast } = useToast();
  const [savedGames, setSavedGames] = useState<SavedGameRecord[]>([]);
  const [savedOwnerId, setSavedOwnerId] = useState<string | null>(null);
  const [pendingKeys, setPendingKeys] = useState<Set<string>>(() => new Set());
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const pendingRef = useRef(new Set<string>());
  const currentUserIdRef = useRef<string | null>(null);
  currentUserIdRef.current = enabled ? user?.id ?? null : null;
  const visibleSavedGames = user?.id && savedOwnerId === user.id ? savedGames : [];

  const refresh = useCallback(async () => {
    if (!enabled || !user?.id) {
      setSavedGames([]);
      setSavedOwnerId(null);
      setLoadError(false);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const ownerId = user.id;
      const rows = await listSavedGames(ownerId);
      if (currentUserIdRef.current === ownerId) {
        setSavedGames(rows);
        setSavedOwnerId(ownerId);
      }
      setLoadError(false);
    } catch (error) {
      setLoadError(true);
      console.warn('[saved-games] load failed', { code: safeErrorCode(error) });
      throw error;
    } finally {
      setLoading(false);
    }
  }, [enabled, user?.id]);

  useEffect(() => {
    let active = true;
    if (!enabled || !user?.id) {
      setSavedGames([]);
      setSavedOwnerId(null);
      setLoadError(false);
      setLoading(false);
      return () => { active = false; };
    }
    setSavedGames([]);
    setSavedOwnerId(null);
    setLoading(true);
    const ownerId = user.id;
    listSavedGames(ownerId)
      .then((rows) => {
        if (active && currentUserIdRef.current === ownerId) {
          setSavedGames(rows);
          setSavedOwnerId(ownerId);
          setLoadError(false);
        }
      })
      .catch((error) => {
        if (active) {
          setLoadError(true);
          console.warn('[saved-games] load failed', { code: safeErrorCode(error) });
        }
      })
      .finally(() => { if (active) setLoading(false); });
    const onFocus = () => {
      if (!pendingRef.current.size) void refresh().catch(() => undefined);
    };
    window.addEventListener('focus', onFocus);
    return () => {
      active = false;
      window.removeEventListener('focus', onFocus);
    };
  }, [enabled, refresh, user?.id]);

  const isSaved = useCallback((catalog: SavedGameCatalog, slug: string) => {
    try {
      const key = savedGameKey(catalog, slug);
      return visibleSavedGames.some((item) => savedGameKey(item.catalog, item.game_slug) === key);
    } catch {
      return false;
    }
  }, [visibleSavedGames]);

  const isPending = useCallback((catalog: SavedGameCatalog, slug: string) => {
    try {
      return pendingKeys.has(`${user?.id}:${savedGameKey(catalog, slug)}`);
    } catch {
      return false;
    }
  }, [pendingKeys, user?.id]);

  const toggleSavedGame = useCallback(async (input: SavedGameInput) => {
    if (!user?.id) {
      openAuthModal('bookmark');
      showToast(t.profile.signInToSave, 'info');
      return;
    }

    let slug: string;
    try {
      slug = normalizeSavedGameSlug(input.slug);
    } catch {
      showToast(t.profile.saveFailed, 'error');
      return;
    }
    const key = savedGameKey(input.catalog, slug);
    const pendingKey = `${user.id}:${key}`;
    if (pendingRef.current.has(pendingKey)) return;
    pendingRef.current.add(pendingKey);
    setPendingKeys((current) => new Set(current).add(pendingKey));

    const previous = visibleSavedGames.find((item) => savedGameKey(item.catalog, item.game_slug) === key);
    const shouldSave = !previous;
    const optimistic: SavedGameRecord = {
      id: `optimistic:${key}`,
      user_id: user.id,
      catalog: input.catalog,
      game_slug: slug,
      game_title: input.title.trim().slice(0, 200) || slug,
      game_cover_url: input.coverUrl?.trim().slice(0, 2048) || null,
      game_route: null,
      created_at: new Date().toISOString(),
    };
    setSavedOwnerId(user.id);
    setSavedGames((current) => {
      const currentOwnerRows = savedOwnerId === user.id ? current : [];
      return shouldSave
        ? [...currentOwnerRows.filter((item) => savedGameKey(item.catalog, item.game_slug) !== key), optimistic]
        : currentOwnerRows.filter((item) => savedGameKey(item.catalog, item.game_slug) !== key);
    });

    try {
      await setSavedGame(user.id, { ...input, slug }, shouldSave);
      if (currentUserIdRef.current === user.id) {
        showToast(shouldSave ? t.profile.savedToast : t.profile.removedToast, 'success');
      }
    } catch (error) {
      if (currentUserIdRef.current === user.id) {
        setSavedOwnerId(user.id);
        setSavedGames((current) => {
          const currentOwnerRows = savedOwnerId === user.id ? current : [];
          const withoutKey = currentOwnerRows.filter((item) => savedGameKey(item.catalog, item.game_slug) !== key);
          return previous ? [...withoutKey, previous] : withoutKey;
        });
      }
      console.warn('[saved-games] toggle failed', { code: safeErrorCode(error) });
      if (currentUserIdRef.current === user.id) showToast(t.profile.saveFailed, 'error');
    } finally {
      pendingRef.current.delete(pendingKey);
      setPendingKeys((current) => {
        const next = new Set(current);
        next.delete(pendingKey);
        return next;
      });
    }
  }, [openAuthModal, savedGames, savedOwnerId, showToast, t.profile, user?.id, visibleSavedGames]);

  return { savedGames: visibleSavedGames, loading, loadError, refresh, isSaved, isPending, toggleSavedGame };
}