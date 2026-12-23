import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GameDetailsCard } from './GameDetailsCard';

describe('GameDetailsCard', () => {
  it('renders controls, difficulty, and duration when supplied', () => {
    const markup = renderToStaticMarkup(<GameDetailsCard
      controls={[{ key: 'WASD', action: 'Move', actionAr: 'الحركة' }]}
      difficulty="Hard"
      estimatedDuration="10-20 min"
      isArabic
    />);

    expect(markup).toContain('عارض أزرار التحكم');
    expect(markup).toContain('WASD');
    expect(markup).toContain('الحركة');
    expect(markup).toContain('صعب');
    expect(markup).toContain('10-20 دقيقة');
    expect(markup).toContain('dir="ltr"');
    expect(markup).toContain('tabular-nums');
  });

  it('uses Quick Info when only an explicit duration is set', () => {
    const markup = renderToStaticMarkup(<GameDetailsCard estimatedDuration="30-60 min" isArabic />);

    expect(markup).toContain('معلومات سريعة');
    expect(markup).toContain('30-60 دقيقة');
    expect(markup).not.toContain('عارض أزرار التحكم');
  });

  it('hides the card entirely when controls, difficulty, and duration are unset', () => {
    expect(renderToStaticMarkup(<GameDetailsCard controls={[]} isArabic />)).toBe('');
  });
});