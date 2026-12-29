// @vitest-environment jsdom
import { Profiler } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ lang: 'en' as 'ar' | 'en' }));

vi.mock('../contexts/LanguageContext', () => ({
  useLanguage: () => ({
    lang: mocks.lang,
    t: { explore: { scrollPrev: 'Scroll backward', scrollNext: 'Scroll forward' } },
  }),
}));

import { MemoryRouter } from 'react-router-dom';
import { GameCarouselShelf } from './GameCarouselShelf';
import { detectRtlScrollModel, getLogicalScrollOffset, getPhysicalScrollLeft } from '../utils/carouselScroll';

let nextRafId = 0;
let rafCallbacks: Map<number, FrameRequestCallback>;

function renderShelf(onRender?: () => void, snappyScroll = true, headerScrollControls = true) {
  return render(
    <MemoryRouter>
      <Profiler id="shelf" onRender={onRender ?? (() => undefined)}>
        <GameCarouselShelf
          title="Developer shelf"
          viewAllLabel="View category"
          onViewAll={() => undefined}
          snappyScroll={snappyScroll}
          headerScrollControls={headerScrollControls}
        >
          {[0, 1, 2, 3].map((item) => <article key={item}>Card {item}<button type="button">Open card</button></article>)}
        </GameCarouselShelf>
      </Profiler>
    </MemoryRouter>,
  );
}

function configureTrack(container: HTMLElement, rtl: boolean) {
  const track = container.querySelector('.pf-carousel-track') as HTMLDivElement;
  let scrollLeft = getPhysicalScrollLeft(0, 1000, rtl);
  Object.defineProperties(track, {
    scrollWidth: { configurable: true, value: 1500 },
    clientWidth: { configurable: true, value: 500 },
    scrollLeft: {
      configurable: true,
      get: () => scrollLeft,
      set: (value: number) => { scrollLeft = value; },
    },
  });
  track.dir = rtl ? 'rtl' : 'ltr';
  return {
    track,
    logicalOffset: () => getLogicalScrollOffset(scrollLeft, 1000, rtl),
  };
}

function flushFrame(timestamp: number) {
  const pending = [...rafCallbacks.entries()];
  pending.forEach(([id]) => rafCallbacks.delete(id));
  pending.forEach(([, callback]) => callback(timestamp));
}

function flushAnimation(startAt = 1000) {
  for (let frame = 0; frame < 20; frame += 1) {
    act(() => flushFrame(startAt + frame * 40));
    const track = document.querySelector('.pf-carousel-track') as HTMLElement | null;
    if (track?.dataset.scrollAnimating !== 'true' && rafCallbacks.size === 0) return;
  }
}

