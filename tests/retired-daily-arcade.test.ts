import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RETIRED_DAILY_ARCADE_PATHS } from '../src/utils/retiredDailyArcadeRoutes';

const vercel = JSON.parse(readFileSync('vercel.json', 'utf8')) as {
  redirects: Array<{ source: string; destination: string; statusCode: number }>;
};

describe('retired Featured Daily Arcade games', () => {
  it('permanently redirects every former game URL to Browser Arcade at the edge', () => {
    for (const path of RETIRED_DAILY_ARCADE_PATHS) {
      expect(vercel.redirects).toContainEqual({ source: path, destination: '/web-arcade', statusCode: 301 });
    }
  });

  it('uses the developer-game showcase on the homepage and no longer imports the daily-game banner', () => {
    const explore = readFileSync('src/pages/ExplorePage.tsx', 'utf8');
    expect(explore).toContain('<FeaturedDeveloperGamesSection />');
    expect(explore).not.toContain('DailyChallengesHomeCard');
    expect(explore).not.toContain('DailyArcadeShowcase');
    expect(readFileSync('scripts/generate-sitemap.mjs', 'utf8')).not.toContain("'forge-prism'");
  });
});