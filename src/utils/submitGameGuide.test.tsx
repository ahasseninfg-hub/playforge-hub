import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SubmitGameGuide } from '../components/SubmitGameGuide';
import { ar } from '../i18n/ar';
import { en } from '../i18n/en';
import { getSubmitGameGuideFields } from './submitGameGuide';

describe('Submit Game field guide', () => {
  it('renders as a compact native disclosure and explains every common field', () => {
    const markup = renderToStaticMarkup(<SubmitGameGuide guide={ar.submitGameGuide} platform="web" />);
    expect(markup).toContain('<details');
    expect(markup).toContain('<summary class="flex min-h-11');
    expect(markup).toContain('؟ كيف تضيف لعبتك؟ شرح الخانات مع مثال');
    expect(markup).not.toContain('<details open');
    for (const label of ['المنصة', 'اسم اللعبة', 'اسم المطور أو الاستوديو', 'بريد التواصل', 'التصنيف', 'الوسوم (اختيارية)', 'الوصف', 'رابط اللعبة الرسمي', 'غلاف اللعبة']) {
      expect(markup).toContain(label);
    }
    expect(markup).toContain('dev@example.com');
    expect(markup).toContain('dir="ltr" class="min-w-0 break-words font-mono');
    expect(markup).toContain('https://yourstudio.itch.io/shadow-drift');
    expect(markup).toContain('لا يُسمح بتضمين iframe خارجي');
  });

  it('adapts the URL and platform-specific field examples for Web, Mobile, and PC', () => {
    expect(getSubmitGameGuideFields(en.submitGameGuide, 'web').map((field) => field.example)).toContain('https://yourstudio.itch.io/shadow-drift');
    expect(getSubmitGameGuideFields(en.submitGameGuide, 'mobile').map((field) => field.example)).toContain('https://play.google.com/store/apps/details?id=com.studio.game');
    expect(getSubmitGameGuideFields(en.submitGameGuide, 'mobile').map((field) => field.label)).toContain('Other store URL (optional)');
    expect(getSubmitGameGuideFields(en.submitGameGuide, 'pc').map((field) => field.example)).toContain('https://store.steampowered.com/app/123456/Shadow_Drift/');
    expect(getSubmitGameGuideFields(en.submitGameGuide, 'pc').map((field) => field.label)).toContain('Official store');
  });

  it('marks email, tags, and platform-specific URL examples LTR in both languages', () => {
    for (const copy of [ar.submitGameGuide, en.submitGameGuide]) {
      for (const platform of ['web', 'mobile', 'pc'] as const) {
        const fields = getSubmitGameGuideFields(copy, platform);
        expect(fields.find((field) => field.label === copy.fields.contactEmail.label)?.direction).toBe('ltr');
        expect(fields.find((field) => field.label === copy.fields.tags.label)?.direction).toBe('ltr');
        expect(fields.find((field) => field.label === copy.fields.officialUrl.label)?.direction).toBe('ltr');
      }
    }
  });
});