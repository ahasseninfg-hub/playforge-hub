export interface CoverPreset {
  id: string;
  labelEn: string;
  labelAr: string;
  dataUri: string;
}

function svgToDataUri(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg.trim())}`;
}

/**
 * Generates crisp procedural SVG cover thumbnails guaranteed to work offline
 * and inside strict sandboxed environments without CORS failures.
 */
export function buildProceduralCover(
  title: string,
  subtitle: string,
  palette: { bg1: string; bg2: string; accent1: string; accent2: string; motif: 'grid' | 'orbit' | 'prism' | 'dunes' | 'circuit' | 'rune' }
): string {
  const safeTitle = title.replace(/[<>&"']/g, '').slice(0, 32);
  const safeSub = subtitle.replace(/[<>&"']/g, '').slice(0, 36);

  let motifSvg = '';
  if (palette.motif === 'grid') {
    motifSvg = `
      <path d="M0 240 L640 240 M0 280 L640 280 M0 330 L640 330 M80 220 L-40 400 M200 220 L120 400 M320 220 L320 400 M440 220 L520 400 M560 220 L680 400" stroke="${palette.accent1}" stroke-opacity="0.35" stroke-width="2" fill="none"/>
      <circle cx="320" cy="150" r="68" fill="url(#sunGrad)" opacity="0.9"/>
      <rect x="60" y="145" width="520" height="8" fill="${palette.bg1}" opacity="0.45"/>
      <rect x="60" y="165" width="520" height="10" fill="${palette.bg1}" opacity="0.55"/>
    `;
  } else if (palette.motif === 'orbit') {
    motifSvg = `
      <ellipse cx="320" cy="185" rx="180" ry="62" transform="rotate(-14 320 185)" stroke="${palette.accent2}" stroke-opacity="0.45" stroke-width="3" fill="none"/>
      <ellipse cx="320" cy="185" rx="125" ry="42" transform="rotate(18 320 185)" stroke="${palette.accent1}" stroke-opacity="0.55" stroke-width="2" fill="none"/>
      <circle cx="320" cy="185" r="44" fill="${palette.accent1}" opacity="0.85"/>
      <circle cx="465" cy="150" r="14" fill="${palette.accent2}"/>
      <circle cx="170" cy="215" r="9" fill="#FDE047"/>
    `;
  } else if (palette.motif === 'prism') {
    motifSvg = `
      <polygon points="320,65 440,265 200,265" fill="none" stroke="${palette.accent2}" stroke-width="4" opacity="0.9"/>
      <polygon points="320,95 405,245 235,245" fill="${palette.accent1}" fill-opacity="0.25" stroke="${palette.accent1}" stroke-width="2"/>
      <line x1="80" y1="215" x2="265" y2="170" stroke="#ffffff" stroke-width="4" stroke-opacity="0.7"/>
      <line x1="375" y1="170" x2="560" y2="130" stroke="${palette.accent2}" stroke-width="4"/>
      <line x1="375" y1="180" x2="560" y2="195" stroke="${palette.accent1}" stroke-width="4"/>
      <line x1="375" y1="190" x2="560" y2="260" stroke="#F472B6" stroke-width="4"/>
    `;
  } else if (palette.motif === 'dunes') {
    motifSvg = `
      <circle cx="480" cy="105" r="46" fill="${palette.accent2}" opacity="0.85"/>
      <path d="M0 265 Q160 190 340 250 T640 230 L640 400 L0 400 Z" fill="${palette.accent1}" opacity="0.35"/>
      <path d="M0 305 Q210 245 430 300 T640 285 L640 400 L0 400 Z" fill="${palette.accent2}" opacity="0.28"/>
    `;
  } else if (palette.motif === 'circuit') {
    motifSvg = `
      <path d="M80 110 H210 L245 145 H410 M110 245 H250 L290 205 H540 M470 95 V175 L520 225" stroke="${palette.accent2}" stroke-opacity="0.45" stroke-width="3" fill="none"/>
      <circle cx="210" cy="110" r="6" fill="${palette.accent2}"/>
      <circle cx="410" cy="145" r="7" fill="${palette.accent1}"/>
      <circle cx="540" cy="205" r="7" fill="${palette.accent2}"/>
      <rect x="265" y="135" width="110" height="75" rx="14" fill="${palette.bg2}" stroke="${palette.accent1}" stroke-width="3"/>
    `;
  } else {
    motifSvg = `
      <polygon points="320,80 390,185 320,290 250,185" fill="${palette.accent1}" fill-opacity="0.22" stroke="${palette.accent2}" stroke-width="3"/>
      <circle cx="320" cy="185" r="95" stroke="${palette.accent1}" stroke-opacity="0.35" stroke-dasharray="10 8" stroke-width="2" fill="none"/>
    `;
  }

  return svgToDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360" width="640" height="360">
      <defs>
        <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${palette.bg1}"/>
          <stop offset="100%" stop-color="${palette.bg2}"/>
        </linearGradient>
        <linearGradient id="sunGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="${palette.accent2}"/>
          <stop offset="100%" stop-color="${palette.accent1}"/>
        </linearGradient>
      </defs>
      <rect width="640" height="360" fill="url(#bgGrad)"/>
      ${motifSvg}
      <rect x="24" y="256" width="592" height="82" rx="16" fill="#090D16" fill-opacity="0.72" stroke="#ffffff" stroke-opacity="0.14"/>
      <text x="44" y="294" fill="#F8FAFC" font-family="system-ui, sans-serif" font-size="24" font-weight="700">${safeTitle}</text>
      <text x="44" y="320" fill="${palette.accent2}" font-family="system-ui, sans-serif" font-size="14" font-weight="600">${safeSub}</text>
    </svg>
  `);
}

