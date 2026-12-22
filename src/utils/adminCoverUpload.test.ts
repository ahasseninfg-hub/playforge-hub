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
    expect(validateAdminCoverFile(file('image/gif', 100))).toBeNull();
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
    const image = new File(['image'], 'game-cover.png', { type: 'image/png' });
    const transfer = {
      items: [{ kind: 'file', type: 'image/png', getAsFile: () => image }],
      files: [],
    } as unknown as DataTransfer;
    expect(getImageFileFromTransfer(transfer)?.name).toBe('game-cover.png');
    expect(getImageFileFromTransfer({ items: [], files: [new File(['gif'], 'copy.gif', { type: 'image/gif' })] } as unknown as DataTransfer)?.type).toBe('image/gif');
  });
});