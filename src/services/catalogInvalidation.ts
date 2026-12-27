import { clearCatalogCaches } from './catalogService';
import { clearMobileGameCatalogCache } from './mobileGameService';

export const CATALOG_UPDATED_EVENT = 'playforge:catalog-updated';

export function clearLiveCatalogCaches(): void {
  clearCatalogCaches();
  clearMobileGameCatalogCache();
}

export function notifyCatalogUpdated(): void {
  clearLiveCatalogCaches();
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(CATALOG_UPDATED_EVENT));
}