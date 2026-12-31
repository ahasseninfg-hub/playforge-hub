import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

describe('crawl and canonical controls', () => {
  it('blocks only parameterized Developer Rights URLs and keeps the sitemap directive', () => {
    const robots = read('public/robots.txt');
    expect(robots).toContain('Allow: /');
    expect(robots).toContain('Disallow: /developer-rights?*');
    expect(robots).toContain('Disallow: /promote?*');
    expect(robots).not.toMatch(/^Disallow:\s*\/developer-rights\s*$/m);
    expect(robots).toContain('Sitemap: https://www.playforgehub.me/sitemap.xml');
  });

  it('does not ship a homepage canonical or og:url in the SPA shell', () => {
    const index = read('index.html');
    expect(index).not.toMatch(/<link\s+rel=["']canonical["']/i);
    expect(index).not.toMatch(/<meta\s+property=["']og:url["']/i);
  });

  it('keeps source and built sitemaps canonical, query-free, and aligned with route prefixes', () => {
    const sitemapPaths = ['public/sitemap.xml', ...(existsSync(resolve(process.cwd(), 'dist/sitemap.xml')) ? ['dist/sitemap.xml'] : [])];
    for (const path of sitemapPaths) {
      const sitemap = read(path);
      const locs = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1]);
      expect(locs.length).toBeGreaterThan(0);
      expect(locs.every((url) => url.startsWith('https://www.playforgehub.me/'))).toBe(true);
      expect(locs.some((url) => /[?#]/.test(url))).toBe(false);
      expect(locs.some((url) => /\/developer-rights\?/i.test(url))).toBe(false);
      expect(locs).toContain('https://www.playforgehub.me/pc-game/until-you-fall');
      expect(locs.every((url) => !url.includes('/pc-games/'))).toBe(true);
      expect(locs.every((url) => !url.includes('/mobile-game/'))).toBe(true);
    }
  });
});