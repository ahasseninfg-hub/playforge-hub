export function formatPlaytimeLabel(label: string, lang: 'ar' | 'en'): string {
  if (lang !== 'ar') return label;

  const normalized = label.trim();
  if (/^endless$/i.test(normalized)) return 'لا نهائي';

  const range = normalized.match(/^(\d+)\s*-\s*(\d+)\s*min$/i);
  if (range) return `${range[1]}-${range[2]} دقيقة`;

  const plus = normalized.match(/^(\d+)\s*\+\s*min$/i);
  if (plus) return `+${plus[1]} دقيقة`;

  const minutes = normalized.match(/^(\d+)\s*min$/i);
  if (minutes) return `${minutes[1]} دقيقة`;

  return label;
}