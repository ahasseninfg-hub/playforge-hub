import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = process.cwd();
const read = (file: string) => readFileSync(resolve(root, file), 'utf8');

describe('retired challenge surfaces and serverless budget', () => {
  it('removes AI Radar and Daily Guess handlers while keeping eight deployable API functions', () => {
    const apiFiles = readdirSync(resolve(root, 'api'))
      .filter((name) => name.endsWith('.ts') && !name.endsWith('.test.ts') && !name.endsWith('.spec.ts') && !name.startsWith('_'));
    expect(apiFiles).toHaveLength(8);
    expect(apiFiles).not.toContain('ai-radar.ts');
    expect(apiFiles).not.toContain('daily-guess.ts');
    expect(apiFiles).not.toContain('studio-generate.ts');
  });

  it('keeps only the legacy redirects for retired routes, with no crawler metadata routes', () => {
    const vercel = JSON.parse(read('vercel.json')) as {
      redirects: Array<{ source: string; destination: string; statusCode: number }>;
      rewrites: Array<{ source: string; destination: string }>;
    };
    expect(vercel.redirects).toContainEqual({ source: '/daily-guess', destination: '/daily-trivia', statusCode: 301 });
    expect(vercel.redirects).toContainEqual({ source: '/pc-deals', destination: '/free-games', statusCode: 301 });
    expect(vercel.redirects).toContainEqual({ source: '/steam-updates', destination: '/free-games', statusCode: 301 });
    expect(vercel.redirects).toContainEqual({ source: '/weekly-jam', destination: '/web-arcade', statusCode: 301 });
    expect(vercel.redirects).toContainEqual({ source: '/weekly-jam/:path*', destination: '/web-arcade', statusCode: 301 });
    expect(vercel.redirects).toContainEqual({ source: '/studio', destination: '/submit-game', statusCode: 301 });
    expect(vercel.redirects).toContainEqual({ source: '/community', destination: '/developer-games', statusCode: 301 });
    expect(vercel.rewrites.some((rule) => ['/daily-guess', '/weekly-jam'].includes(rule.source))).toBe(false);
    expect(read('api/og-meta.ts')).not.toMatch(/daily-guess|weekly-jam|\/studio/i);
  });

  it('keeps the Free Games route canonical and redirects the retired page aliases', () => {
    const app = read('src/App.tsx');
    expect(app).toContain('path="/pc-deals" element={<Navigate to="/free-games" replace />');
    expect(app).toContain('path="/steam-updates" element={<Navigate to="/free-games" replace />');
    expect(read('src/i18n/ar.ts')).toContain("freeGames: 'ألعاب مجانية'");
    expect(read('src/components/HeroShowcase.tsx')).toContain("'ألعاب مجانية' : 'Free Games'");
    expect(read('public/sitemap.xml')).toContain('https://www.playforgehub.me/free-games');
    expect(read('public/sitemap.xml')).not.toMatch(/pc-deals|steam-updates/);
  });

  it('bypasses the service worker for every API request', () => {
    const serviceWorker = read('public/sw.js');
    expect(serviceWorker).toContain("url.pathname.startsWith('/api/')");
    expect(serviceWorker).not.toContain('READ_ONLY_FEEDS');
    expect(serviceWorker).not.toContain('feedNetworkFirst');
    expect(serviceWorker).toContain("const STATIC_CACHE = 'playforge-static-v5'");
    expect(serviceWorker).toContain("const RUNTIME_CACHE = 'playforge-runtime-v5'");
  });

  it('removes retired page bundles and preserves the safe community player and homepage spotlight', () => {
    expect(() => read('src/pages/CreateGamePage.tsx')).toThrow();
    expect(() => read('src/pages/CommunityArcadePage.tsx')).toThrow();
    expect(() => read('api/studio-generate.ts')).toThrow();
    expect(read('src/App.tsx')).toContain('path="/community" element={<Navigate to="/developer-games"');
    expect(read('src/App.tsx')).toContain('path="/studio" element={<Navigate to="/submit-game"');
    expect(read('src/App.tsx')).toContain('RETIRED_DAILY_ARCADE_ROUTES');
    expect(read('src/components/SandboxedGamePlayer.tsx')).toContain('sandbox="allow-scripts"');
    expect(read('src/pages/ExplorePage.tsx')).toContain('<FeaturedDeveloperGamesSection />');
    expect(read('src/pages/ExplorePage.tsx')).not.toContain('DailyArcadeShowcase');
  });

  it('removes retired challenge navigation, translations, and sitemap entries while preserving Trivia', () => {
    const app = read('src/App.tsx');
    expect(app).toContain('path="/daily-guess" element={<Navigate to="/daily-trivia"');
    expect(app).toContain('path="/weekly-jam" element={<Navigate to="/web-arcade"');
    expect(read('src/components/Navbar.tsx')).not.toMatch(/daily-guess|weekly-jam|Daily Guess|Weekly Jam/i);
    expect(read('src/pages/AdminDashboard.tsx')).not.toMatch(/weekly-jam|Weekly Jam/i);
    expect(read('src/i18n/ar.ts')).not.toMatch(/dailyGuess|weeklyJam|خمّن اللعبة اليومية|تحدي الألعاب الأسبوعي/);
    expect(read('src/i18n/en.ts')).not.toMatch(/dailyGuess|weeklyJam|Guess the Daily Game|Weekly Jam/);
    const sitemap = read('public/sitemap.xml');
    expect(sitemap).toContain('/daily-trivia');
    expect(sitemap).not.toMatch(/daily-guess|weekly-jam/i);
  });

});