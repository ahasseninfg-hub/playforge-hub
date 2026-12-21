import { describe, expect, it, vi } from 'vitest';
import {
  beginAdminTabStripDrag,
  consumeAdminTabClickSuppression,
  createAdminTabStripDragState,
  getAdminTabLogicalAction,
  getAdminTabScrollDelta,
  hasAdminTabDragExceeded,
  stripUnauthorizedAuditTab,
} from './adminTabStrip';

type PointerDetails = { pointerType: string; pointerId: number; clientX: number; button: number };

function pointerEvent(type: string, details: PointerDetails): Event {
  const event = new Event(type, { cancelable: true });
  Object.entries(details).forEach(([key, value]) => Object.defineProperty(event, key, { value }));
  return event;
}

function createInteractionHarness() {
  const state = createAdminTabStripDragState();
  const strip = Object.assign(new EventTarget(), { scrollBy: vi.fn() });
  const windowTarget = new EventTarget();
  const tabButton = new EventTarget();
  const scheduledFrames: Array<() => void> = [];
  let activeTab = 'games';
  let cleanup: () => void = () => {};

  strip.addEventListener('pointerdown', (event) => {
    cleanup();
    cleanup = beginAdminTabStripDrag(
      strip,
      event as PointerEvent,
      state,
      windowTarget,
      () => undefined,
      () => undefined,
      (callback) => scheduledFrames.push(callback),
    );
  });
  strip.addEventListener('click', (event) => {
    if (consumeAdminTabClickSuppression(state)) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
  });
  tabButton.addEventListener('click', () => { activeTab = 'ai-hub'; });

  const clickTab = () => {
    const event = new Event('click', { bubbles: true, cancelable: true });
    strip.dispatchEvent(event);
    if (!event.defaultPrevented) tabButton.dispatchEvent(new Event('click'));
  };

  return { strip, windowTarget, state, scheduledFrames, clickTab, get activeTab() { return activeTab; } };
}

describe('admin tab strip interactions', () => {
  it('lets a tab click through after a mouse tap with at most five pixels of jitter', () => {
    const harness = createInteractionHarness();
    harness.strip.dispatchEvent(pointerEvent('pointerdown', { pointerType: 'mouse', pointerId: 1, clientX: 100, button: 0 }));
    harness.windowTarget.dispatchEvent(pointerEvent('pointermove', { pointerType: 'mouse', pointerId: 1, clientX: 105, button: 0 }));
    harness.windowTarget.dispatchEvent(pointerEvent('pointerup', { pointerType: 'mouse', pointerId: 1, clientX: 105, button: 0 }));
    harness.clickTab();

    expect(harness.strip.scrollBy).not.toHaveBeenCalled();
    expect(harness.activeTab).toBe('ai-hub');
  });

  it('scrolls a primary mouse drag and suppresses only its click, not the next click', () => {
    const harness = createInteractionHarness();
    harness.strip.dispatchEvent(pointerEvent('pointerdown', { pointerType: 'mouse', pointerId: 2, clientX: 100, button: 0 }));
    harness.windowTarget.dispatchEvent(pointerEvent('pointermove', { pointerType: 'mouse', pointerId: 2, clientX: 112, button: 0 }));
    harness.windowTarget.dispatchEvent(pointerEvent('pointerup', { pointerType: 'mouse', pointerId: 2, clientX: 112, button: 0 }));

    expect(harness.strip.scrollBy).toHaveBeenCalledWith({ left: -12, behavior: 'auto' });
    expect(harness.state.suppressClick).toBe(true);
    harness.clickTab();
    expect(harness.activeTab).toBe('games');
    expect(harness.state.suppressClick).toBe(false);

    harness.clickTab();
    expect(harness.activeTab).toBe('ai-hub');
    expect(harness.scheduledFrames).toHaveLength(1);
    harness.scheduledFrames[0]();
    expect(harness.state.suppressClick).toBe(false);
  });

  it('expires drag-click suppression on the next frame when no synthetic click follows', () => {
    const harness = createInteractionHarness();
    harness.strip.dispatchEvent(pointerEvent('pointerdown', { pointerType: 'mouse', pointerId: 5, clientX: 100, button: 0 }));
    harness.windowTarget.dispatchEvent(pointerEvent('pointermove', { pointerType: 'mouse', pointerId: 5, clientX: 111, button: 0 }));
    harness.windowTarget.dispatchEvent(pointerEvent('pointerup', { pointerType: 'mouse', pointerId: 5, clientX: 111, button: 0 }));
    expect(harness.state.suppressClick).toBe(true);

    harness.scheduledFrames[0]();
    harness.clickTab();
    expect(harness.activeTab).toBe('ai-hub');
  });

  it('does not install the mouse drag suppressor for touch input', () => {
    const harness = createInteractionHarness();
    harness.strip.dispatchEvent(pointerEvent('pointerdown', { pointerType: 'touch', pointerId: 3, clientX: 100, button: 0 }));
    harness.windowTarget.dispatchEvent(pointerEvent('pointermove', { pointerType: 'touch', pointerId: 3, clientX: 120, button: 0 }));
    harness.windowTarget.dispatchEvent(pointerEvent('pointerup', { pointerType: 'touch', pointerId: 3, clientX: 120, button: 0 }));
    harness.clickTab();

    expect(harness.strip.scrollBy).not.toHaveBeenCalled();
    expect(harness.state.suppressClick).toBe(false);
    expect(harness.activeTab).toBe('ai-hub');
  });

  it('uses the 8px drag threshold and does not start for non-primary mouse buttons', () => {
    expect(hasAdminTabDragExceeded(100, 105)).toBe(false);
    expect(hasAdminTabDragExceeded(100, 107)).toBe(false);
    expect(hasAdminTabDragExceeded(100, 108)).toBe(true);
    expect(hasAdminTabDragExceeded(100, 92)).toBe(true);

    const harness = createInteractionHarness();
    harness.strip.dispatchEvent(pointerEvent('pointerdown', { pointerType: 'mouse', pointerId: 4, clientX: 100, button: 2 }));
    harness.windowTarget.dispatchEvent(pointerEvent('pointermove', { pointerType: 'mouse', pointerId: 4, clientX: 120, button: 2 }));
    expect(harness.strip.scrollBy).not.toHaveBeenCalled();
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