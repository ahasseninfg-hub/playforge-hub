export type RadarPostPreset = 'radar' | 'breaking' | 'model' | 'tool' | 'gaming' | 'update' | 'custom';

export interface RadarPostPresetDetails {
  id: RadarPostPreset;
  labelAr: string;
  labelEn: string;
  headerTitle: string;
  emoji: string;
}

export const RADAR_POST_PRESETS: RadarPostPresetDetails[] = [
  { id: 'radar', labelAr: 'رادار الذكاء الاصطناعي', labelEn: 'AI Radar', headerTitle: 'رادار الذكاء الاصطناعي | PlayForge Hub', emoji: '🤖' },
  { id: 'breaking', labelAr: 'خبر عاجل 🔥', labelEn: 'Breaking News 🔥', headerTitle: 'خبر عاجل', emoji: '🔥' },
  { id: 'model', labelAr: 'إطلاق نموذج جديد ✨', labelEn: 'New Model ✨', headerTitle: 'إطلاق نموذج جديد', emoji: '✨' },
  { id: 'tool', labelAr: 'أداة AI مجانية/جديدة 🛠️', labelEn: 'AI Tool 🛠️', headerTitle: 'أداة ذكاء اصطناعي جديدة', emoji: '🛠️' },
  { id: 'gaming', labelAr: 'ذكاء اصطناعي للألعاب 🎮', labelEn: 'AI for Games 🎮', headerTitle: 'الذكاء الاصطناعي للألعاب', emoji: '🎮' },
  { id: 'update', labelAr: 'تحديث مهم 📢', labelEn: 'Important Update 📢', headerTitle: 'تحديث مهم', emoji: '📢' },
  { id: 'custom', labelAr: 'مخصص', labelEn: 'Custom', headerTitle: '', emoji: '📣' },
];

export function autoFillRadarMessage(titleAr: string, summaryAr: string): string {
  return [titleAr.trim(), summaryAr.trim()].filter(Boolean).join('\n\n');
}

export function radarCaptionCharacterCount(headerTitle: string, emoji: string, headline: string, message: string): number {
  return [emoji.trim(), headerTitle.trim(), headline.trim(), message].filter(Boolean).join('\n').length;
}

export function radarTelegramLimit(attachImage: boolean, hasImage: boolean): number {
  return attachImage && hasImage ? 1024 : 4096;
}

export function hasArabicText(value: string): boolean {
  return /[\u0600-\u06FF]/.test(value);
}

export function previewDirection(value: string): 'rtl' | 'ltr' {
  return hasArabicText(value) ? 'rtl' : 'ltr';
}