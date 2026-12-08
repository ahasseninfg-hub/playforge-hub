export type SmartCoverThemeKey =
  | 'space'
  | 'magic'
  | 'racing'
  | 'horror'
  | 'action'
  | 'puzzle'
  | 'sports';

export interface SmartCoverInput {
  title?: string;
  description?: string;
  genre?: string;
  tags?: string[];
  htmlCode?: string;
  variationSeed?: number;
}

const THEME_KEYWORDS: Array<{ theme: SmartCoverThemeKey; words: string[] }> = [
  {
    theme: 'magic',
    words: [
      'magic', 'wizard', 'spell', 'dragon', 'sword', 'dungeon', 'knight', 'fantasy', 'rune',
      'arcane', 'witch', 'mage', 'سحر', 'تنين', 'سيف', 'خيال', 'فارس', 'تعويذة', 'ساحر', 'فانتازيا',
    ],
  },
  {
    theme: 'racing',
    words: [
      'race', 'racing', 'car', 'drift', 'speed', 'road', 'track', 'turbo', 'moto', 'truck',
      'سيارة', 'سيارات', 'سباق', 'دريفت', 'تفحيط', 'سرعة', 'طريق',
    ],
  },
  {
    theme: 'horror',
    words: [
      'zombie', 'horror', 'dark', 'ghost', 'survival', 'blood', 'monster', 'shadow', 'curse',
      'رعب', 'زومبي', 'نجاة', 'ظلام', 'شبح', 'وحش', 'بقاء',
    ],
  },
  {
    theme: 'space',
    words: [
      'space', 'asteroid', 'star', 'laser', 'neon', 'rocket', 'galaxy', 'planet', 'orbit', 'cyber',
      'sci-fi', 'فضاء', 'كواكب', 'نيازك', 'ليزر', 'مركبة', 'مجرة', 'نجوم', 'نيون',
    ],
  },
  {
    theme: 'action',
    words: [
      'shoot', 'shooter', 'fps', 'gun', 'battle', 'war', 'ninja', 'fight', 'combat', 'arena', 'boss',
      'حرب', 'قتال', 'أكشن', 'تصويب', 'معركة', 'نينجا',
    ],
  },
  {
    theme: 'puzzle',
    words: [
      'puzzle', 'chess', '2048', 'word', 'brain', 'strategy', 'logic', 'card', 'mirror', 'maze',
      'ألغاز', 'لغز', 'شطرنج', 'ذكاء', 'استراتيجية', 'منطق', 'بطاقات',
    ],
  },
  {
    theme: 'sports',
    words: [
      'soccer', 'football', 'basket', 'ball', 'snake', 'jump', 'runner', 'billiard', 'tennis',
      'كرة', 'رياضة', 'ثعبان', 'قفز', 'جري',
    ],
  },
];

const GENRE_THEME_DEFAULT: Record<string, SmartCoverThemeKey> = {
  'Space Shooter': 'space',
  'Sci-Fi': 'space',
  'Magic & Fantasy': 'magic',
  '3D & RPG': 'magic',
  RPG: 'magic',
  Racing: 'racing',
  Horror: 'horror',
  'Top-Down Survival': 'horror',
  Action: 'action',
  Puzzle: 'puzzle',
  Strategy: 'puzzle',
  'Endless Runner': 'sports',
  Platformer: 'sports',
  'Retro Arcade': 'sports',
  Arcade: 'sports',
};

const PALETTES: Record<
  SmartCoverThemeKey,
  Array<{ bg1: string; bg2: string; accent1: string; accent2: string; badge: string }>
