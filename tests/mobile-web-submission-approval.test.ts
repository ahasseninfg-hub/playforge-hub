import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { validateMobileGameLinks } from '../src/utils/mobileGameAdmin';

const mobileMigration = readFileSync(new URL('../supabase/migrations/add_mobile_games_admin_support.sql', import.meta.url), 'utf8');
const allowlistMigration = readFileSync(new URL('../supabase/migrations/allow_itchio_mobile_web_games.sql', import.meta.url), 'utf8');

describe('mobile web game submission approval', () => {
  it('accepts the official itch.io game page used by the BeamRun submission', () => {
    expect(validateMobileGameLinks(
      { webPlay: 'https://codergenius72.itch.io/beamrun' },
      ['mobile_web'],
      'mobile_web',
    )).toBeNull();
    expect(mobileMigration).toContain("'itch.io'");
    expect(allowlistMigration).toContain("'itch.io'");
    expect(allowlistMigration).toContain('security definer');
    expect(allowlistMigration).toContain("set search_path = public, pg_temp");
    expect(allowlistMigration).toContain("mobile_link.value ~* '(iframe|embed)'");
    expect(allowlistMigration).toContain("mobile_payload -> 'platforms' @> '[\"mobile_web\"]'::jsonb");
    expect(allowlistMigration).toContain('public.has_admin_permission(permission_key)');
    expect(allowlistMigration).toContain('grant execute on function public.save_managed_game(jsonb, text) to authenticated');
    expect(allowlistMigration).toContain("notify pgrst, 'reload schema';");
    expect(allowlistMigration).not.toMatch(/\bdrop\s+(table|column)\b/i);
  });
});