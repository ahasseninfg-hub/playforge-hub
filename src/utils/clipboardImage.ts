export type ClipboardImagePurpose = 'cover' | 'screenshot';

export const MAX_GAME_SCREENSHOTS = 10;

const SUPPORTED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
const GENERIC_IMAGE_NAME = /^(?:image|clipboard|pasted-image)(?:[-_ ]\d+)?\.(?:png|jpe?g|webp|gif)$/i;

export function isSupportedClipboardImageType(type: string): boolean {
  return SUPPORTED_IMAGE_TYPES.has(type.toLowerCase());
}

function extensionForType(type: string): string {
  return type.toLowerCase() === 'image/jpeg' ? 'jpg' : type.split('/')[1] || 'png';
}

export function normalizeClipboardImageName(
  file: File,
  purpose: ClipboardImagePurpose,
  index: number,
  timestamp = Date.now(),
): File {
  const name = file.name.trim();
  if (name && !GENERIC_IMAGE_NAME.test(name)) return file;
  const suffix = index > 0 ? `-${index + 1}` : '';
  const normalized = `${purpose}-${timestamp}${suffix}.${extensionForType(file.type)}`;
  return new File([file], normalized, { type: file.type, lastModified: file.lastModified || timestamp });
}

export function extractImageFilesFromTransfer(
  transfer: Pick<DataTransfer, 'items' | 'files'>,
  purpose: ClipboardImagePurpose = 'cover',
  timestamp = Date.now(),
): File[] {
  const itemFiles: File[] = [];
  for (const item of Array.from(transfer.items ?? [])) {
    if (item.kind !== 'file' || !isSupportedClipboardImageType(item.type)) continue;
    const file = item.getAsFile();
    if (file) itemFiles.push(file);
  }

  const files = [...itemFiles];
  const seen = new Set(itemFiles.map((file) => `${file.name}:${file.type}:${file.size}:${file.lastModified}`));
  for (const file of Array.from(transfer.files ?? [])) {
    if (!isSupportedClipboardImageType(file.type)) continue;
    const signature = `${file.name}:${file.type}:${file.size}:${file.lastModified}`;
    if (seen.has(signature)) continue;
    seen.add(signature);
    files.push(file);
  }

  return files.map((file, index) => normalizeClipboardImageName(file, purpose, index, timestamp));
}

export type ClipboardReadableItem = Pick<ClipboardItem, 'types' | 'getType'>;

export async function extractImageFilesFromClipboardItems(
  items: readonly ClipboardReadableItem[],
  purpose: ClipboardImagePurpose = 'cover',
  timestamp = Date.now(),
): Promise<File[]> {
  const files: File[] = [];
  for (const item of items) {
    for (const type of item.types) {
      if (!isSupportedClipboardImageType(type)) continue;
      try {
        const blob = await item.getType(type);
        files.push(new File([blob], `${purpose}-${timestamp}-${files.length + 1}.${extensionForType(type)}`, {
          type,
          lastModified: timestamp,
        }));
      } catch {
        // A clipboard item may advertise an image type that the browser will not expose.
      }
    }
  }
  return files;
}

export type FormImagePasteTarget = ClipboardImagePurpose;

export function resolveFormImagePasteTarget(
  explicitTarget: FormImagePasteTarget | null,
  coverIsSet: boolean,
  screenshotsAvailable: boolean,
): FormImagePasteTarget {
  if (explicitTarget === 'cover') return 'cover';
  if (explicitTarget === 'screenshot') return screenshotsAvailable ? 'screenshot' : 'cover';
  return coverIsSet && screenshotsAvailable ? 'screenshot' : 'cover';
}

export function routeClipboardImagePaste(
  transfer: Pick<DataTransfer, 'items' | 'files'>,
  target: FormImagePasteTarget,
  handlers: { onCover: (file: File) => void; onScreenshots?: (files: File[]) => void },
  preventDefault: () => void,
  timestamp = Date.now(),
): boolean {
  const files = extractImageFilesFromTransfer(transfer, target, timestamp);
  if (files.length === 0) return false;

  preventDefault();
  if (target === 'screenshot' && handlers.onScreenshots) handlers.onScreenshots(files);
  else handlers.onCover(files[0]);
  return true;
}

export function appendScreenshotUrls(
  existing: readonly string[],
  additions: readonly string[],
  maximum = MAX_GAME_SCREENSHOTS,
): { screenshots: string[]; rejectedCount: number } {
  const available = Math.max(0, maximum - existing.length);
  const accepted = additions.slice(0, available);
  return { screenshots: [...existing, ...accepted], rejectedCount: additions.length - accepted.length };
}

function formatBytes(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(2)} MB`
    : `${Math.round(bytes / 1024)} KB`;
}

export function formatCompressionStats(originalSize: number, compressedSize: number): string {
  const safeOriginal = Math.max(0, originalSize);
  const safeCompressed = Math.max(0, compressedSize);
  const rawChange = safeOriginal > 0 ? ((safeCompressed - safeOriginal) / safeOriginal) * 100 : 0;
  const roundedChange = Math.round(rawChange);
  const change = roundedChange === 0 ? '0%' : `${roundedChange > 0 ? '+' : ''}${roundedChange}%`;
  return `${formatBytes(safeOriginal)} → ${formatBytes(safeCompressed)} (${change})`;
}