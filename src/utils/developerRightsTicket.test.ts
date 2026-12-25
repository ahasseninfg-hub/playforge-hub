import { describe, expect, it } from 'vitest';
import { isSafeDeveloperRightsGamePageUrl, parseDeveloperRightsTicket } from './developerRightsTicket';

const submissionId = '4a9ad7e7-9be7-48d0-9080-3d4c37eaed22';

describe('Developer Rights inbox ticket parsing', () => {
  it('parses English claim fields into structured metadata', () => {
    expect(parseDeveloperRightsTicket(`[Developer Rights - Claim]\nGame Name/PlayForge Hub URL: Neon Sprint\nPlayForge Hub Page URL: https://playforgehub.me/game/neon-sprint\nSubmission ID: ${submissionId}\nPlayForge Hub Username: @neondev\nOfficial Contact Email: dev@example.com\nExtra Link or Note: https://studio.example\nAdditional Notes: Please review`)).toEqual({
      action: 'claim', language: 'en', gameName: 'Neon Sprint',
      gamePageUrl: 'https://playforgehub.me/game/neon-sprint', submissionId,
      username: '@neondev', contactEmail: 'dev@example.com',
      extraLinkNote: 'https://studio.example', additionalNotes: 'Please review',
    });
  });

  it('supports older English and current Arabic formats without treating ordinary tickets as Developer Rights', () => {
    expect(parseDeveloperRightsTicket(`[Developer Rights - Removal]\nGame Name/URL: Orbit\nPlayForge Page URL: https://playforgehub.me/game/orbit\nSubmission ID: ${submissionId}\nPlayForge Username: @orbitdev`)).toMatchObject({
      action: 'remove', language: 'en', gameName: 'Orbit', gamePageUrl: 'https://playforgehub.me/game/orbit', submissionId, username: '@orbitdev',
    });
    expect(parseDeveloperRightsTicket(`[حقوق المطورين - نقل ملكية]\nاسم اللعبة أو رابط صفحة PlayForge Hub: نيون\nرابط صفحة PlayForge Hub: https://www.playforgehub.me/game/neon\nمعرّف الإرسال: ${submissionId}\nاسم مستخدم PlayForge Hub: @dev\nالبريد الرسمي للتواصل: dev@example.com\nرابط أو ملاحظة إضافية: ملاحظة\nملاحظات إضافية: شكراً`)).toMatchObject({
      action: 'claim', language: 'ar', gameName: 'نيون', username: '@dev',
      extraLinkNote: 'ملاحظة', additionalNotes: 'شكراً',
    });
    expect(parseDeveloperRightsTicket('A normal support ticket')).toBeNull();
  });

  it('accepts only HTTPS PlayForge Hub page URLs for clickable game links', () => {
    expect(isSafeDeveloperRightsGamePageUrl('https://www.playforgehub.me/game/neon')).toBe(true);
    expect(isSafeDeveloperRightsGamePageUrl('http://playforgehub.me/game/neon')).toBe(false);
    expect(isSafeDeveloperRightsGamePageUrl('https://evil.example/game/neon')).toBe(false);
  });
});