// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LanguageProvider } from '../contexts/LanguageContext';
import { formatHeroSlideCounter, HeroShowcase } from './HeroShowcase';

afterEach(() => cleanup());

describe('HeroShowcase slide counter', () => {
  it('formats current before total and isolates the number sequence from RTL', () => {
    expect(formatHeroSlideCounter(3, 24)).toBe('03 / 24');
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }) });
    const { container } = render(<MemoryRouter><LanguageProvider><HeroShowcase slides={[
      { id: 'one', title: 'One', kicker: 'Pick', primaryLabel: 'Play', primaryHref: 'https://store.example/game', secondaryLabel: 'Details', secondaryHref: '/game/one' },
      { id: 'two', title: 'Two', kicker: 'Pick', primaryLabel: 'Play' },
    ]} showFreeGamesTicker={false} /></LanguageProvider></MemoryRouter>);
    expect(container.querySelector('[dir="ltr"]')?.textContent).toBe('01 / 02');
    expect(container.querySelector('a[href="https://store.example/game"]')?.getAttribute('target')).toBe('_blank');
    expect(container.querySelector('a[href="https://store.example/game"]')?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(container.querySelector('a[href="/game/one"]')).toBeTruthy();
  });
});