import type { PcVaultCoverTheme, PcVaultGame, PcVaultSource } from '../../types';
import { generateSmartGameCover } from '../../utils/smartGameCoverGenerator';

export interface RawPcVaultEntry {
  id: string;
  slug: string;
  title_en: string;
  title_ar: string;
  summary_en: string;
  summary_ar: string;
  genre: string;
  genres?: string[];
  releaseYear: string;
  tags: string[];
  sizePreinstalled?: string;
  sizeRepack?: string;
  sizeGb?: number;
  rating?: number;
  featured?: boolean;
  steamAppId?: number;
  primarySource: PcVaultSource;
  ankerUrl: string;
  fitgirlUrl: string;
  coverTheme?: PcVaultCoverTheme;
}

const GENRE_DEFAULT_THEMES: Record<string, PcVaultCoverTheme> = {
  Action: { bg1: '#051513', bg2: '#230D14', accent1: '#10B981', accent2: '#F59E0B', motif: 'grid' },
  'Open World': { bg1: '#041712', bg2: '#0F2A2A', accent1: '#10B981', accent2: '#22D3EE', motif: 'dunes' },
  RPG: { bg1: '#06150F', bg2: '#21132E', accent1: '#10B981', accent2: '#A855F7', motif: 'rune' },
  Racing: { bg1: '#061611', bg2: '#23200B', accent1: '#10B981', accent2: '#FACC15', motif: 'grid' },
  Horror: { bg1: '#05130F', bg2: '#230A0E', accent1: '#10B981', accent2: '#EF4444', motif: 'prism' },
  Indie: { bg1: '#061318', bg2: '#102432', accent1: '#10B981', accent2: '#38BDF8', motif: 'orbit' },
  Simulation: { bg1: '#051512', bg2: '#132436', accent1: '#10B981', accent2: '#60A5FA', motif: 'circuit' },
  'Magic & Fantasy': { bg1: '#091020', bg2: '#24143D', accent1: '#10B981', accent2: '#C084FC', motif: 'rune' },
};

function parseSizeGb(sizePre?: string, sizeRep?: string): number {
  const raw = sizePre || sizeRep || '';
  const m = raw.match(/(\d+(?:\.\d+)?)/);
  return m ? parseFloat(m[1]) : 25;
}

const NO_PORTRAIT_APP_IDS = new Set<number>([267550, 212580, 3274290]);

const CUSTOM_VAULT_COVERS: Record<string, string> = {
  'god-of-war-iii-remastered':
    'https://upload.wikimedia.org/wikipedia/en/8/8b/God_of_War_III_cover_art.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail_unscaled',
  'resident-evil-requiem':
    'https://upload.wikimedia.org/wikipedia/en/1/15/Resident_Evil_Requiem_Cover_Art.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail_unscaled',
};

export function hydratePcVaultEntries(entries: RawPcVaultEntry[]): PcVaultGame[] {
  return entries.map((g, idx) => {
    const theme = g.coverTheme ?? GENRE_DEFAULT_THEMES[g.genre] ?? GENRE_DEFAULT_THEMES.Action;
    const fallbackPosterUrl = generateSmartGameCover({
      title: g.title_en,
      description: g.summary_en,
      genre: g.genre,
      tags: g.tags,
      variationSeed: idx,
    });
    const customCover = CUSTOM_VAULT_COVERS[g.slug];
    const steamHeaderUrl = g.steamAppId
      ? `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${g.steamAppId}/header.jpg`
      : undefined;
    const steamVerticalPosterUrl =
      g.steamAppId && !NO_PORTRAIT_APP_IDS.has(g.steamAppId)
        ? `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${g.steamAppId}/library_600x900_2x.jpg`
        : undefined;
    const posterUrl = customCover ?? steamVerticalPosterUrl ?? steamHeaderUrl ?? fallbackPosterUrl;
    const heroUrl = steamHeaderUrl ?? customCover ?? fallbackPosterUrl;

    const cleanSearchTerm = g.title_en.replace(/\([^)]*\)/g, '').trim();
    const ankerSearchFallback = `https://ankergames.net/search?q=${encodeURIComponent(cleanSearchTerm)}`;
    const fitgirlSearchFallback = `https://fitgirl-repacks.site/?s=${encodeURIComponent(cleanSearchTerm)}`;

    return {
      ...g,
      genres: g.genres && g.genres.length ? g.genres : [g.genre],
      sizeGb: g.sizeGb ?? parseSizeGb(g.sizePreinstalled, g.sizeRepack),
      rating: g.rating ?? 4.7,
      featured: Boolean(g.featured),
      coverTheme: theme,
      primary_url: '',
      secondary_url: '',
      minimum_requirements: {
        os: '',
        cpu: '',
        ram: '',
        gpu: '',
        storage: '',
      },
      heroUrl,
      posterUrl,
      fallbackPosterUrl: steamHeaderUrl ?? fallbackPosterUrl,
      ankerSearchFallback,
      fitgirlSearchFallback,
    };
  });
}
