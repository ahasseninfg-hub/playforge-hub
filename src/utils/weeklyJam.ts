export interface JamScoreSignals {
  realLikes: number;
  distinctPlayers: number;
  validRemixes: number;
}

export function calculateWeeklyJamScore({ realLikes, distinctPlayers, validRemixes }: JamScoreSignals): number {
  const safeCount = (value: number) => Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  return safeCount(realLikes) * 3 + safeCount(distinctPlayers) * 2 + safeCount(validRemixes) * 2;
}

export interface JamCountdown {
  days: number;
  hours: number;
  minutes: number;
  expired: boolean;
}

export function getJamCountdown(target: string | Date, now = Date.now()): JamCountdown {
  const targetMs = target instanceof Date ? target.getTime() : new Date(target).getTime();
  const remainingMs = Number.isFinite(targetMs) ? Math.max(0, targetMs - now) : 0;
  const totalMinutes = Math.floor(remainingMs / 60_000);
  return {
    days: Math.floor(totalMinutes / (24 * 60)),
    hours: Math.floor((totalMinutes % (24 * 60)) / 60),
    minutes: totalMinutes % 60,
    expired: remainingMs === 0,
  };
}

export function formatJamCountdown(target: string | Date, lang: 'ar' | 'en', now = Date.now()): string {
  const countdown = getJamCountdown(target, now);
  const number = (value: number) => new Intl.NumberFormat(lang === 'ar' ? 'ar' : 'en-US', {
    minimumIntegerDigits: 2,
    useGrouping: false,
  }).format(value);
  return lang === 'ar'
    ? `${number(countdown.days)} يوم · ${number(countdown.hours)} ساعة · ${number(countdown.minutes)} دقيقة`
    : `${number(countdown.days)}d · ${number(countdown.hours)}h · ${number(countdown.minutes)}m`;
}