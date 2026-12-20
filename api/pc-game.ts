interface PcGameRequest {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
}

interface PcGameResponse {
  setHeader(name: string, value: string): void;
  status(code: number): PcGameResponse;
  json(body: unknown): void;
}

type UnknownRecord = Record<string, unknown>;
const CACHE_CONTROL = 'public, s-maxage=21600, stale-while-revalidate=86400';

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
}

function httpsUrl(value: unknown): string {
  const raw = text(value);
  if (!raw) return '';
  try {
    const url = new URL(raw);
    if (url.protocol === 'http:') url.protocol = 'https:';
    return url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
}

function mapRequirements(value: unknown): Record<string, string> {
  if (!isRecord(value)) return {};
  const fields = ['os', 'processor', 'memory', 'graphics', 'storage'] as const;
  const mapped: Record<string, string> = {};
  for (const field of fields) {
    const content = text(value[field]);
    if (content) mapped[field === 'processor' ? 'cpu' : field === 'memory' ? 'ram' : field === 'graphics' ? 'gpu' : field] = content;
  }
  return mapped;
}

function getNumericId(request: PcGameRequest): string | null {
  const raw = request.query?.id;
  if (typeof raw !== 'string' || !/^\d{1,10}$/.test(raw)) return null;
  const numeric = Number(raw);
  return Number.isSafeInteger(numeric) && numeric > 0 ? String(numeric) : null;
}

export default async function handler(request: PcGameRequest, response: PcGameResponse): Promise<void> {
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    response.setHeader('Cache-Control', 'no-store');
    response.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
    return;
  }

  const id = getNumericId(request);
  if (!id) {
    response.setHeader('Cache-Control', 'no-store');
    response.status(400).json({ error: 'INVALID_GAME_ID' });
    return;
  }

  try {
    const upstream = await fetch(`https://www.freetogame.com/api/game?id=${encodeURIComponent(id)}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    });
    if (upstream.status === 404) {
      response.setHeader('Cache-Control', 'no-store');
      response.status(404).json({ error: 'GAME_NOT_FOUND' });
      return;
    }
    if (!upstream.ok) throw new Error('FreeToGame returned an unsuccessful response.');

    let value: unknown;
    try {
      value = await upstream.json();
    } catch {
      throw new Error('FreeToGame returned invalid JSON.');
    }
    if (!isRecord(value) || String(value.id) !== id || !text(value.title)) {
      response.setHeader('Cache-Control', 'no-store');
      response.status(502).json({ error: 'INVALID_UPSTREAM_DATA' });
      return;
    }

    const screenshots = Array.isArray(value.screenshots)
      ? value.screenshots.flatMap((item) => isRecord(item) ? [httpsUrl(item.image)] : []).filter(Boolean)
      : [];
    response.setHeader('Cache-Control', CACHE_CONTROL);
    response.status(200).json({
      id,
      title: text(value.title),
      description: text(value.description),
      genre: text(value.genre),
      publisher: text(value.publisher),
      developer: text(value.developer),
      releaseDate: text(value.release_date),
      image: httpsUrl(value.thumbnail),
      gameUrl: httpsUrl(value.game_url),
      minimumRequirements: mapRequirements(value.minimum_system_requirements),
      screenshots,
    });
  } catch {
    response.setHeader('Cache-Control', 'no-store');
    response.status(502).json({ error: 'PC_GAME_UNAVAILABLE' });
  }
}