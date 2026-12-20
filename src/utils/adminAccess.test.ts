import { describe, expect, it } from 'vitest';
import { DEFAULT_MODERATOR_PERMISSIONS, resolveAdminAccess } from './adminAccess';

const fullPermissions = {
  can_add_games: true,
  can_edit_games: true,
  can_delete_games: true,
  can_manage_settings: true,
  can_manage_tickets: true,
};

describe('resolveAdminAccess', () => {
  it('defaults new moderators to game creation and editing only', () => {
    expect(DEFAULT_MODERATOR_PERMISSIONS).toEqual({
      can_add_games: true,
      can_edit_games: true,
      can_delete_games: false,
      can_manage_settings: false,
      can_manage_tickets: false,
    });
  });
  it('lets the configured support address use only the inbox without an admin row', () => {
    const access = resolveAdminAccess({
      email: 'SUPPORT@example.com',
      supportEmail: 'support@example.com',
    });

    expect(access.authorized).toBe(true);
    expect(access.isSupportInbox).toBe(true);
    expect(access.isOwner).toBe(false);
    expect(access.isModerator).toBe(false);
    expect(access.permissions).toEqual({
      can_add_games: false,
      can_edit_games: false,
      can_delete_games: false,
      can_manage_settings: false,
      can_manage_tickets: false,
    });
  });

  it('does not expose inbox access to a full-control moderator', () => {
    const access = resolveAdminAccess({
      email: 'moderator@example.com',
      supportEmail: 'support@example.com',
      adminRow: { role: 'moderator', permissions: fullPermissions },
    });

    expect(access.authorized).toBe(true);
    expect(access.permissions).toEqual(fullPermissions);
    expect(access.isSupportInbox).toBe(false);
  });

  it('uses the transferred owner email instead of a stale environment owner', () => {
    const oldOwner = resolveAdminAccess({
      email: 'old@example.com',
      configuredOwnerEmail: 'new@example.com',
      environmentOwnerEmail: 'old@example.com',
      adminRow: { role: 'moderator', permissions: {} },
    });
    const newOwner = resolveAdminAccess({
      email: 'new@example.com',
      configuredOwnerEmail: 'new@example.com',
      environmentOwnerEmail: 'old@example.com',
    });

    expect(oldOwner.isOwner).toBe(false);
    expect(oldOwner.permissions.can_manage_settings).toBe(false);
    expect(newOwner.isOwner).toBe(true);
    expect(newOwner.permissions).toEqual(fullPermissions);
  });

  it('preserves legacy full admin access when existing rows lack a permissions column', () => {
    const access = resolveAdminAccess({
      email: 'legacy@example.com',
      adminRow: { role: 'moderator' },
    });
    expect(access.permissions).toEqual(fullPermissions);
  });
});
