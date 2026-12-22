import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = process.cwd();
const read = (file: string) => readFileSync(resolve(root, file), 'utf8');

describe('retired challenge surfaces and serverless budget', () => {
  it('removes the Daily Guess handler and keeps nine deployable API functions', () => {
    const apiFiles = readdirSync(resolve(root, 'api'))
      .filter((name) => name.endsWith('.ts') && !name.endsWith('.test.ts') && !name.endsWith('.spec.ts') && !name.startsWith('_'));
    expect(apiFiles).toHaveLength(9);
    expect(apiFiles).not.toContain('daily-guess.ts');
  });

  it('keeps only the legacy redirects for retired routes, with no crawler metadata routes', () => {
    const vercel = JSON.parse(read('vercel.json')) as {
      redirects: Array<{ source: string; destination: string; statusCode: number }>;
      rewrites: Array<{ source: string; destination: string }>;
    };
    expect(vercel.redirects).toContainEqual({ source: '/daily-guess', destination: '/daily-trivia', statusCode: 301 });
    expect(vercel.redirects).toContainEqual({ source: '/weekly-jam', destination: '/web-arcade', statusCode: 301 });
    expect(vercel.redirects).toContainEqual({ source: '/weekly-jam/:path*', destination: '/web-arcade', statusCode: 301 });
    expect(vercel.rewrites.some((rule) => ['/daily-guess', '/weekly-jam'].includes(rule.source))).toBe(false);
    expect(read('api/og-meta.ts')).not.toMatch(/daily-guess|weekly-jam/i);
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

  it('repairs Studio quota tables without destructive SQL or weakening credit enforcement', () => {
    const sql = read('supabase/migrations/ensure_studio_quota_table.sql');
    expect(sql).toContain('create table if not exists public.user_studio_quotas');
    expect(sql).toContain('using (auth.uid() = user_id)');
    expect(sql).toContain('to_regclass(\'public.studio_credit_rewards\')');
    expect(sql).toContain('current_max := p_max + earned_bonus');
    expect(sql).toContain('grant execute on function public.consume_studio_quota(uuid, integer) to service_role');
    expect(sql).not.toMatch(/drop\s+table/i);
  });
});