export const MAX_ADMIN_COVER_UPLOAD_BYTES = 20 * 1024 * 1024;

const SUPPORTED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

export type AdminCoverFileValidation = 'unsupported_type' | 'empty_file' | 'too_large' | null;

export function validateAdminCoverFile(file: Pick<File, 'type' | 'size'>): AdminCoverFileValidation {
  if (!SUPPORTED_IMAGE_TYPES.has(file.type)) return 'unsupported_type';
  if (file.size <= 0) return 'empty_file';
  if (file.size > MAX_ADMIN_COVER_UPLOAD_BYTES) return 'too_large';
  return null;
}

export function isSafeAdminCoverUrl(value: string): boolean {
  if (!value.trim()) return true;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:'
      && !url.username
      && !url.password
      && (!url.port || url.port === '443')
      && !/iframe|embed/i.test(`${url.hostname}${url.pathname}`);
  } catch {
    return false;
  }
}

export function getImageFileFromTransfer(transfer: Pick<DataTransfer, 'items' | 'files'>): File | null {
  for (const item of Array.from(transfer.items ?? [])) {
    if (item.kind !== 'file' || !SUPPORTED_IMAGE_TYPES.has(item.type)) continue;
    const file = item.getAsFile();
    if (file) return file;
  }
  return Array.from(transfer.files ?? []).find((file) => SUPPORTED_IMAGE_TYPES.has(file.type)) ?? null;
}