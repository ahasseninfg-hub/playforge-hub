import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AdminCoverImageField } from './AdminCoverImageField';
import { PasteImageZone } from './PasteImageZone';

describe('shared paste image controls', () => {
  it('uses a themed screenshot picker with paste guidance, count, and no visible native file input', () => {
    const markup = renderToStaticMarkup(
      <PasteImageZone purpose="screenshot" isArabic onFiles={() => undefined} multiple count={2} maxFiles={10} />,
    );
    expect(markup).toContain('اضغط لاختيار صور، أو اسحبها هنا، أو اضغط Ctrl+V');
    expect(markup).toContain('لصق من الحافظة');
    expect(markup).toContain('2 / 10');
    expect(markup).toContain('accept="image/png,image/jpeg,image/webp,image/gif"');
    expect(markup).toContain('class="sr-only"');
    expect(markup).not.toContain('Choose Files');
  });

  it('keeps cover paste, direct URL, removal, and LTR compression stats available', () => {
    const markup = renderToStaticMarkup(
      <AdminCoverImageField
        value="https://cdn.example.test/cover.webp"
        onChange={() => undefined}
        onUpload={async () => undefined}
        isArabic
        compression={{ originalSize: 45 * 1024, compressedSize: 41 * 1024, savingsPercent: 8.9 }}
      />,
    );
    expect(markup).toContain('لصق من الحافظة');
    expect(markup).toContain('إزالة الصورة');
    expect(markup).toContain('<bdi dir="ltr"');
    expect(markup).toContain('45 KB → 41 KB (-9%)');
  });
});