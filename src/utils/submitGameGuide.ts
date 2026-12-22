import type { GameSubmissionPlatform } from '../types';
import type { TranslationDict } from '../i18n/en';

export type SubmitGameGuideCopy = TranslationDict['submitGameGuide'];
export type SubmitGameGuideField = {
  label: string;
  description: string;
  example: string;
  direction: string;
};

export function getSubmitGameGuideFields(
  guide: SubmitGameGuideCopy,
  platform: GameSubmissionPlatform,
): SubmitGameGuideField[] {
  return [
    guide.fields.platform,
    guide.fields.title,
    guide.fields.developer,
    guide.fields.contactEmail,
    guide.fields.genre,
    guide.fields.tags,
    guide.fields.arabicTitle,
    guide.fields.description,
    guide.fields.arabicDescription,
    {
      ...guide.fields.officialUrl,
      example: guide.urlExamples[platform],
      direction: 'ltr',
    },
    guide.fields.coverImage,
    ...guide.platformDetails[platform],
  ];
}