export function normalizeSupabaseBaseUrl(value: string | undefined): string | undefined {
  if (typeof value !== 'string') return undefined;

  let normalized = value.trim();
  if (normalized.length >= 2 && ((normalized.startsWith('"') && normalized.endsWith('"')) || (normalized.startsWith("'") && normalized.endsWith("'")))) {
    normalized = normalized.slice(1, -1).trim();
  }

  normalized = normalized
    .replace(/\/+$/, '')
    .replace(/(?:\/rest\/v1)+$/i, '')
    .replace(/\/+$/, '');

  return normalized || undefined;
}