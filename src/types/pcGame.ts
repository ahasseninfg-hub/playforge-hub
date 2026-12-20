import type { OfficialStoreLink, PcSystemRequirements } from './index';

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
  minimumRequirements: PcSystemRequirements;
  screenshots: string[];
}

export interface PcGameDetail {
  id: string;
  slug: string;
  source: 'managed' | 'freetogame';
  titleEn: string;
  titleAr: string;
  summaryEn: string;
  summaryAr: string;
  genre: string;
  tags: string[];
  rating?: number;
  coverUrl: string;
  screenshots: string[];
  publisher: string;
  developer: string;
  releaseDate: string;
  storeLinks: OfficialStoreLink[];
  minimumRequirements: PcSystemRequirements;
  recommendedRequirements: PcSystemRequirements;
  performanceWeight?: 'light' | 'medium' | 'heavy' | 'ultra';
}