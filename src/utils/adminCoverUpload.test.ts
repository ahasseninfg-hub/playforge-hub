import { describe, expect, it } from 'vitest';
import { getImageFileFromTransfer, isSafeAdminCoverUrl, MAX_ADMIN_COVER_UPLOAD_BYTES, validateAdminCoverFile } from './adminCoverUpload';

const file = (type: string, size: number) => ({ type, size }) as File;

describe('admin cover upload validation', () => {
  it('accepts supported image types within the input size limit', () => {
    expect(validateAdminCoverFile(file('image/png', 1024))).toBeNull();
    expect(validateAdminCoverFile(file('image/jpeg', MAX_ADMIN_COVER_UPLOAD_BYTES))).toBeNull();
    expect(validateAdminCoverFile(file('image/webp', 12))).toBeNull();
  });

  it('rejects unsupported, empty, and oversized files', () => {
    expect(validateAdminCoverFile(file('image/gif', 100))).toBe('unsupported_type');
    expect(validateAdminCoverFile(file('image/png', 0))).toBe('empty_file');
    expect(validateAdminCoverFile(file('image/jpeg', MAX_ADMIN_COVER_UPLOAD_BYTES + 1))).toBe('too_large');
  });

  it('allows an empty cover fallback and accepts only safe HTTPS cover URLs', () => {
    expect(isSafeAdminCoverUrl('')).toBe(true);
    expect(isSafeAdminCoverUrl('https://cdn.example.test/game.webp')).toBe(true);
    expect(isSafeAdminCoverUrl('http://cdn.example.test/game.png')).toBe(false);
    expect(isSafeAdminCoverUrl('https://cdn.example.test/embed/game')).toBe(false);
    expect(isSafeAdminCoverUrl('https://user:pass@cdn.example.test/game.png')).toBe(false);
  });

  it('extracts only supported image files from pasted or dropped transfer data', () => {
    const image = file('image/png', 1024);
    const transfer = {
      items: [{ kind: 'file', type: 'image/png', getAsFile: () => image }],
      files: [],
    } as unknown as DataTransfer;
    expect(getImageFileFromTransfer(transfer)).toBe(image);
    expect(getImageFileFromTransfer({ items: [], files: [file('image/gif', 100)] } as unknown as DataTransfer)).toBeNull();
  });
});