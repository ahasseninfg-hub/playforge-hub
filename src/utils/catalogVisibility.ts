export function isCatalogEntryVisible(
  builtInHidden: boolean | undefined,
  managedHidden: boolean | undefined,
  hasHiddenSlug: boolean,
  hasManagedOverride: boolean,
): boolean {
  if (hasHiddenSlug) return false;
  return hasManagedOverride ? managedHidden !== true : builtInHidden !== true;
}