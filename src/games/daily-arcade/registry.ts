import type { DailyArcadeDefinition } from './dailyArcadeTypes';
import { CircuitPulse } from './CircuitPulse';
import { ForgePrism } from './ForgePrism';
import { HexaForge } from './HexaForge';
import { NeonCipher } from './NeonCipher';
import { OrbitStack } from './OrbitStack';

export const DAILY_ARCADE_GAMES: DailyArcadeDefinition[] = [
  {
    slug: 'forge-prism', titleAr: 'منشور النيون', titleEn: 'Forge Prism', genreAr: 'أركيد · دقة', genreEn: 'Arcade · Precision',
    summaryAr: 'اكسر منشورات النيون، التقط القوى، وحافظ على الكرة في الملعب.', summaryEn: 'Break neon prisms, catch power-ups, and keep the ball in play.',
    cover: '/images/games/forge-prism.svg', Component: ForgePrism,
  },
  {
    slug: 'hexa-forge', titleAr: 'سداسية فورج', titleEn: 'Hexa Forge', genreAr: 'ألغاز · استراتيجية', genreEn: 'Puzzle · Strategy',
    summaryAr: 'رتّب القطع المتعددة المربعات وامسح الصفوف والأعمدة بسلاسل متتابعة.', summaryEn: 'Fit polyomino pieces and chain-clear complete rows and columns.',
    cover: '/images/games/hexa-forge.svg', Component: HexaForge,
  },
  {
    slug: 'neon-cipher', titleAr: 'شفرة النيون', titleEn: 'Neon Cipher', genreAr: 'منطق · استنتاج', genreEn: 'Logic · Deduction',
    summaryAr: 'اكشف الشفرة السرية عبر رموز ملونة وتلميحات الموضع.', summaryEn: 'Crack the hidden code with geometric symbols and position clues.',
    cover: '/images/games/neon-cipher.svg', Component: NeonCipher,
  },
  {
    slug: 'orbit-stack', titleAr: 'برج المدار', titleEn: 'Orbit Stack', genreAr: 'توقيت · رد فعل', genreEn: 'Timing · Reflex',
    summaryAr: 'أسقط الألواح في اللحظة الدقيقة وابنِ برجاً متوازناً.', summaryEn: 'Drop each moving slab at the perfect moment and build a balanced tower.',
    cover: '/images/games/orbit-stack.svg', Component: OrbitStack,
  },
  {
    slug: 'circuit-pulse', titleAr: 'نبض الدائرة', titleEn: 'Circuit Pulse', genreAr: 'ألغاز · توصيل', genreEn: 'Puzzle · Routing',
    summaryAr: 'أدر الموصلات لتغذية جميع المحطات من نواة فورج.', summaryEn: 'Rotate conduits to power every terminal from the Forge Core.',
    cover: '/images/games/circuit-pulse.svg', Component: CircuitPulse,
  },
];