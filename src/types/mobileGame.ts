import type { DifficultyLevel, GameControl } from './index';

export type MobileGameMode = 'store' | 'mobile_web' | 'hybrid';
export type MobilePlatform = 'android' | 'ios' | 'mobile_web';
export type MobileGameGenre =
  | 'action'
  | 'battle_royale'
  | 'racing'
  | 'puzzle'
  | 'sports'
  | 'strategy'
  | 'rpg'
  | 'arcade_io';
export type MobileOrientation = 'portrait' | 'landscape' | 'both';
export type MobilePricing = 'free' | 'freemium' | 'paid';

export interface MobileGameOfficialLinks {
  googlePlay?: string;
  appStore?: string;
  webPlay?: string;
  officialSite?: string;
}

export interface MobileGame {
  id: string;
  slug: string;
  title: string;
  developer: string;
  mode: MobileGameMode;
  platforms: MobilePlatform[];
  genre: MobileGameGenre;
  genreAliases?: string[];
  orientation: MobileOrientation;
  pricing: MobilePricing;
  offlinePlayable: boolean;
  multiplayer: boolean;
  rating?: number;
  sizeLabel: string;
  summary_ar: string;
  summary_en: string;
  coverUrl: string;
  officialLinks: MobileGameOfficialLinks;
  controls?: GameControl[];
  difficulty?: DifficultyLevel | null;
  estimated_duration?: string | null;
  featured?: boolean;
  hidden?: boolean;
  developerSubmitted?: boolean;
}