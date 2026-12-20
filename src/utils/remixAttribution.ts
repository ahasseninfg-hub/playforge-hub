export interface RemixSourceMetadata {
  slug: string;
  title: string;
  author: string;
}

export interface RemixAttribution {
  remixed_from_slug: string;
  remixed_from_title: string;
  remixed_from_author: string;
}

export function serializeRemixAttribution(
  source: RemixSourceMetadata | null | undefined,
  newGameSlug: string
): RemixAttribution | null {
  if (!source) return null;
  const sourceSlug = source.slug.trim();
  const targetSlug = newGameSlug.trim();
  if (
    !sourceSlug ||
    sourceSlug.length > 120 ||
    !/^[a-z0-9][a-z0-9-]*$/i.test(sourceSlug) ||
    !targetSlug ||
    sourceSlug.toLowerCase() === targetSlug.toLowerCase()
  ) {
    return null;
  }

  return {
    remixed_from_slug: sourceSlug,
    remixed_from_title: source.title.trim().slice(0, 120),
    remixed_from_author: source.author.trim().slice(0, 80),
  };
}