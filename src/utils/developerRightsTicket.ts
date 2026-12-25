import type { DeveloperRightsAction, DeveloperRightsLanguage } from './developerRights';

export interface ParsedDeveloperRightsTicket {
  action: DeveloperRightsAction;
  language: DeveloperRightsLanguage;
  gameName: string;
  gamePageUrl: string;
  submissionId: string;
  username: string;
  contactEmail: string;
  extraLinkNote: string;
  additionalNotes: string;
}

function readField(lines: string[], labels: string[]): string {
  const line = lines.find((candidate) => labels.some((label) =>
    candidate.toLocaleLowerCase().startsWith(label.toLocaleLowerCase())
  ));
  if (!line) return '';
  const separator = line.indexOf(':');
  return separator < 0 ? '' : line.slice(separator + 1).trim();
}

export function parseDeveloperRightsTicket(details: string): ParsedDeveloperRightsTicket | null {
  const isArabic = /^\[حقوق المطورين - (?:نقل ملكية|طلب إزالة)\]/.test(details);
  const isEnglish = /^\[Developer Rights - (?:Claim|Removal)\]/i.test(details);
  if (!isArabic && !isEnglish) return null;

  const isClaim = /^\[(?:حقوق المطورين - نقل ملكية|Developer Rights - Claim)\]/i.test(details);
  const lines = details.split(/\r?\n/);
  const gameName = readField(lines, isArabic
    ? ['اسم اللعبة أو رابط صفحة PlayForge Hub:', 'اسم اللعبة أو رابطها:']
    : ['Game Name/PlayForge Hub URL:', 'Game Name/URL:']);
  const submissionId = readField(lines, isArabic ? ['معرّف الإرسال:'] : ['Submission ID:']);
  const gamePageUrl = readField(lines, isArabic
    ? ['رابط صفحة PlayForge Hub:', 'رابط صفحة PlayForge:']
    : ['PlayForge Hub Page URL:', 'PlayForge Page URL:']);
  const username = readField(lines, isArabic
    ? ['اسم مستخدم PlayForge Hub:', 'اسم مستخدم PlayForge:']
    : ['PlayForge Hub Username:', 'PlayForge Username:']);
  const contactEmail = readField(lines, isArabic ? ['البريد الرسمي للتواصل:'] : ['Official Contact Email:']);
  const extraLinkNote = readField(lines, isArabic ? ['رابط أو ملاحظة إضافية:'] : ['Extra Link or Note:']);
  const additionalNotes = readField(lines, isArabic ? ['ملاحظات إضافية:'] : ['Additional Notes:']);

  return {
    action: isClaim ? 'claim' : 'remove',
    language: isArabic ? 'ar' : 'en',
    gameName,
    gamePageUrl,
    submissionId: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(submissionId) ? submissionId : '',
    username,
    contactEmail,
    extraLinkNote,
    additionalNotes,
  };
}

export function isSafeDeveloperRightsGamePageUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && ['playforgehub.me', 'www.playforgehub.me'].includes(url.hostname.toLowerCase())
      && !url.username && !url.password;
  } catch {
    return false;
  }
}