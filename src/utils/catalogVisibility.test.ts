import { describe, expect, it } from 'vitest';
import { isCatalogEntryVisible } from './catalogVisibility';

describe('catalog visibility overrides', () => {
  it('lets a visible database override restore a hidden built-in item', () => {
    expect(isCatalogEntryVisible(true, false, false, true)).toBe(true);
  });

  it('keeps explicit database and hidden-slug hides in force', () => {
    expect(isCatalogEntryVisible(false, true, true, true)).toBe(false);
    expect(isCatalogEntryVisible(false, false, true, true)).toBe(false);
  });

  it('uses the built-in visibility unless a database override exists', () => {
    expect(isCatalogEntryVisible(true, false, false, false)).toBe(false);
    expect(isCatalogEntryVisible(false, true, false, false)).toBe(true);
  });
});