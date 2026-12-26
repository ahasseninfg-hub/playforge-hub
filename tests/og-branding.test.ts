import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = process.cwd();
const read = (path: string) => readFileSync(resolve(root, path), 'utf8');

describe('PlayForge Hub social and fallback image branding', () => {
  it('keeps the overwritten OG PNG at the required dimensions', () => {
    const png = readFileSync(resolve(root, 'public/og-playforge.png'));
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(png.readUInt32BE(16)).toBe(1200);
    expect(png.readUInt32BE(20)).toBe(630);
  });

  it('uses the versioned image and complete social metadata on the homepage', () => {
    const html = read('index.html');
    expect(html).toContain('https://www.playforgehub.me/og-playforge.png?v=2');
    expect(html).toContain('property="og:image:width" content="1200"');
    expect(html).toContain('property="og:image:height" content="630"');
    expect(html).toContain('property="og:image:type" content="image/png"');
    expect(html).toContain('property="og:image:alt"');
    expect(html).toContain('name="twitter:card" content="summary_large_image"');
    expect(html).toContain('Indie Developer Games · Web Arcade');
    expect(read('scripts/generate-og-image.ps1')).toContain('FREE GAMES $separator MOBILE & PC $separator SUBMIT YOUR GAME');
  });

  it('removes retired studio/challenge branding from default metadata and manifest descriptions', () => {
    const metadata = [
      read('index.html'),
      read('api/og-meta.ts'),
      read('src/utils/seo.ts'),
      read('public/manifest.webmanifest'),
      read('public/site.webmanifest'),
    ].join('\n');
    expect(metadata).not.toMatch(/AI GAME STUDIO|DAILY CHALLENGES|AI Radar|Bot Radar|AI-powered HTML5 game studio/i);
    expect(read('api/og-meta.ts')).toContain('og-playforge.png?v=2');
    expect(read('src/utils/seo.ts')).toContain('og-playforge.png?v=2');
    expect(read('public/sw.js')).toContain("'/og-playforge.png?v=2'");
    expect(read('public/sw.js')).toContain("playforge-static-v4");
  });

  it('updates all existing PC, Web, and Mobile catalog fallback image references', () => {
    const catalogText = [
      read('public/data/pc-games.json'),
      read('public/data/web-games.json'),
      read('public/data/mobile-games.json'),
    ].join('\n');
    expect(catalogText).not.toContain('https://www.playforgehub.me/og-playforge.png"');
    expect(catalogText).toContain('https://www.playforgehub.me/og-playforge.png?v=2');
  });

  it('preserves the source generator content and logo input', () => {
    const generator = read('scripts/generate-og-image.ps1');
    expect(generator).toContain('PlayForge Hub');
    expect(generator).toContain('Indie Developer Games $separator Web Arcade');
    expect(generator).toContain('FREE GAMES $separator MOBILE & PC $separator SUBMIT YOUR GAME');
    expect(generator).toContain('$separator = [char]0x00B7');
    expect(generator).toContain('public\\logo.png');
    expect(generator).not.toMatch(/DAILY CHALLENGES|AI GAME STUDIO/i);
  });
});