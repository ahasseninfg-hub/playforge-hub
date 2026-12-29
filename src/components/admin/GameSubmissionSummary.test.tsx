import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { GameSubmission } from '../../types';
import { GameSubmissionActions } from './GameSubmissionActions';
import { GameSubmissionSummary } from './GameSubmissionSummary';

const submission: GameSubmission = {
  id: 'submission-1', user_id: 'developer-1', developer_name: 'Studio Nebula', contact_email: 'dev@example.com',
  platform: 'web', title: 'Neon Racers', description: 'A fast multiplayer browser racing game.', genre: 'Racing', tags: ['multiplayer', 'arcade'],
  game_url: 'https://neon.example.com/play', cover_image_url: 'https://cdn.example.com/neon.jpg', platform_meta: { controls: 'Keyboard', mobileFriendly: true },
  status: 'pending', review_note: null, reviewed_by: null, reviewed_at: null, published_game_id: null, published_route: null,
  email_notification_status: 'pending', created_at: '2026-12-22T10:00:00Z', updated_at: '2026-12-22T10:00:00Z',
};

describe('admin game submission card', () => {
  it('renders the cover, title, developer, email, URL, genre, description, metadata, and explicit high-contrast classes', () => {
    const markup = renderToStaticMarkup(<GameSubmissionSummary item={submission} isArabic />);
    for (const visibleText of ['Neon Racers', 'Studio Nebula', 'dev@example.com', 'https://neon.example.com/play', 'neon.example.com', 'رياضة وسباقات', 'A fast multiplayer browser racing game.', 'Keyboard']) {
      expect(markup).toContain(visibleText);
    }
    expect(markup).toContain('grid-cols-[5.5rem_minmax(0,1fr)]');
    expect(markup).toContain('min-w-0 space-y-3 text-[var(--text-primary)]');
    expect(markup).toContain('dir="ltr"');
    expect(markup).toContain('href="https://neon.example.com/play" target="_blank" rel="noopener noreferrer"');
    expect(markup).toContain('بانتظار الإرسال');
  });

  it('renders the admin-only referral source as a plain-text badge when present', () => {
    const markup = renderToStaticMarkup(<GameSubmissionSummary item={{ ...submission, referral_source: 'other', referral_source_other: '<img src=x>' }} isArabic />);
    expect(markup).toContain('المصدر: منصة أخرى');
    expect(markup).toContain('&lt;img src=x&gt;');
    expect(markup).not.toContain('<img src=x>');
    expect(renderToStaticMarkup(<GameSubmissionSummary item={submission} isArabic />)).not.toContain('المصدر:');
  });

  it('uses a full-bleed mobile submission cover and cleans pasted store URLs', () => {
    const mobileSubmission: GameSubmission = {
      ...submission,
      platform: 'mobile',
      title: 'Part-Time Defense',
      description: 'Defend your base. Android: https://play.google.com/store/apps/details?id=parttime | iPhone: https://apps.apple.com/app/parttime',
      platform_meta: { sizeLabel: 'See official store', officialLinks: { googlePlay: 'https://play.google.com/store/apps/details?id=parttime' } },
    };
    const markup = renderToStaticMarkup(<GameSubmissionSummary item={mobileSubmission} isArabic />);

    expect(markup).toContain('object-cover object-center');
    expect(markup).not.toContain('object-contain');
    expect(markup).toContain('dir="rtl"');
    expect(markup).toContain('حسب المتجر');
    expect(markup).toContain('لعبة مطوّر');
    expect(markup).toContain('Defend your base.</p>');
    expect(markup).not.toContain('Defend your base. Android:');
  });

  it('renders visible pending controls and a retry action for reviewed failed notifications', () => {
    const pending = renderToStaticMarkup(<GameSubmissionActions item={submission} isArabic canReview onEdit={() => undefined} onApprove={() => undefined} onReject={() => undefined} onRetryEmail={() => undefined} />);
    expect(pending).toContain('تعديل البيانات');
    expect(pending).toContain('قبول ونشر');
    expect(pending).toContain('رفض الطلب');

    const retry = renderToStaticMarkup(<GameSubmissionActions item={{ status: 'approved', email_notification_status: 'failed' }} isArabic canReview onEdit={() => undefined} onApprove={() => undefined} onReject={() => undefined} onRetryEmail={() => undefined} />);
    expect(retry).toContain('إعادة إرسال البريد');
  });
});