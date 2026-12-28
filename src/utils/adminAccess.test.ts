import { describe, expect, it } from 'vitest';
import { canViewGameSubmissions, DEFAULT_MODERATOR_PERMISSIONS, hasAdminScope, normalizeAdminScopes, resolveAdminAccess } from './adminAccess';
import { isAdminAuditOwner } from '../services/adminAuditService';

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
    expect(access.scopes.manage_web_games).toBe(true);
    expect(access.scopes.manage_pc_games).toBe(true);
    expect(access.scopes.manage_mobile_games).toBe(true);
  });

  it('gives the configured owner all section scopes and isolates scoped moderators', () => {
    const owner = resolveAdminAccess({ email: 'owner@example.com', configuredOwnerEmail: 'owner@example.com' });
    const pcOnly = resolveAdminAccess({
      email: 'pc@example.com',
      adminRow: { role: 'moderator', permissions: { can_add_games: true, can_edit_games: true } },
      adminScopes: { manage_pc_games: true },
    });
    expect(Object.values(owner.scopes).every(Boolean)).toBe(true);
    expect(hasAdminScope(pcOnly.scopes, 'manage_pc_games')).toBe(true);
    expect(hasAdminScope(pcOnly.scopes, 'manage_web_games')).toBe(false);
  });

  it('maps legacy broad permissions to compatible section scopes only when granular scopes are absent', () => {
    const legacy = normalizeAdminScopes({}, { ...fullPermissions, can_manage_tickets: false });
    expect(legacy.manage_web_games).toBe(true);
    expect(legacy.manage_pc_games).toBe(true);
    expect(legacy.manage_mobile_games).toBe(true);
    expect(legacy.manage_complaints).toBe(false);
    const explicit = normalizeAdminScopes({ manage_pc_games: true }, fullPermissions);
    expect(explicit.manage_pc_games).toBe(true);
    expect(explicit.manage_web_games).toBe(false);
    expect(explicit.manage_game_submissions).toBe(false);
  });

  it('ignores retired Radar scopes without falling back to broad legacy permissions', () => {
    const retiredOnly = normalizeAdminScopes(
      { manage_ai_content: true, manage_radar_bot: true },
      { ...fullPermissions, can_manage_tickets: false },
    );
    expect(Object.values(retiredOnly).every(Boolean)).toBe(false);
    expect(retiredOnly.manage_web_games).toBe(false);
    expect(retiredOnly.manage_complaints).toBe(false);
  });

  it('allows the dedicated submission scope to open the inbox without granting platform review scopes', () => {
    const submissionViewer = resolveAdminAccess({
      email: 'reviewer@example.com',
      adminRow: { role: 'moderator', permissions: {} },
      adminScopes: { manage_game_submissions: true },
    });
    expect(canViewGameSubmissions(submissionViewer)).toBe(true);
    expect(submissionViewer.scopes.manage_web_games).toBe(false);
    expect(submissionViewer.scopes.manage_pc_games).toBe(false);
    expect(submissionViewer.scopes.manage_mobile_games).toBe(false);
  });

  it('grants featured slot management only through its dedicated scope', () => {
    const featuredManager = resolveAdminAccess({
      email: 'featured@example.com',
      adminRow: { role: 'moderator', permissions: {} },
      adminScopes: { manage_featured_games: true },
    });
    const legacyModerator = resolveAdminAccess({
      email: 'legacy-featured@example.com',
      adminRow: { role: 'moderator', permissions: fullPermissions },
    });

    expect(featuredManager.scopes.manage_featured_games).toBe(true);
    expect(featuredManager.scopes.manage_web_games).toBe(false);
    expect(legacyModerator.scopes.manage_featured_games).toBe(false);
  });

  it('grants developer email access only through explicit scope or platform ownership', () => {
    const explicitlyGranted = resolveAdminAccess({
      email: 'outreach@example.com',
      adminRow: { role: 'moderator', permissions: fullPermissions },
      adminScopes: { send_developer_emails: true },
    });
    const legacyModerator = resolveAdminAccess({
      email: 'legacy-outreach@example.com',
      adminRow: { role: 'moderator', permissions: fullPermissions },
    });
    const owner = resolveAdminAccess({ email: 'owner@example.com', configuredOwnerEmail: 'owner@example.com' });

    expect(hasAdminScope(explicitlyGranted.scopes, 'send_developer_emails')).toBe(true);
    expect(hasAdminScope(legacyModerator.scopes, 'send_developer_emails')).toBe(false);
    expect(hasAdminScope(owner.scopes, 'send_developer_emails')).toBe(true);
  });

  it('grants independent Hero placement access only when the dedicated scope is explicit', () => {
    const heroManager = resolveAdminAccess({
      email: 'hero@example.com',
      adminRow: { role: 'moderator', permissions: {} },
      adminScopes: { manage_hero_placements: true },
    });
    const legacyModerator = resolveAdminAccess({
      email: 'legacy-hero@example.com',
      adminRow: { role: 'moderator', permissions: fullPermissions },
    });

    expect(hasAdminScope(heroManager.scopes, 'manage_hero_placements')).toBe(true);
    expect(heroManager.scopes.manage_web_games).toBe(false);
    expect(heroManager.scopes.manage_featured_games).toBe(false);
    expect(hasAdminScope(legacyModerator.scopes, 'manage_hero_placements')).toBe(false);
  });

  it('preserves inbox access for platform moderators and denies it to unrelated scopes', () => {
    const platformModerator = resolveAdminAccess({
      email: 'pc@example.com',
      adminRow: { role: 'moderator', permissions: {} },
      adminScopes: { manage_pc_games: true },
    });
    const unrelatedModerator = resolveAdminAccess({
      email: 'ai@example.com',
      adminRow: { role: 'moderator', permissions: {} },
      adminScopes: { manage_ai_content: true },
    });
    expect(canViewGameSubmissions(platformModerator)).toBe(true);
    expect(canViewGameSubmissions(unrelatedModerator)).toBe(false);
  });

  it('keeps Audit Log access owner-only regardless of moderator scope flags', () => {
    const moderator = resolveAdminAccess({
      email: 'audit@example.com',
      adminRow: { role: 'moderator', permissions: fullPermissions },
      adminScopes: { manage_settings: true, manage_ai_content: true },
    });
    expect(moderator.isOwner).toBe(false);
    expect(isAdminAuditOwner(moderator)).toBe(false);
    expect(moderator.scopes.manage_web_games).toBe(false);
    expect(moderator.scopes.manage_settings).toBe(true);
  });

  it('only treats the primary owner as authorized to read the audit trail', () => {
    expect(isAdminAuditOwner({ isOwner: true })).toBe(true);
    expect(isAdminAuditOwner({ isOwner: false })).toBe(false);
  });
});
