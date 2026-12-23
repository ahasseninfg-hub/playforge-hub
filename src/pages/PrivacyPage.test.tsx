// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server';
import { fireEvent, render, screen, cleanup } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { LanguageProvider } from '../contexts/LanguageContext';
import { PrivacyPage, PrivacyPolicyContent, resolvePrivacyLanguage } from './PrivacyPage';

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('PrivacyPage', () => {
  it('renders the public English route with Google disclosures, deletion contact, and homepage link', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/privacy?lang=en']}>
        <LanguageProvider>
          <PrivacyPage />
        </LanguageProvider>
      </MemoryRouter>,
    );
    const markup = container.innerHTML;

    expect(markup).toContain('PlayForge Hub');
    expect(markup).toContain('Google Sign-In and User Data');
    expect(markup).toContain('email address, display name, and profile picture');
    expect(markup).toContain('Data Retention and Account Deletion');
    expect(markup).toContain('request deletion of your account and associated data');
    expect(markup).toContain('href="mailto:playforgehub@playforgehub.me"');
    expect(markup).toContain('href="/"');
    expect(markup).toContain('Last updated: December 2026');

    fireEvent.click(screen.getByRole('button', { name: 'العربية' }));
    expect(screen.getByRole('heading', { name: 'تسجيل الدخول عبر Google وبيانات المستخدم' })).toBeTruthy();
    expect(screen.getByText('آخر تحديث: ديسمبر 2026')).toBeTruthy();
  });

  it('renders the Arabic disclosures and clickable public contact', () => {
    const markup = renderToStaticMarkup(<PrivacyPolicyContent lang="ar" />);

    expect(markup).toContain('تسجيل الدخول عبر Google وبيانات المستخدم');
    expect(markup).toContain('الاحتفاظ بالبيانات وحذف الحساب');
    expect(markup).toContain('playforgehub@playforgehub.me');
    expect(markup).toContain('mailto:playforgehub@playforgehub.me');
    expect(markup).toContain('آخر تحديث: ديسمبر 2026');
  });

  it('uses the URL language first, then a saved choice, then the browser locale', () => {
    expect(resolvePrivacyLanguage('?lang=en', 'ar', 'ar')).toBe('en');
    expect(resolvePrivacyLanguage('', 'ar', 'en-US')).toBe('ar');
    expect(resolvePrivacyLanguage('', null, 'en-US')).toBe('en');
    expect(resolvePrivacyLanguage('', null, 'ar')).toBe('ar');
  });
});