export const COVER_PRESETS: CoverPreset[] = [
  {
    id: 'cyber-grid',
    labelEn: 'Cyberpunk Grid',
    labelAr: 'شبكة سيبربانك',
    dataUri: buildProceduralCover('PLAYFORGE ARCADE', 'NEON CYBERPUNK EDITION', {
      bg1: '#0B0F1E',
      bg2: '#231144',
      accent1: '#7C3AED',
      accent2: '#06B6D4',
      motif: 'grid',
    }),
  },
  {
    id: 'cosmic-orbit',
    labelEn: 'Cosmic Orbit',
    labelAr: 'المدار الكوني',
    dataUri: buildProceduralCover('ORBITAL SECTOR', 'SCI-FI SURVIVAL', {
      bg1: '#070B19',
      bg2: '#0F2942',
      accent1: '#8B5CF6',
      accent2: '#22D3EE',
      motif: 'orbit',
    }),
  },
  {
    id: 'neon-prism',
    labelEn: 'Neon Prism',
    labelAr: 'موشور النيون',
    dataUri: buildProceduralCover('PRISM BREAKER', 'GEOMETRIC ARCADE', {
      bg1: '#120924',
      bg2: '#2E1065',
      accent1: '#EC4899',
      accent2: '#22D3EE',
      motif: 'prism',
    }),
  },
  {
    id: 'emerald-circuit',
    labelEn: 'Emerald Matrix',
    labelAr: 'مصفوفة الزمرد',
    dataUri: buildProceduralCover('LOGIC CORE', 'RETRO SYNTH ENGINE', {
      bg1: '#071717',
      bg2: '#0F2E2B',
      accent1: '#10B981',
      accent2: '#34D399',
      motif: 'circuit',
    }),
  },
  {
    id: 'desert-synth',
    labelEn: 'Solar Dunes',
    labelAr: 'كثبان الشمس',
    dataUri: buildProceduralCover('HORIZON DRIFT', 'ADVENTURE RUNNER', {
      bg1: '#1E112A',
      bg2: '#4A1D3D',
      accent1: '#F97316',
      accent2: '#FACC15',
      motif: 'dunes',
    }),
  },
  {
    id: 'arcane-rune',
    labelEn: 'Arcane Rune',
    labelAr: 'الرموز السحرية',
    dataUri: buildProceduralCover('RUNE FORGE', 'DARK FANTASY', {
      bg1: '#0F1020',
      bg2: '#241B35',
      accent1: '#8B5CF6',
      accent2: '#F43F5E',
      motif: 'rune',
    }),
  },
];

export function generateTitleCover(title: string, genre: string): string {
  const cover = buildProceduralCover(
    title || 'AI FORGED GAME',
    `${genre.toUpperCase()} • PLAYFORGE HUB`,
    {
      bg1: '#090D16',
      bg2: '#221445',
      accent1: '#7C3AED',
      accent2: '#06B6D4',
      motif: 'grid',
    }
  );
  return cover.replace(
    '%3Csvg%20xmlns%3D',
    '%3Csvg%20id%3D%22playforge-fallback-cover%22%20xmlns%3D'
  );
}
