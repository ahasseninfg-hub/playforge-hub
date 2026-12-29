import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { UnifiedCategorySelect } from './UnifiedCategorySelect';

describe('unified category select', () => {
  it.each([
    ['ar', ['أكشن ومغامرات', 'أركيد وسرعة', 'ألغاز وذكاء', 'استراتيجية وتقمص أدوار', 'رياضة وسباقات']],
    ['en', ['Action &amp; Adventure', 'Arcade &amp; Casual', 'Puzzle &amp; Brain', 'Strategy &amp; RPG', 'Sports &amp; Racing']],
  ] as const)('renders all five localized native options in %s with a tap-friendly chevron', (language, labels) => {
    const markup = renderToStaticMarkup(<UnifiedCategorySelect value="Action" language={language} ariaLabel="Category" onChange={() => undefined} />);
    expect(markup).toContain('<select');
    expect(markup).toContain(`dir="${language === 'ar' ? 'rtl' : 'ltr'}"`);
    expect(markup.match(/<option /g)).toHaveLength(5);
    for (const label of labels) expect(markup).toContain(label);
    expect(markup).toContain('min-h-11');
    expect(markup).toContain('absolute end-3');
    expect(markup).toContain('value="action_adventure" selected=""');
  });

  it('includes the all-categories placeholder only for filters', () => {
    const markup = renderToStaticMarkup(<UnifiedCategorySelect value="all" language="en" includeAll ariaLabel="Category filter" onChange={() => undefined} />);
    expect(markup.match(/<option /g)).toHaveLength(6);
    expect(markup).toContain('All categories');
  });
});