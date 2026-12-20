import type { AdminAccess, AdminPermissionKey, AdminPermissions } from '../types';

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

export function resolveAdminAccess(input: {
  email: string;
  configuredOwnerEmail?: string | null;
  environmentOwnerEmail?: string | null;
  supportEmail?: string | null;
  adminRow?: { role?: string | null; permissions?: unknown } | null;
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
  return {
    email,
    ownerEmail: configuredOwner || (isOwner ? email : ''),
    isOwner,
    isModerator,
    isSupportInbox,
    authorized: isOwner || isModerator || isSupportInbox,
    permissions: isOwner
      ? FULL_PERMISSIONS
      : input.adminRow
        ? normalizeAdminPermissions(input.adminRow.permissions, input.adminRow.permissions == null)
        : NO_PERMISSIONS,
  };
}
