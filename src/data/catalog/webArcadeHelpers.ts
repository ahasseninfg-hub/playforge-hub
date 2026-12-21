import type { ControlBinding, DifficultyLevel, ExternalGame } from '../../types/index.js';
import { generateSmartGameCover } from '../../utils/smartGameCoverGenerator.js';

export interface CompactWebEntry {
  slug: string;
  title_en: string;
  title_ar: string;
  summary_en: string;
  summary_ar: string;
  guide_en?: string;
  guide_ar?: string;
  tips_en?: string[];
  tips_ar?: string[];
  controls?: ControlBinding[];
  external_url: string;
  genre: string;
  genres?: string[];
  difficulty?: DifficultyLevel;
  playtime_label?: string;
  tags: string[];
  embeddable: boolean;
  allow_iframe?: boolean;
  rating?: number;
  releaseYear?: string;
  featured?: boolean;
  hidden?: boolean;
  cover_url?: string;
}

const DEFAULT_CONTROLS_BY_GENRE: Record<string, ControlBinding[]> = {
  'Magic & Fantasy': [
    { keys: ['W', 'A', 'S', 'D'], actionEn: 'Move Character', actionAr: 'تحريك الشخصية' },
    { keys: ['Mouse'], actionEn: 'Aim & Cast Spells', actionAr: 'التصويب وإطلاق السحر' },
    { keys: ['1', '4'], actionEn: 'Elemental Skills', actionAr: 'مهارات العناصر' },
  ],
  '3D & RPG': [
    { keys: ['W', 'A', 'S', 'D'], actionEn: 'Explore World', actionAr: 'استكشاف العالم' },
    { keys: ['Left Click'], actionEn: 'Attack / Interact', actionAr: 'هجوم / تفاعل' },
    { keys: ['Space'], actionEn: 'Jump / Dodge', actionAr: 'قفز / مراوغة' },
  ],
  Action: [
    { keys: ['W', 'A', 'S', 'D'], actionEn: 'Move', actionAr: 'الحركة' },
    { keys: ['Left Click', 'Right Click'], actionEn: 'Shoot / Aim', actionAr: 'إطلاق / تصويب' },
    { keys: ['Space'], actionEn: 'Jump / Dash', actionAr: 'قفز / اندفاع' },
  ],
  Arcade: [
    { keys: ['↑', '↓', '←', '→'], actionEn: 'Steer / Drive', actionAr: 'التوجيه / القيادة' },
    { keys: ['Space'], actionEn: 'Action / Boost', actionAr: 'إجراء / تسريع' },
  ],
  Platformer: [
    { keys: ['W', 'A', 'S', 'D'], actionEn: 'Run & Climb', actionAr: 'الجري والتسلق' },
    { keys: ['Space'], actionEn: 'Jump', actionAr: 'القفز' },
  ],
  Strategy: [
    { keys: ['Left Click'], actionEn: 'Command / Select', actionAr: 'توجيه / اختيار' },
    { keys: ['Scroll'], actionEn: 'Zoom Map', actionAr: 'تكبير الخريطة' },
  ],
  Puzzle: [
    { keys: ['Left Click', 'Keyboard'], actionEn: 'Solve & Input', actionAr: 'الحل والإدخال' },
  ],
};

export function hydrateWebArcadeEntries(
  entries: CompactWebEntry[],
  baseTimestampMs = Date.parse('2026-06-01T12:00:00Z')
): ExternalGame[] {
  return entries.map((g, idx) => {
    const allowIframe = g.allow_iframe ?? g.embeddable;
    const poster =
      g.cover_url ||
      generateSmartGameCover({
        title: g.title_en,
        description: g.summary_en,
        genre: g.genre,
        tags: g.tags,
        variationSeed: idx,
      });
    const createdAt = new Date(baseTimestampMs - idx * 3600_000).toISOString();

    return {
      id: `ext-${g.slug}`,
      slug: g.slug,
      title_en: g.title_en,
      title_ar: g.title_ar,
      summary_en: g.summary_en,
      summary_ar: g.summary_ar,
      guide_en:
        g.guide_en ??
        `${g.summary_en} Launch instantly in your browser with zero downloads and check keybindings below before jumping in.`,
      guide_ar:
        g.guide_ar ??
        `${g.summary_ar} ابدأ اللعب مباشرة من المتصفح دون تحميل، وتعرّف على أزرار التحكم بالأسفل قبل الدخول.`,
      tips_en: g.tips_en ?? [
        'Use fullscreen mode for smoother mouse aim and clearer HUD visibility.',
        'Check in-game graphics quality if playing on battery or mobile.',
        'Save your run or bookmark this guide to jump back anytime.',
      ],
      tips_ar: g.tips_ar ?? [
        'فعّل وضع ملء الشاشة لتحكم أدق بالماوس ورؤية أوضح.',
        'اضبط جودة الرسوميات داخل اللعبة لثبات الإطارات على الأجهزة الخفيفة.',
        'احفظ هذا الدليل في المفضلة للعودة إليه في أي وقت.',
      ],
      controls_json:
        g.controls ?? DEFAULT_CONTROLS_BY_GENRE[g.genre] ?? DEFAULT_CONTROLS_BY_GENRE.Arcade,
      external_url: g.external_url,
      platform: 'Web',
      genre: g.genre,
      genres: g.genres && g.genres.length ? g.genres : [g.genre],
      difficulty: g.difficulty ?? 'Medium',
      playtime_label: g.playtime_label ?? '10-25 min',
      cover_url: poster,
      screenshots: [poster],
      tags: g.tags,
      created_at: createdAt,
      playMode: 'external',
      category: 'browser',
      allow_iframe: allowIframe,
      embeddable: allowIframe,
      rating: g.rating ?? 4.7,
      releaseYear: g.releaseYear ?? '2025',
      featured: Boolean(g.featured),
      hidden: g.hidden === true,
    };
  });
}
