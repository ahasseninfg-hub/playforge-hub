export type FeaturedSlotEventType = 'click' | 'impression';
export type FeaturedSlotDeviceType = 'mobile' | 'desktop';
export type FeaturedSlotLocale = 'ar' | 'en';

export interface FeaturedSlotEvent {
  slotIndex: number;
  submissionId: string;
  gameSlug: string;
  gameTitle: string;
  platform: string;
  eventType: FeaturedSlotEventType;
  deviceType: FeaturedSlotDeviceType;
  locale: FeaturedSlotLocale;
}

export interface FeaturedSlotDailyStat {
  stat_date: string;
  slot_index: number;
  submission_id: string;
  game_slug: string;
  game_title: string;
  platform: string;
  device_type: FeaturedSlotDeviceType;
  locale: FeaturedSlotLocale;
  clicks: number;
  impressions: number;
  last_event_at: string;
}

export type FeaturedSlotStatsRange = 'today' | '7d' | '30d' | 'all';
export type FeaturedGameAnalyticsSort = 'clicks' | 'ctr';

export function shouldEnableFeaturedSlotTracking(input: {
  authLoading: boolean;
  userId: string | null;
  adminCheck?: { userId: string; isAdmin: boolean } | null;
}): boolean {
  if (input.authLoading) return false;
  if (!input.userId) return true;
  return input.adminCheck?.userId === input.userId && input.adminCheck.isAdmin === false;
}

const memoryDedupe = new Map<string, number>();
const SESSION_KEY_PREFIX = 'pfh-featured-slot-analytics-v1:';
const DOUBLE_CLICK_COOLDOWN_MS = 5_000;

function makeDedupeKey(event: FeaturedSlotEvent): string {
  return `${SESSION_KEY_PREFIX}${event.eventType}:${event.slotIndex}:${event.submissionId}`;
}

export function shouldRecordFeaturedSlotEvent(
  event: FeaturedSlotEvent,
  storage: Pick<Storage, 'getItem' | 'setItem'> | null,
  now = Date.now(),
): boolean {
  const key = makeDedupeKey(event);
  try {
    const previous = storage?.getItem(key);
    if (event.eventType === 'impression' && previous !== null && previous !== undefined) return false;
    if (event.eventType === 'click' && previous !== null && previous !== undefined) {
      const previousAt = Number(previous);
      if (Number.isFinite(previousAt) && now - previousAt < DOUBLE_CLICK_COOLDOWN_MS) return false;
    }
    if (storage) {
      storage.setItem(key, String(now));
      return true;
    }
  } catch {
    // Continue with the in-memory fallback when sessionStorage is blocked.
  }

  const previousAt = memoryDedupe.get(key);
  if (event.eventType === 'impression' && previousAt !== undefined) return false;
  if (event.eventType === 'click' && previousAt !== undefined && now - previousAt < DOUBLE_CLICK_COOLDOWN_MS) return false;
  memoryDedupe.set(key, now);
  return true;
}

export function isAutomatedFeaturedAnalyticsClient(input: { webdriver?: boolean; userAgent?: string }): boolean {
  if (input.webdriver === true) return true;
  return /bot|crawler|spider|slurp|headless|preview|prerender|facebookexternalhit|whatsapp|telegrambot|twitterbot|discordbot/i
    .test(input.userAgent ?? '');
}

export function getFeaturedGameSlug(route: string): string | null {
  const match = /^\/(?:game|pc-game|mobile-games)\/([A-Za-z0-9._%-]{1,120})$/.exec(route);
  return match?.[1]?.toLowerCase() ?? null;
}

export function buildFeaturedSlotEvent(input: {
  game: { slot_number: number; submission_id: string; title: string; platform: string; published_route: string };
  eventType: FeaturedSlotEventType;
  locale: FeaturedSlotLocale;
  isMobile: boolean;
}): FeaturedSlotEvent | null {
  const { game } = input;
  const gameSlug = getFeaturedGameSlug(game.published_route);
  if (!Number.isInteger(game.slot_number) || game.slot_number < 1 || game.slot_number > 5
    || typeof game.submission_id !== 'string' || !game.submission_id
    || !gameSlug || typeof game.title !== 'string' || !game.title.trim()
    || typeof game.platform !== 'string' || !['web', 'pc', 'mobile'].includes(game.platform)) return null;
  return {
    slotIndex: game.slot_number,
    submissionId: game.submission_id,
    gameSlug,
    gameTitle: game.title.trim().slice(0, 160),
    platform: game.platform,
    eventType: input.eventType,
    deviceType: input.isMobile ? 'mobile' : 'desktop',
    locale: input.locale,
  };
}

