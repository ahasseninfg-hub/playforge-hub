import { describe, expect, it } from 'vitest';
import { getAdminTabLogicalAction, getAdminTabScrollDelta, hasAdminTabDragExceeded, stripUnauthorizedAuditTab } from './adminTabStrip';

describe('admin tab strip interactions', () => {
  it('distinguishes a click from a pointer drag using a small movement threshold', () => {
    expect(hasAdminTabDragExceeded(100, 105)).toBe(false);
    expect(hasAdminTabDragExceeded(100, 106)).toBe(true);
    expect(hasAdminTabDragExceeded(100, 94)).toBe(true);
  });

  it('scrolls toward the physical side while mapping previous/next actions for RTL and LTR', () => {
    expect(getAdminTabScrollDelta('left')).toBe(-220);
    expect(getAdminTabScrollDelta('right', 180)).toBe(180);
    expect(getAdminTabLogicalAction('left', 'ltr')).toBe('previous');
    expect(getAdminTabLogicalAction('right', 'ltr')).toBe('next');
    expect(getAdminTabLogicalAction('left', 'rtl')).toBe('next');
    expect(getAdminTabLogicalAction('right', 'rtl')).toBe('previous');
  });

  it('keeps Audit Log deep links for the Owner and removes them for moderators', () => {
    expect(stripUnauthorizedAuditTab('?tab=audit', true)).toBe('?tab=audit');
    expect(stripUnauthorizedAuditTab('?tab=audit', false)).toBe('');
    expect(stripUnauthorizedAuditTab('?tab=audit&filter=recent', false)).toBe('?filter=recent');
  });
});