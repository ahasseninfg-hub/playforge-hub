import type { DifficultyLevel, GameControl, PcSystemRequirements } from './index';
import type { ResolvedStorefrontLink } from '../utils/pcStorefronts';

export interface FreeToGamePcDetails {
  id: string;
  title: string;
  description: string;
  genre: string;
  publisher: string;
  developer: string;
  releaseDate: string;
  image: string;
  gameUrl: string;
  storeLinks: ResolvedStorefrontLink[];
  minimumRequirements: PcSystemRequirements;
  screenshots: string[];
}

export interface PcGameDetail {
  id: string;
  slug: string;
  source: 'managed' | 'freetogame' | 'catalog';
  titleEn: string;
  titleAr: string;
  summaryEn: string;
  summaryAr: string;
  genre: string;
  tags: string[];
  pricing: 'free' | 'paid' | 'freemium';
  rating?: number;
  coverUrl: string;
  screenshots: string[];
  publisher: string;
  developer: string;
  releaseDate: string;
  storeLinks: ResolvedStorefrontLink[];
  minimumRequirements: PcSystemRequirements;
  recommendedRequirements: PcSystemRequirements;
  controls?: GameControl[];
  difficulty?: DifficultyLevel;
  estimated_duration?: string;
  performanceWeight?: 'light' | 'medium' | 'heavy' | 'ultra';
}