> = {
  space: [
    { bg1: '#050918', bg2: '#1B1145', accent1: '#22D3EE', accent2: '#A855F7', badge: 'COSMIC SCI-FI' },
    { bg1: '#040E1A', bg2: '#0B2F4A', accent1: '#38BDF8', accent2: '#F472B6', badge: 'ORBITAL ARENA' },
    { bg1: '#09061C', bg2: '#2A0F4E', accent1: '#818CF8', accent2: '#06B6D4', badge: 'NEON GALAXY' },
  ],
  magic: [
    { bg1: '#120826', bg2: '#3B0764', accent1: '#C084FC', accent2: '#22D3EE', badge: 'ARCANE FANTASY' },
    { bg1: '#0A1424', bg2: '#2B174D', accent1: '#A855F7', accent2: '#FACC15', badge: 'MYSTIC REALM' },
    { bg1: '#1A0B1E', bg2: '#4A123B', accent1: '#F472B6', accent2: '#38BDF8', badge: 'ELEMENTAL MAGIC' },
  ],
  racing: [
    { bg1: '#14091E', bg2: '#3B0D2F', accent1: '#F97316', accent2: '#22D3EE', badge: 'TURBO RACING' },
    { bg1: '#091124', bg2: '#1E293B', accent1: '#FACC15', accent2: '#EF4444', badge: 'HIGHWAY DRIFT' },
    { bg1: '#061519', bg2: '#0F303B', accent1: '#10B981', accent2: '#F97316', badge: 'NITRO TRACK' },
  ],
  horror: [
    { bg1: '#09090D', bg2: '#2A090F', accent1: '#EF4444', accent2: '#F59E0B', badge: 'DARK SURVIVAL' },
    { bg1: '#070D12', bg2: '#1B1426', accent1: '#FB7185', accent2: '#94A3B8', badge: 'NIGHTMARE HORROR' },
    { bg1: '#0B120E', bg2: '#1F1016', accent1: '#DC2626', accent2: '#2DD4BF', badge: 'SHADOW REALM' },
  ],
  action: [
    { bg1: '#140B14', bg2: '#331120', accent1: '#F43F5E', accent2: '#38BDF8', badge: 'COMBAT ACTION' },
    { bg1: '#0B101D', bg2: '#26142C', accent1: '#FB923C', accent2: '#A855F7', badge: 'TACTICAL STRIKE' },
    { bg1: '#09141C', bg2: '#1D283A', accent1: '#EF4444', accent2: '#22D3EE', badge: 'ARENA DUEL' },
  ],
  puzzle: [
    { bg1: '#06151C', bg2: '#102A3A', accent1: '#10B981', accent2: '#38BDF8', badge: 'LOGIC & STRATEGY' },
    { bg1: '#0E1226', bg2: '#1F254B', accent1: '#38BDF8', accent2: '#FDE047', badge: 'MIND MATRIX' },
    { bg1: '#0B1715', bg2: '#16352E', accent1: '#34D399', accent2: '#A78BFA', badge: 'TACTICAL PUZZLE' },
  ],
  sports: [
    { bg1: '#061A13', bg2: '#0F3527', accent1: '#22C55E', accent2: '#FACC15', badge: 'ARCADE CHAMPIONS' },
    { bg1: '#081428', bg2: '#182B4D', accent1: '#38BDF8', accent2: '#FB923C', badge: 'PRO ARCADE' },
    { bg1: '#1A0E24', bg2: '#33184A', accent1: '#EC4899', accent2: '#22D3EE', badge: 'RETRO CABINET' },
  ],
};

