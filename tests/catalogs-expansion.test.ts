import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { PcCatalogEntry, WebCatalogEntry } from '../src/types/catalogs';
import type { MobileGame } from '../src/types/mobileGame';
import { filterCatalogItems, paginateCatalogItems } from '../src/utils/catalogFiltering';
import { mobileGameToManagedGame } from '../src/utils/mobileGameAdmin';

const pcCatalog = JSON.parse(readFileSync(new URL('../public/data/pc-games.json', import.meta.url), 'utf8')) as PcCatalogEntry[];
const webCatalog = JSON.parse(readFileSync(new URL('../public/data/web-games.json', import.meta.url), 'utf8')) as Array<WebCatalogEntry & { controls_json?: unknown; difficulty?: string; playtime_label?: string }>;
const mobileCatalog = JSON.parse(readFileSync(new URL('../public/data/mobile-games.json', import.meta.url), 'utf8')) as MobileGame[];
const mobileMigration = readFileSync(new URL('../supabase/migrations/add_mobile_games_admin_support.sql', import.meta.url), 'utf8');

function uniqueIdsAndSlugs<T extends { id: string; slug: string }>(entries: readonly T[], label: string) {
  expect(new Set(entries.map((entry) => entry.id)).size, `${label} IDs`).toBe(entries.length);
  expect(new Set(entries.map((entry) => entry.slug)).size, `${label} slugs`).toBe(entries.length);
}

function safeHttps(value: string) {
  expect(value).toMatch(/^https:\/\//);
  expect(value).not.toMatch(/javascript:|data:|<\/?iframe|iframe|\/embed(?:\/|$)/i);
  expect(new URL(value).username).toBe('');
  expect(new URL(value).password).toBe('');
}

describe('lazy catalog datasets', () => {
  it('ships 500+ PC, 100+ Web, and 100+ Mobile games with unique stable identities', () => {
    expect(pcCatalog.length).toBeGreaterThanOrEqual(500);
    expect(webCatalog.length).toBeGreaterThanOrEqual(100);
    expect(mobileCatalog.length).toBeGreaterThanOrEqual(100);
    uniqueIdsAndSlugs(pcCatalog, 'PC');
    uniqueIdsAndSlugs(webCatalog, 'Web');
    uniqueIdsAndSlugs(mobileCatalog, 'Mobile');
  });

  it('keeps every PC and Web destination direct HTTPS and never enables iframe playback', () => {
    for (const game of pcCatalog) {
      expect(game.title_en.trim()).not.toBe('');
      expect(game.title_ar.trim()).not.toBe('');
      expect(game.summary_en.trim()).not.toBe('');
      expect(game.summary_ar.trim()).not.toBe('');
      safeHttps(game.officialUrl);
      safeHttps(game.coverUrl);
      expect(new URL(game.officialUrl).hostname).toBe('store.steampowered.com');
      expect(new URL(game.officialUrl).pathname).toMatch(/^\/app\/\d+\/?$/);
      expect(['free', 'freemium', 'paid']).toContain(game.pricing);
    }
    for (const game of webCatalog) {
      expect(game.summary_en.trim()).not.toBe('');
      expect(game.summary_ar.trim()).not.toBe('');
      safeHttps(game.external_url);
      safeHttps(game.cover_url);
      expect(game.allow_iframe).toBe(false);
      expect(game.playMode).toBe('external');
    }
  });

  it('does not ship synthetic gameplay details on imported FreeToGame entries', () => {
    const importedGames = webCatalog.filter((game) => game.id.startsWith('web-freetogame-'));
    expect(importedGames.length).toBeGreaterThan(0);
    for (const game of importedGames) {
      expect(game.controls_json).toBeUndefined();
      expect(game.difficulty).toBeUndefined();
      expect(game.playtime_label).toBeUndefined();
    }
  });

  it('keeps Mobile games out of PC and Web sets and validates store destinations', () => {
    const pcIds = new Set(pcCatalog.map((game) => game.id));
    const webIds = new Set(webCatalog.map((game) => game.id));
    for (const game of mobileCatalog) {
      expect(pcIds.has(game.id)).toBe(false);
      expect(webIds.has(game.id)).toBe(false);
      expect(mobileGameToManagedGame(game).catalog).toBe('mobile_official');
      expect(game.summary_en.trim()).not.toBe('');
      expect(game.summary_ar.trim()).not.toBe('');
      safeHttps(game.coverUrl);
      const links = Object.entries(game.officialLinks).filter((entry): entry is [string, string] => Boolean(entry[1]));
      expect(links.length).toBeGreaterThan(0);
      for (const [platform, link] of links) {
        safeHttps(link);
        const url = new URL(link);
        if (platform === 'googlePlay') expect(url.hostname).toBe('play.google.com');
        if (platform === 'appStore') expect(url.hostname).toBe('apps.apple.com');
      }
    }
  });

  it('filters large PC and Web lists and paginates without loading duplicate rows', () => {
    const firstPc = pcCatalog[0];
    const pcMatches = filterCatalogItems(pcCatalog, { query: firstPc.title_en, platform: 'Steam', sort: 'title' }, (game) => ({
      title: game.title_en, titleAr: game.title_ar, summary: game.summary_en, summaryAr: game.summary_ar,
      genre: game.genre, tags: game.tags, platform: 'Steam', pricing: game.pricing, rating: game.rating,
      publisher: game.publisher, developer: game.developer, releaseDate: game.releaseYear,
    }));
    expect(pcMatches.some((game) => game.slug === firstPc.slug)).toBe(true);
    const pcPage = paginateCatalogItems(pcCatalog, 2, 24);
    expect(pcPage.items).toHaveLength(24);
    expect(pcPage.total).toBe(pcCatalog.length);
    expect(pcPage.items.some((game) => game.slug === pcCatalog[0].slug)).toBe(false);

    const firstWeb = webCatalog[0];
    const webMatches = filterCatalogItems(webCatalog, { genre: firstWeb.genre, platform: 'Web', query: firstWeb.title_en }, (game) => ({
      title: game.title_en, titleAr: game.title_ar, summary: game.summary_en, summaryAr: game.summary_ar,
      genre: game.genre, tags: game.tags, platform: 'Web', rating: game.rating, featured: game.featured,
    }));
    expect(webMatches.some((game) => game.slug === firstWeb.slug)).toBe(true);
    expect(paginateCatalogItems(webCatalog, 99, 24).page).toBe(Math.ceil(webCatalog.length / 24));
  });

  it('keeps Mobile writes on the existing game permission-gated RPC and validates direct links server-side', () => {
    expect(mobileMigration).toContain("p_game ->> 'catalog' is distinct from 'mobile_official'");
    expect(mobileMigration).toContain("public.has_admin_permission(permission_key)");
    expect(mobileMigration).toContain("mobile_link.value !~ '^https://");
    expect(mobileMigration).toContain("mobile_link.value ~* '(iframe|embed)'");
    expect(mobileMigration).toContain("mobile_host <> 'play.google.com'");
    expect(mobileMigration).toContain("mobile_host <> 'apps.apple.com'");
    expect(mobileMigration).toContain("grant execute on function public.save_managed_game(jsonb, text) to authenticated");
  });
});