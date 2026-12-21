export interface WebCatalogEntry {
  id: string;
  slug: string;
  title_en: string;
  title_ar: string;
  summary_en: string;
  summary_ar: string;
  external_url: string;
  genre: string;
  genres: string[];
  tags: string[];
  cover_url: string;
  rating: number;
  featured: boolean;
  hidden?: boolean;
  allow_iframe: false;
  playMode: 'external';
}

export interface PcCatalogEntry {
  id: string;
  slug: string;
  title_en: string;
  title_ar: string;
  summary_en: string;
  summary_ar: string;
  genre: string;
  tags: string[];
  pricing: 'free' | 'paid' | 'freemium';
  publisher: string;
  developer: string;
  releaseYear: string;
  steamAppId?: string;
  officialUrl: string;
  coverUrl: string;
  rating?: number;
  source: 'curated' | 'steam' | 'freetogame';
}