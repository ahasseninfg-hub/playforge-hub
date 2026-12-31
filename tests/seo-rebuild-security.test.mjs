import { describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (relativePath) => fs.readFile(path.join(root, relativePath), 'utf8');

describe('SEO rebuild trigger integration contract', () => {
  it('keeps the deploy hook server-only and restricts it to the Vercel integration endpoint', async () => {
    const [api, client] = await Promise.all([
      read('api/game-submission-notify.ts'),
      read('src/services/seoRebuildService.ts'),
    ]);
    expect(api).toContain("env('VERCEL_DEPLOY_HOOK_URL')");
    expect(api).toContain("hookUrl.hostname !== 'api.vercel.com'");
    expect(api).toContain("hookUrl.pathname.startsWith('/v1/integrations/deploy/')");
    expect(api).toContain('const SEO_REBUILD_COOLDOWN_MS = 120_000');
    expect(api).toContain('setTimeout(() => controller.abort(), 6000)');
    expect(client).not.toContain('VERCEL_DEPLOY_HOOK_URL');
  });

  it('fires automatic triggers only after the relevant catalog mutation succeeds', async () => {
    const [dashboard, submissions, developerGames] = await Promise.all([
      read('src/pages/AdminDashboard.tsx'),
      read('src/components/admin/GameSubmissionsAdminPanel.tsx'),
      read('src/components/admin/DeveloperGamesAdminPanel.tsx'),
    ]);
    expect(dashboard.indexOf('await dataProvider.saveManagedGame(')).toBeLessThan(dashboard.indexOf("triggerSeoRebuild({ reason: 'web-game-saved' })"));
    expect(dashboard).toContain("triggerSeoRebuild({ reason: 'web-game-visibility' })");
    expect(dashboard).toContain("triggerSeoRebuild({ reason: 'web-game-deleted' })");
    expect(dashboard).toContain("if (form.catalog === 'web_arcade')");
    expect(submissions).toContain("if (decision === 'approved')");
    expect(submissions).toContain("triggerSeoRebuild({ reason: 'submission-approved' })");
    expect(developerGames).toContain("queueSeoRebuild('developer-game-saved')");
    expect(developerGames).toContain("queueSeoRebuild('developer-game-visibility')");
    expect(dashboard).toContain("triggerSeoRebuild({ reason: 'manual', force: true })");
    expect(dashboard).toContain('(isOwner || canManageSettings)');
  });
});