export function sendFeaturedSlotEvent(
  event: FeaturedSlotEvent,
  dependencies: { endpoint: string; anonKey: string; fetchImpl?: typeof fetch },
): void {
  const fetchImpl = dependencies.fetchImpl ?? globalThis.fetch;
  if (!fetchImpl || !dependencies.endpoint || !dependencies.anonKey) return;
  try {
    const pending = fetchImpl(dependencies.endpoint, {
      method: 'POST',
      keepalive: true,
      headers: {
        apikey: dependencies.anonKey,
        Authorization: `Bearer ${dependencies.anonKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        p_slot_index: event.slotIndex,
        p_submission_id: event.submissionId,
        p_game_slug: event.gameSlug,
        p_game_title: event.gameTitle,
        p_platform: event.platform,
        p_event_type: event.eventType,
        p_device_type: event.deviceType,
        p_locale: event.locale,
      }),
    });
    void Promise.resolve(pending).catch(() => {});
  } catch {
    // Analytics must never affect navigation or page rendering.
  }
}

export function getFeaturedSlotDateRange(range: FeaturedSlotStatsRange, now = new Date()): { from: string | null; to: string } {
  const to = now.toISOString().slice(0, 10);
  if (range === 'all') return { from: null, to };
  const days = range === 'today' ? 0 : range === '7d' ? 6 : 29;
  const fromDate = new Date(`${to}T00:00:00.000Z`);
  fromDate.setUTCDate(fromDate.getUTCDate() - days);
  return { from: fromDate.toISOString().slice(0, 10), to };
}

export function getFeaturedSlotRangeLabel(range: FeaturedSlotStatsRange, language: FeaturedSlotLocale): string {
  const labels = {
    ar: { today: 'اليوم', '7d': 'آخر 7 أيام', '30d': 'آخر 30 يوماً', all: 'الكل' },
    en: { today: 'Today', '7d': 'Last 7 days', '30d': 'Last 30 days', all: 'All Time' },
  };
  return labels[language][range];
}

export interface FeaturedSlotAnalyticsSummary {
  totalClicks: number;
  totalImpressions: number;
  ctr: number;
  topSlot: { slotIndex: number; clicks: number; share: number } | null;
  slots: Array<{
    slotIndex: number;
    title: string | null;
    gameSlug: string | null;
    clicks: number;
    impressions: number;
    ctr: number;
    share: number;
  }>;
  games: Array<{
    submissionId: string;
    title: string;
    platform: string;
    gameSlug: string;
    slots: number[];
    clicks: number;
    impressions: number;
    ctr: number;
    share: number;
    latestDate: string;
  }>;
  daily: Array<{ date: string; clicks: number; impressions: number; ctr: number }>;
  devices: { mobile: number; desktop: number };
  locales: { ar: number; en: number };
}

function percentage(numerator: number, denominator: number): number {
  return denominator > 0 ? (numerator / denominator) * 100 : 0;
}

export function summarizeFeaturedSlotStats(rows: readonly FeaturedSlotDailyStat[]): FeaturedSlotAnalyticsSummary {
  const totalClicks = rows.reduce((total, row) => total + Math.max(0, row.clicks || 0), 0);
  const totalImpressions = rows.reduce((total, row) => total + Math.max(0, row.impressions || 0), 0);
  const slotMap = new Map<number, { title: string | null; gameSlug: string | null; latestAt: string; latestDate: string; clicks: number; impressions: number }>();
  const gameMap = new Map<string, { submissionId: string; title: string; platform: string; gameSlug: string; slots: Set<number>; clicks: number; impressions: number; latestAt: string; latestDate: string }>();
  const dailyMap = new Map<string, { clicks: number; impressions: number }>();
  const devices = { mobile: 0, desktop: 0 };
  const locales = { ar: 0, en: 0 };

  for (const row of rows) {
    const clicks = Math.max(0, row.clicks || 0);
    const impressions = Math.max(0, row.impressions || 0);
    const rowTimestamp = row.last_event_at || row.stat_date;
    const slot = slotMap.get(row.slot_index) ?? { title: null, gameSlug: null, latestAt: '', latestDate: '', clicks: 0, impressions: 0 };
    if (rowTimestamp >= slot.latestAt) {
      slot.title = row.game_title;
      slot.gameSlug = row.game_slug;
      slot.latestAt = rowTimestamp;
      slot.latestDate = row.stat_date;
    }
    slot.clicks += clicks;
    slot.impressions += impressions;
    slotMap.set(row.slot_index, slot);

    const game = gameMap.get(row.submission_id) ?? {
      submissionId: row.submission_id,
      title: row.game_title,
      platform: row.platform,
      gameSlug: row.game_slug,
      slots: new Set<number>(),
      clicks: 0,
      impressions: 0,
      latestAt: '',
      latestDate: '',
    };
    if (rowTimestamp >= game.latestAt) {
      game.title = row.game_title;
      game.platform = row.platform;
      game.gameSlug = row.game_slug;
      game.latestAt = rowTimestamp;
      game.latestDate = row.stat_date;
    }
    game.slots.add(row.slot_index);
    game.clicks += clicks;
    game.impressions += impressions;
    gameMap.set(row.submission_id, game);

    const daily = dailyMap.get(row.stat_date) ?? { clicks: 0, impressions: 0 };
    daily.clicks += clicks;
    daily.impressions += impressions;
    dailyMap.set(row.stat_date, daily);
    devices[row.device_type] += impressions;
    locales[row.locale] += impressions;
  }

  const slots = [1, 2, 3, 4, 5].map((slotIndex) => {
    const slot = slotMap.get(slotIndex);
    return {
      slotIndex,
      title: slot?.title ?? null,
      gameSlug: slot?.gameSlug ?? null,
      clicks: slot?.clicks ?? 0,
      impressions: slot?.impressions ?? 0,
      ctr: percentage(slot?.clicks ?? 0, slot?.impressions ?? 0),
      share: percentage(slot?.clicks ?? 0, totalClicks),
    };
  });
  const topSlot = slots.filter((slot) => slot.clicks > 0)
    .sort((left, right) => right.clicks - left.clicks || left.slotIndex - right.slotIndex)[0];

  return {
    totalClicks,
    totalImpressions,
    ctr: percentage(totalClicks, totalImpressions),
    topSlot: topSlot ? { slotIndex: topSlot.slotIndex, clicks: topSlot.clicks, share: topSlot.share } : null,
    slots,
    games: [...gameMap.values()].map((game) => ({
      ...game,
      slots: [...game.slots].sort((a, b) => a - b),
      ctr: percentage(game.clicks, game.impressions),
      share: percentage(game.clicks, totalClicks),
    })),
    daily: [...dailyMap.entries()].sort(([left], [right]) => left.localeCompare(right))
      .map(([date, counts]) => ({ date, ...counts, ctr: percentage(counts.clicks, counts.impressions) })),
    devices,
    locales,
  };
}

export function buildFeaturedSlotDailyTrend(
  daily: FeaturedSlotAnalyticsSummary['daily'],
  range: FeaturedSlotStatsRange,
  to: string,
): FeaturedSlotAnalyticsSummary['daily'] {
  const dayCount = range === 'today' ? 1 : range === '7d' ? 7 : 30;
  const byDate = new Map(daily.map((day) => [day.date, day]));
  const lastDate = new Date(`${to}T00:00:00.000Z`);
  return Array.from({ length: dayCount }, (_, index) => {
    const date = new Date(lastDate);
    date.setUTCDate(lastDate.getUTCDate() - (dayCount - index - 1));
    const key = date.toISOString().slice(0, 10);
    return byDate.get(key) ?? { date: key, clicks: 0, impressions: 0, ctr: 0 };
  });
}

export function formatFeaturedSlotPercent(value: number): string {
  return `${(Number.isFinite(value) ? value : 0).toFixed(1)}%`;
}

export function buildFeaturedSlotPitchReport(input: {
  language: FeaturedSlotLocale;
  rangeLabel: string;
  summary: FeaturedSlotAnalyticsSummary;
}): string {
  const { language, rangeLabel, summary } = input;
  const mobileShare = percentage(summary.devices.mobile, summary.totalImpressions);
  const desktopShare = percentage(summary.devices.desktop, summary.totalImpressions);
  if (language === 'ar') {
    const top = summary.topSlot
      ? `الخانة #${summary.topSlot.slotIndex}: ${summary.topSlot.clicks} نقرة (${formatFeaturedSlotPercent(summary.topSlot.share)} من النقرات)`
      : 'لا توجد خانة ذات نقرات بعد';
    return `تقرير ظهور ألعاب المطورين · ${rangeLabel}\nمرات الظهور: ${summary.totalImpressions}\nالنقرات: ${summary.totalClicks}\nمعدل النقر: ${formatFeaturedSlotPercent(summary.ctr)}\nأفضل أداء: ${top}\nالجمهور حسب مرات الظهور: هاتف ${formatFeaturedSlotPercent(mobileShare)} · كمبيوتر ${formatFeaturedSlotPercent(desktopShare)}\nهذه أرقام مجمعة بلا بيانات تعريف شخصية.`;
  }
  const top = summary.topSlot
    ? `Slot #${summary.topSlot.slotIndex}: ${summary.topSlot.clicks} clicks (${formatFeaturedSlotPercent(summary.topSlot.share)} of clicks)`
    : 'No slot clicks recorded yet';
  return `Developer Games Spotlight Report · ${rangeLabel}\nImpressions: ${summary.totalImpressions}\nClicks: ${summary.totalClicks}\nCTR: ${formatFeaturedSlotPercent(summary.ctr)}\nTop performer: ${top}\nAudience by impressions: Mobile ${formatFeaturedSlotPercent(mobileShare)} · Desktop ${formatFeaturedSlotPercent(desktopShare)}\nAggregated metrics only; no personal identifiers are collected.`;
}