function escapeXml(str: string): string {
  return str.replace(/[<>&"']/g, (c) =>
    c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '&' ? '&amp;' : c === '"' ? '&quot;' : '&apos;'
  );
}

export function detectSmartCoverTheme(input: SmartCoverInput): SmartCoverThemeKey {
  const haystack = [
    input.title ?? '',
    input.description ?? '',
    ...(input.tags ?? []),
    (input.htmlCode ?? '').slice(0, 1800),
  ]
    .join(' ')
    .toLowerCase();

  let bestTheme: SmartCoverThemeKey | null = null;
  let bestScore = 0;

  for (const bucket of THEME_KEYWORDS) {
    let score = 0;
    for (const word of bucket.words) {
      if (haystack.includes(word)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestTheme = bucket.theme;
    }
  }

  if (bestTheme && bestScore > 0) return bestTheme;
  if (input.genre && GENRE_THEME_DEFAULT[input.genre]) {
    return GENRE_THEME_DEFAULT[input.genre];
  }
  return 'space';
}

function buildIllustrationLayer(
  theme: SmartCoverThemeKey,
  p: { accent1: string; accent2: string; bg1: string }
): string {
  switch (theme) {
    case 'space':
      return `
        <circle cx="960" cy="210" r="145" fill="${p.accent2}" fill-opacity="0.22" stroke="${p.accent1}" stroke-width="3"/>
        <ellipse cx="960" cy="215" rx="260" ry="62" transform="rotate(-18 960 215)" fill="none" stroke="${p.accent1}" stroke-opacity="0.7" stroke-width="4"/>
        <polygon points="340,260 440,315 340,370 365,315" fill="${p.accent1}" opacity="0.9"/>
        <line x1="445" y1="315" x2="820" y2="235" stroke="${p.accent1}" stroke-width="5" stroke-dasharray="24 14"/>
        <line x1="415" y1="295" x2="770" y2="215" stroke="${p.accent2}" stroke-width="3" stroke-opacity="0.8"/>
        <circle cx="190" cy="140" r="3" fill="#fff" opacity="0.8"/><circle cx="290" cy="95" r="2" fill="#fff" opacity="0.6"/>
        <circle cx="560" cy="110" r="3" fill="${p.accent1}" opacity="0.9"/><circle cx="710" cy="70" r="2" fill="#fff" opacity="0.7"/>
      `;
    case 'magic':
      return `
        <circle cx="920" cy="250" r="170" fill="none" stroke="${p.accent1}" stroke-opacity="0.45" stroke-width="3" stroke-dasharray="14 10"/>
        <circle cx="920" cy="250" r="120" fill="${p.accent1}" fill-opacity="0.16" stroke="${p.accent2}" stroke-width="3"/>
        <polygon points="920,105 975,250 920,395 865,250" fill="${p.accent2}" fill-opacity="0.22" stroke="${p.accent2}" stroke-width="3"/>
        <polygon points="775,250 920,195 1065,250 920,305" fill="none" stroke="${p.accent1}" stroke-width="2.5"/>
        <circle cx="330" cy="180" r="18" fill="${p.accent2}" opacity="0.75"/>
        <path d="M330 210 L355 410 L305 410 Z" fill="${p.accent1}" opacity="0.55"/>
      `;
    case 'racing':
      return `
        <circle cx="880" cy="240" r="130" fill="${p.accent1}" opacity="0.85"/>
        <rect x="680" y="240" width="400" height="14" fill="${p.bg1}" opacity="0.45"/>
        <rect x="680" y="275" width="400" height="18" fill="${p.bg1}" opacity="0.55"/>
        <path d="M0 360 L1280 360 M0 430 L1280 430 M0 520 L1280 520 M480 360 L80 720 M640 360 L640 720 M800 360 L1200 720" stroke="${p.accent2}" stroke-opacity="0.45" stroke-width="3" fill="none"/>
        <path d="M510 470 L590 420 L740 420 L805 470 Z" fill="${p.accent2}" fill-opacity="0.85"/>
        <circle cx="555" cy="475" r="24" fill="${p.bg1}" stroke="#fff" stroke-width="4"/>
        <circle cx="755" cy="475" r="24" fill="${p.bg1}" stroke="#fff" stroke-width="4"/>
      `;
    case 'horror':
      return `
        <circle cx="940" cy="195" r="118" fill="${p.accent1}" opacity="0.78"/>
        <path d="M0 490 Q240 410 490 470 T980 440 T1280 480 L1280 720 L0 720 Z" fill="${p.accent1}" opacity="0.22"/>
        <path d="M180 460 L215 260 L250 460 M420 475 L465 240 L510 475 M1030 470 L1080 280 L1130 470" stroke="#000" stroke-width="10" opacity="0.65" fill="none"/>
        <circle cx="245" cy="215" r="5" fill="${p.accent2}"/><circle cx="268" cy="215" r="5" fill="${p.accent2}"/>
      `;
    case 'action':
      return `
        <circle cx="920" cy="255" r="140" fill="none" stroke="${p.accent1}" stroke-width="4" stroke-opacity="0.7"/>
        <circle cx="920" cy="255" r="68" fill="none" stroke="${p.accent2}" stroke-width="3"/>
        <line x1="740" y1="255" x2="1100" y2="255" stroke="${p.accent2}" stroke-width="2.5" stroke-dasharray="16 10"/>
        <line x1="920" y1="75" x2="920" y2="435" stroke="${p.accent2}" stroke-width="2.5" stroke-dasharray="16 10"/>
        <polygon points="180,450 560,150 610,185 240,485" fill="${p.accent1}" opacity="0.75"/>
        <polygon points="320,470 720,160 755,190 365,500" fill="${p.accent2}" opacity="0.65"/>
      `;
    case 'puzzle':
      return `
        <g stroke="${p.accent1}" stroke-width="3" fill="${p.accent2}" fill-opacity="0.16">
          <rect x="760" y="130" width="110" height="110" rx="18" transform="rotate(12 815 185)"/>
          <rect x="895" y="175" width="110" height="110" rx="18" transform="rotate(-10 950 230)" stroke="${p.accent2}"/>
          <rect x="805" y="275" width="110" height="110" rx="18" transform="rotate(6 860 330)"/>
          <rect x="945" y="305" width="90" height="90" rx="16" stroke="${p.accent2}"/>
        </g>
      `;
    case 'sports':
    default:
      return `
        <rect x="720" y="110" width="420" height="270" rx="28" fill="none" stroke="${p.accent1}" stroke-width="4" stroke-opacity="0.65"/>
        <line x1="930" y1="110" x2="930" y2="380" stroke="${p.accent1}" stroke-width="3" stroke-opacity="0.45"/>
        <circle cx="930" cy="245" r="56" fill="none" stroke="${p.accent2}" stroke-width="4"/>
        <circle cx="930" cy="245" r="24" fill="${p.accent2}" opacity="0.9"/>
        <path d="M520 310 Q710 210 905 245" fill="none" stroke="${p.accent2}" stroke-width="5" stroke-dasharray="14 10"/>
      `;
  }
}

export function generateSmartGameCover(input: SmartCoverInput): string {
  const theme = detectSmartCoverTheme(input);
  const variants = PALETTES[theme];
  const seed = Math.abs(input.variationSeed ?? 0);
  const p = variants[seed % variants.length];
  const rawTitle = (input.title || '').trim() || 'PLAYFORGE ARCADE';
  const displayTitle = escapeXml(rawTitle.slice(0, 34));
  const genreLabel = escapeXml((input.genre || p.badge).toUpperCase().slice(0, 28));
  const illustration = buildIllustrationLayer(theme, p);

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" width="1280" height="720">
      <defs>
        <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${p.bg1}"/>
          <stop offset="100%" stop-color="${p.bg2}"/>
        </linearGradient>
        <radialGradient id="glow" cx="72%" cy="35%" r="55%">
          <stop offset="0%" stop-color="${p.accent1}" stop-opacity="0.32"/>
          <stop offset="100%" stop-color="${p.bg1}" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="1280" height="720" fill="url(#bg)"/>
      <rect width="1280" height="720" fill="url(#glow)"/>
      ${illustration}
      <rect x="48" y="486" width="1184" height="178" rx="28" fill="#060A14" fill-opacity="0.78" stroke="#ffffff" stroke-opacity="0.18" stroke-width="2"/>
      <rect x="82" y="518" width="230" height="36" rx="18" fill="${p.accent1}" fill-opacity="0.2" stroke="${p.accent1}" stroke-opacity="0.6"/>
      <text x="197" y="542" text-anchor="middle" fill="${p.accent2}" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="16" font-weight="800">${escapeXml(p.badge)}</text>
      <text x="82" y="608" fill="#F8FAFC" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="46" font-weight="800">${displayTitle}</text>
      <text x="82" y="644" fill="#94A3B8" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="20" font-weight="600">${genreLabel} • PLAYFORGE HUB</text>
    </svg>
  `.trim();

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/**
 * Compresses a user-uploaded cover file on the client via <canvas> (max 1280px wide, WebP/JPEG).
 */
export async function compressCoverFile(
  file: File,
  maxBytesLimit = 5 * 1024 * 1024
): Promise<{ blob: Blob; dataUrl: string; ext: 'webp' | 'jpeg' }> {
  const validTypes = ['image/png', 'image/jpeg', 'image/webp'];
  if (!validTypes.includes(file.type)) {
    throw new Error('Unsupported image format. Please choose PNG, JPG, or WebP.');
  }
  if (file.size > maxBytesLimit) {
    throw new Error('Image exceeds 5MB limit.');
  }

  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode uploaded image.'));
      el.src = bitmapUrl;
    });

    const maxWidth = 1280;
    const scale = img.width > maxWidth ? maxWidth / img.width : 1;
    const targetW = Math.max(1, Math.round(img.width * scale));
    const targetH = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    ctx.drawImage(img, 0, 0, targetW, targetH);

    // Prefer WebP; fall back cleanly to JPEG if encoder unsupported
    const tryEncode = (mime: string, quality: number) =>
      new Promise<Blob | null>((res) => canvas.toBlob((b) => res(b), mime, quality));

    let blob = await tryEncode('image/webp', 0.85);
    let ext: 'webp' | 'jpeg' = 'webp';
    if (!blob || blob.type !== 'image/webp') {
      blob = await tryEncode('image/jpeg', 0.85);
      ext = 'jpeg';
    }
    if (!blob) throw new Error('Failed to compress cover image.');

    // Guarantee compact inline fallback <= 120KB if Storage upload is unavailable
    let compactBlob = blob;
    let q = 0.78;
    while (compactBlob.size > 118_000 && q >= 0.4) {
      const next = await tryEncode(ext === 'webp' ? 'image/webp' : 'image/jpeg', q);
      if (next) compactBlob = next;
      q -= 0.12;
    }

    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Failed to read compressed image.'));
      reader.readAsDataURL(compactBlob);
    });

    return { blob, dataUrl, ext };
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}
