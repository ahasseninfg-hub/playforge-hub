import React from 'react';
import { Gamepad2 } from 'lucide-react';
import type { ManagedGame } from '../../types';
import { GameCoverImage } from '../GameCoverImage';
import { isSafeAdminCoverUrl } from '../../utils/adminCoverUpload';
import { getAdminCatalogCardDetails } from '../../utils/adminCatalogDisplay';
import { getUnifiedCategoryLabel, type UnifiedCategoryLanguage } from '../../utils/unifiedCategories';

export const AdminCatalogIdentity: React.FC<{ game: ManagedGame; language?: UnifiedCategoryLanguage }> = ({ game, language = 'en' }) => {
  const details = getAdminCatalogCardDetails(game);
  const categoryLabel = getUnifiedCategoryLabel(game.genre, language);
  const safeCover = game.cover_url && isSafeAdminCoverUrl(game.cover_url) ? game.cover_url : '';

  return (
    <div className="flex min-w-0 items-center gap-3">
      <div className="relative h-14 w-24 shrink-0 overflow-hidden rounded-lg bg-[var(--surface-container-high)] sm:h-16 sm:w-28">
        {safeCover ? (
          <GameCoverImage
            src={safeCover}
            alt={details.title}
            title={details.title}
            loading="lazy"
            imageWidth={160}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-[var(--text-secondary)]">
            <Gamepad2 aria-hidden="true" className="h-5 w-5" />
          </div>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-0.5 text-right text-[var(--text-primary)] rtl:text-right ltr:text-left">
        <p dir={details.titleDirection} className="min-w-0 truncate font-bold text-sm text-[var(--text-primary)] sm:text-base">
          {details.title}
        </p>
        <p className="flex min-w-0 flex-wrap gap-x-1 text-xs text-[var(--text-secondary)]">
          {details.secondaryTitle && <bdi className="truncate" dir="rtl">{details.secondaryTitle}</bdi>}
          {details.slug && <bdi className="truncate" dir="ltr">{details.slug}</bdi>}
          {details.genre && <span className="truncate">· {categoryLabel}</span>}
          {details.domain && <bdi className="truncate" dir="ltr">· {details.domain}</bdi>}
        </p>
      </div>
    </div>
  );
};