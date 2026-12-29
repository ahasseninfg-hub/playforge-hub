import React, { useEffect, useState } from 'react';
import { getDeveloperGameLikeCounts, DEVELOPER_GAME_LIKES_UPDATED_EVENT } from '../services/developerGameEngagementService';
import { listDeveloperPublishedGames } from '../services/gameSubmissionService';
import { rankForDeveloperGame, SHOW_PUBLIC_RANK_BADGES } from '../utils/developerGameRanking';
import { getUnifiedCategoryLabel } from '../utils/unifiedCategories';
import { useLanguage } from '../contexts/LanguageContext';

export const DeveloperGameRankNotice: React.FC<{ submissionId: string }> = ({ submissionId }) => {
  const { lang } = useLanguage();
  const [games, setGames] = useState<Awaited<ReturnType<typeof listDeveloperPublishedGames>>>([]);
  const [likeCounts, setLikeCounts] = useState<Record<string, number>>({});
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!SHOW_PUBLIC_RANK_BADGES) return;
    let active = true;
    let requestId = 0;
    const refresh = async () => {
      const currentRequest = ++requestId;
      try {
        const publishedGames = await listDeveloperPublishedGames();
        const counts = await getDeveloperGameLikeCounts(publishedGames.map((game) => game.id));
        if (!active || currentRequest !== requestId) return;
        setGames(publishedGames);
        setLikeCounts(counts);
        setLoaded(true);
      } catch {
        if (active && currentRequest === requestId) setLoaded(false);
      }
    };
    const onLikesUpdated = (event: Event) => {
      const detail = (event as CustomEvent<{ submissionId?: string; likesCount?: number }>).detail;
      if (!detail || typeof detail.submissionId !== 'string' || !Number.isFinite(detail.likesCount)) return;
      setLikeCounts((current) => ({ ...current, [detail.submissionId!]: Math.max(0, Math.floor(detail.likesCount!)) }));
    };
    void refresh();
    window.addEventListener(DEVELOPER_GAME_LIKES_UPDATED_EVENT, onLikesUpdated);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      window.removeEventListener(DEVELOPER_GAME_LIKES_UPDATED_EVENT, onLikesUpdated);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [submissionId]);

  if (!SHOW_PUBLIC_RANK_BADGES) return null;

  const rankedGame = loaded ? rankForDeveloperGame(games, likeCounts, submissionId) : null;
  if (!rankedGame) return null;
  const category = getUnifiedCategoryLabel(rankedGame.category, lang);

  return <p aria-live="polite" className="mt-2 break-words text-xs leading-relaxed text-[var(--text-secondary)]">
    {lang === 'ar' ? <>الترتيب الحالي: <span dir="ltr" className="inline-block tabular-nums">#{rankedGame.rank}</span> في تصنيف {category} — كل إعجاب يرفع ترتيب لعبتك داخل قسم ألعاب المطورين</> : <>Current rank: <span dir="ltr" className="inline-block tabular-nums">#{rankedGame.rank}</span> in {category} — every like moves your game higher in Developer Games</>}
  </p>;
};