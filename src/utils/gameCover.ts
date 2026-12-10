const DEFAULT_COVER_MARKER =
  /(?:^|[\/_-])(?:placeholder|no[-_]?cover|no[-_]?image|default[-_]?cover|fallback[-_]?cover)(?:[._/?#-]|$)/i;

export function isMissingGameCover(cover: unknown): boolean {
  if (typeof cover !== 'string' || !cover.trim()) return true;
  const normalized = cover.trim();
  return DEFAULT_COVER_MARKER.test(normalized) || normalized.includes('playforge-fallback-cover');
}
