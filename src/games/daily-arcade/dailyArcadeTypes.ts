import type React from 'react';

export type DailyArcadeMode = 'daily' | 'endless';

export interface DailyArcadeGameProps {
  mode: DailyArcadeMode;
  seed: string;
  lang: 'ar' | 'en';
  muted: boolean;
  paused: boolean;
  onScore: (score: number) => void;
  onComplete: (score: number, won: boolean) => void;
  onSharePattern?: (pattern: string) => void;
}

export interface DailyArcadeDefinition {
  slug: string;
  titleAr: string;
  titleEn: string;
  genreAr: string;
  genreEn: string;
  summaryAr: string;
  summaryEn: string;
  cover: string;
  Component: React.ComponentType<DailyArcadeGameProps>;
}