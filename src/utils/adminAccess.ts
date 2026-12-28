import { ADMIN_SCOPE_KEYS, type AdminAccess, type AdminPermissionKey, type AdminPermissions, type AdminScopeKey, type AdminScopes } from '../types';

const NO_PERMISSIONS: AdminPermissions = {
  can_add_games: false,
  can_edit_games: false,
  can_delete_games: false,
  can_manage_settings: false,
  can_manage_tickets: false,
};

const FULL_PERMISSIONS: AdminPermissions = {
  can_add_games: true,
  can_edit_games: true,
  can_delete_games: true,
  can_manage_settings: true,
  can_manage_tickets: true,
};

const EMPTY_SCOPES = Object.fromEntries(ADMIN_SCOPE_KEYS.map((key) => [key, false])) as AdminScopes;
const FULL_SCOPES = Object.fromEntries(ADMIN_SCOPE_KEYS.map((key) => [key, true])) as AdminScopes;

export const DEFAULT_MODERATOR_PERMISSIONS: AdminPermissions = {
  can_add_games: true,
  can_edit_games: true,
  can_delete_games: false,
  can_manage_settings: false,
  can_manage_tickets: false,
};

export function normalizeAdminPermissions(value: unknown, legacy = false): AdminPermissions {
  const permissions =
    value && typeof value === 'object' ? (value as Partial<AdminPermissions>) : {};
  const permissionValue = (key: AdminPermissionKey) =>
    typeof permissions[key] === 'boolean' ? permissions[key] : legacy;
  return {
    can_add_games: permissionValue('can_add_games'),
    can_edit_games: permissionValue('can_edit_games'),
    can_delete_games: permissionValue('can_delete_games'),
    can_manage_settings: permissionValue('can_manage_settings'),
    can_manage_tickets: permissionValue('can_manage_tickets'),
  };
}

export function legacyAdminScopes(permissions: AdminPermissions): AdminScopes {
  const canManageGames = permissions.can_add_games || permissions.can_edit_games || permissions.can_delete_games;
  return {
    manage_web_games: canManageGames,
    manage_pc_games: canManageGames,
    manage_mobile_games: canManageGames,
    manage_game_submissions: false,
    manage_featured_games: false,
    manage_hero_placements: false,
    send_developer_emails: false,
    manage_complaints: permissions.can_manage_tickets,
    manage_announcements: permissions.can_manage_settings,
    manage_settings: permissions.can_manage_settings,
  };
}

export function normalizeAdminScopes(value: unknown, legacyPermissions: AdminPermissions): AdminScopes {
  const candidate = value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
  const hasSavedScopes = ADMIN_SCOPE_KEYS.some((key) => typeof candidate[key] === 'boolean')
    || ['manage_ai_content', 'manage_radar_bot'].some((key) => typeof candidate[key] === 'boolean');
  if (!hasSavedScopes) return legacyAdminScopes(legacyPermissions);
  return Object.fromEntries(ADMIN_SCOPE_KEYS.map((key) => [key, candidate[key] === true])) as AdminScopes;
}

export function hasAdminScope(scopes: AdminScopes | undefined, scope: AdminScopeKey): boolean {
  return scopes?.[scope] === true;
}

export function canViewGameSubmissions(access: Pick<AdminAccess, 'isOwner' | 'scopes'> | null | undefined): boolean {
  return Boolean(access && (
    access.isOwner
    || access.scopes.manage_game_submissions
    || access.scopes.manage_web_games
    || access.scopes.manage_pc_games
    || access.scopes.manage_mobile_games
  ));
}

export function resolveAdminAccess(input: {
  email: string;
  configuredOwnerEmail?: string | null;
  environmentOwnerEmail?: string | null;
  supportEmail?: string | null;
  adminRow?: { role?: string | null; permissions?: unknown } | null;
  adminScopes?: unknown;
}): AdminAccess {
  const email = input.email.trim().toLowerCase();
  const configuredOwner =
    input.configuredOwnerEmail?.trim().toLowerCase() ||
    input.environmentOwnerEmail?.trim().toLowerCase() ||
    '';
  const isOwner = configuredOwner
    ? email === configuredOwner
    : input.adminRow?.role === 'owner';
  const isModerator = Boolean(input.adminRow && !isOwner);
  const isSupportInbox = email !== '' && email === input.supportEmail?.trim().toLowerCase();
  const permissions = isOwner
    ? FULL_PERMISSIONS
    : input.adminRow
      ? normalizeAdminPermissions(input.adminRow.permissions, input.adminRow.permissions == null)
      : NO_PERMISSIONS;
  return {
    email,
    ownerEmail: configuredOwner || (isOwner ? email : ''),
    isOwner,
    isModerator,
    isSupportInbox,
    authorized: isOwner || isModerator || isSupportInbox,
    permissions,
    scopes: isOwner
      ? FULL_SCOPES
      : input.adminRow
        ? normalizeAdminScopes(input.adminScopes, permissions)
        : EMPTY_SCOPES,
  };
}
