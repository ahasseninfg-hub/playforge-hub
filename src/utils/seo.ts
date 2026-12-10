export const CANONICAL_ORIGIN = 'https://www.playforgehub.me';
export const DEFAULT_SEO_TITLE = 'PlayForge Hub | ألعاب متصفح مجانية وألعاب HTML5';
export const DEFAULT_SEO_DESCRIPTION =
  'العب ألعاب المتصفح المجانية فورًا مع PlayForge Hub. اكتشف ألعاب HTML5 ومجتمع صُنّاع الألعاب — Play free browser games and discover community-created games.';
export const DEFAULT_SEO_IMAGE = `${CANONICAL_ORIGIN}/logo.png?v=20261210`;

export interface PageMetadata {
  path: string;
  title: string;
  description: string;
  image?: string;
}

export function getCanonicalUrl(path: string): string {
  const pathname = `/${path.split(/[?#]/, 1)[0].replace(/^\/+/, '')}`;
  return new URL(pathname, `${CANONICAL_ORIGIN}/`).href;
}

function setMeta(attribute: 'name' | 'property', key: string, content: string): void {
  let element = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attribute, key);
    document.head.append(element);
  }
  element.content = content;
}

export function updatePageMetadata({ path, title, description, image }: PageMetadata): void {
  const canonicalUrl = getCanonicalUrl(path);
  const imageUrl = new URL(image || DEFAULT_SEO_IMAGE, `${CANONICAL_ORIGIN}/`).href;

  document.title = title;

  let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.rel = 'canonical';
    document.head.append(canonical);
  }
  canonical.href = canonicalUrl;

  setMeta('name', 'robots', 'index, follow');
  setMeta('name', 'description', description);
  setMeta('property', 'og:title', title);
  setMeta('property', 'og:description', description);
  setMeta('property', 'og:image', imageUrl);
  setMeta('property', 'og:url', canonicalUrl);
  setMeta('name', 'twitter:title', title);
  setMeta('name', 'twitter:description', description);
  setMeta('name', 'twitter:image', imageUrl);
}