describe('GameCarouselShelf snappy scrolling', () => {
  beforeEach(() => {
    mocks.lang = 'en';
    nextRafId = 0;
    rafCallbacks = new Map();
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      const id = ++nextRafId;
      rafCallbacks.set(id, callback);
      return id;
    });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => rafCallbacks.delete(id));
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }));
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each([
    ['en', false],
    ['ar', true],
  ] as const)('uses the same 82 percent logical step and header-only arrows in %s', (lang, rtl) => {
    mocks.lang = lang;
    const { container } = renderShelf();
    const { track, logicalOffset } = configureTrack(container, rtl);
    act(() => flushFrame(0));

    const nextButton = screen.getByRole('button', { name: 'Scroll forward' });
    expect(nextButton.parentElement).not.toBe(track);
    expect(track.querySelector('[aria-label="Scroll forward"]')).toBeNull();
    fireEvent.click(nextButton);
    flushAnimation();

    expect(logicalOffset()).toBe(410);
    expect(track.dataset.scrollAnimating).toBe('false');
  });

  it('cancels the active animation on a repeated arrow click and retargets from the current offset', () => {
    const { container } = renderShelf();
    const { logicalOffset } = configureTrack(container, false);
    act(() => flushFrame(0));
    fireEvent.click(screen.getByRole('button', { name: 'Scroll forward' }));
    act(() => flushFrame(1000));
    act(() => flushFrame(1040));
    const firstOffset = logicalOffset();
    expect(firstOffset).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Scroll forward' }));
    flushAnimation(1100);
    expect(logicalOffset()).toBeCloseTo(firstOffset + 410, 0);
  });

  it('cancels arrow animation on wheel without preventing native vertical scrolling', () => {
    const { container } = renderShelf();
    const { track, logicalOffset } = configureTrack(container, false);
    act(() => flushFrame(0));
    fireEvent.click(screen.getByRole('button', { name: 'Scroll forward' }));
    act(() => flushFrame(1000));
    act(() => flushFrame(1040));
    const beforeWheel = logicalOffset();

    const event = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaX: 0, deltaY: 20 });
    track.dispatchEvent(event);
    expect(track.dataset.scrollAnimating).toBe('false');
    expect(event.defaultPrevented).toBe(false);
    expect(logicalOffset()).toBe(beforeWheel);
  });

  it.each(['track', 'card', 'card button'] as const)('does not prevent or redirect pure vertical wheel input over the %s', (targetName) => {
    const { container } = renderShelf();
    const { track, logicalOffset } = configureTrack(container, false);
    const target = targetName === 'track'
      ? track
      : targetName === 'card'
        ? track.querySelector('article') as HTMLElement
        : track.querySelector('button') as HTMLElement;
    const event = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaX: 0, deltaY: 72 });

    target.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
    expect(logicalOffset()).toBe(0);
  });

  it('keeps shelf overflow and touch behavior horizontal without blocking vertical page scroll', () => {
    const { container } = renderShelf();
    const { track } = configureTrack(container, false);

    expect(track.className).toContain('overflow-y-hidden');
    expect(track.className).toContain('overscroll-x-contain');
    expect(track.className).toContain('overscroll-y-auto');
    expect(track.className).toContain('touch-auto');
    expect(track.className).toContain('py-3');
    expect(track.className).not.toContain('touch-pan-x');
    expect(track.className).not.toContain('overflow-y-auto');
    expect(track.className).not.toContain('overflow-y-scroll');
  });

  it('cancels arrow animation as soon as a touch gesture begins', () => {
    const { container } = renderShelf();
    const { track } = configureTrack(container, true);
    act(() => flushFrame(0));
    fireEvent.click(screen.getByRole('button', { name: 'Scroll forward' }));
    expect(track.dataset.scrollAnimating).toBe('true');

    fireEvent.touchStart(track);
    expect(track.dataset.scrollAnimating).toBe('false');
    expect(track.style.scrollSnapType).toBe('');
  });

  it('jumps instantly when reduced motion is preferred', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => undefined, removeEventListener: () => undefined }));
    const { container } = renderShelf();
    const { track, logicalOffset } = configureTrack(container, false);
    act(() => flushFrame(0));

    fireEvent.click(screen.getByRole('button', { name: 'Scroll forward' }));
    expect(logicalOffset()).toBe(410);
    expect(track.dataset.scrollAnimating).not.toBe('true');
  });

  it('keeps the shared non-Developer carousel smooth with its existing 75-percent step', () => {
    const { container } = renderShelf(undefined, false, false);
    const { track } = configureTrack(container, false);
    const scrollTo = vi.fn(({ left }: ScrollToOptions) => { track.scrollLeft = left ?? 0; });
    Object.defineProperty(track, 'scrollTo', { configurable: true, value: scrollTo });
    act(() => flushFrame(0));

    fireEvent.click(screen.getByRole('button', { name: 'Scroll forward' }));
    expect(scrollTo).toHaveBeenCalledWith({ left: 375, behavior: 'smooth' });
    expect(track.dataset.scrollAnimating).not.toBe('true');
  });

  it('coalesces repeated scroll events and rerenders only when an edge button becomes available', () => {
    let renderCount = 0;
    const { container } = renderShelf(() => { renderCount += 1; });
    const { track } = configureTrack(container, false);
    act(() => flushFrame(0));
    const afterInitialEdges = renderCount;

    Object.defineProperty(track, 'scrollLeft', { configurable: true, value: 10 });
    act(() => {
      track.dispatchEvent(new Event('scroll'));
      track.dispatchEvent(new Event('scroll'));
      flushFrame(20);
    });
    expect(renderCount).toBe(afterInitialEdges + 1);

    Object.defineProperty(track, 'scrollLeft', { configurable: true, value: 20 });
    act(() => {
      track.dispatchEvent(new Event('scroll'));
      flushFrame(40);
    });
    expect(renderCount).toBe(afterInitialEdges + 1);
  });

  it('detects an RTL scroll model before mapping logical direction', () => {
    expect(['default', 'negative', 'reverse']).toContain(detectRtlScrollModel());
  });
});