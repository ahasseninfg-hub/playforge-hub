import { describe, expect, it, vi } from 'vitest';
import {
  appendScreenshotUrls,
  extractImageFilesFromClipboardItems,
  extractImageFilesFromTransfer,
  formatCompressionStats,
  resolveFormImagePasteTarget,
  routeClipboardImagePaste,
} from './clipboardImage';

const imageFile = (name = 'image.png', type = 'image/png') => new File(['pixel'], name, { type });

function transferWithItems(items: Array<{ kind: string; type: string; getAsFile: () => File | null }>, files: File[] = []) {
  return { items, files } as unknown as DataTransfer;
}

describe('shared clipboard image handling', () => {
  it('extracts multiple supported image items and normalizes generic filenames uniquely', () => {
    const files = extractImageFilesFromTransfer(transferWithItems([
      { kind: 'file', type: 'image/png', getAsFile: () => imageFile('image.png') },
      { kind: 'file', type: 'image/jpeg', getAsFile: () => imageFile('image.jpeg', 'image/jpeg') },
      { kind: 'string', type: 'text/plain', getAsFile: () => null },
    ]), 'screenshot', 1234);

    expect(files.map((file) => file.name)).toEqual(['screenshot-1234.png', 'screenshot-1234-2.jpg']);
    expect(files.map((file) => file.type)).toEqual(['image/png', 'image/jpeg']);
  });

  it('falls back to clipboardData.files and ignores plain text and unsupported image types', () => {
    const files = extractImageFilesFromTransfer(transferWithItems([
      { kind: 'string', type: 'text/plain', getAsFile: () => null },
      { kind: 'file', type: 'image/svg+xml', getAsFile: () => imageFile('vector.svg', 'image/svg+xml') },
    ], [imageFile('clipboard.webp', 'image/webp'), imageFile('vector.svg', 'image/svg+xml')]), 'cover', 42);
    expect(files).toHaveLength(1);
    expect(files[0].name).toBe('cover-42.webp');

    const plainText = transferWithItems([{ kind: 'string', type: 'text/plain', getAsFile: () => null }]);
    const preventDefault = vi.fn();
    const onCover = vi.fn();
    expect(routeClipboardImagePaste(plainText, 'cover', { onCover }, preventDefault, 1)).toBe(false);
    expect(preventDefault).not.toHaveBeenCalled();
    expect(onCover).not.toHaveBeenCalled();
  });

  it('merges item and file-list images without inserting clipboard duplicates twice', () => {
    const first = imageFile('image.png');
    const second = new File(['second'], 'second.png', { type: 'image/png' });
    const files = extractImageFilesFromTransfer(transferWithItems([
      { kind: 'file', type: 'image/png', getAsFile: () => first },
    ], [first, second]), 'screenshot', 99);

    expect(files.map((file) => file.name)).toEqual(['screenshot-99.png', 'second.png']);
  });

  it('extracts image blobs from the async Clipboard API', async () => {
    const item = {
      types: ['text/plain', 'image/png'],
      getType: vi.fn(async () => new Blob(['image'], { type: 'image/png' })),
    };
    const result = await extractImageFilesFromClipboardItems([item], 'cover', 456);
    expect(result).toHaveLength(1);
    expect(result[0].name).toBe('cover-456-1.png');
  });

  it('routes image paste to the explicit target or chooses cover then screenshots automatically', () => {
    expect(resolveFormImagePasteTarget(null, false, true)).toBe('cover');
    expect(resolveFormImagePasteTarget(null, true, true)).toBe('screenshot');
    expect(resolveFormImagePasteTarget('cover', true, true)).toBe('cover');
    expect(resolveFormImagePasteTarget('screenshot', true, false)).toBe('cover');

    const transfer = transferWithItems([{ kind: 'file', type: 'image/png', getAsFile: () => imageFile() }]);
    const onCover = vi.fn();
    const onScreenshots = vi.fn();
    const preventDefault = vi.fn();
    expect(routeClipboardImagePaste(transfer, 'screenshot', { onCover, onScreenshots }, preventDefault, 77)).toBe(true);
    expect(preventDefault).toHaveBeenCalledOnce();
    expect(onScreenshots).toHaveBeenCalledOnce();
    expect(onScreenshots.mock.calls[0][0][0].name).toBe('screenshot-77.png');
    expect(onCover).not.toHaveBeenCalled();
  });

  it('appends screenshots without losing existing entries and enforces the maximum', () => {
    expect(appendScreenshotUrls(['old-a', 'old-b'], ['new-a', 'new-b'], 3)).toEqual({
      screenshots: ['old-a', 'old-b', 'new-a'],
      rejectedCount: 1,
    });
    expect(appendScreenshotUrls(['a', 'b'], ['c'], 2)).toEqual({ screenshots: ['a', 'b'], rejectedCount: 1 });
  });

  it('formats compression changes in LTR and reports the real percentage without negative zero', () => {
    expect(formatCompressionStats(45 * 1024, 41 * 1024)).toBe('45 KB → 41 KB (-9%)');
    expect(formatCompressionStats(1000, 999)).toBe('1 KB → 1 KB (0%)');
    expect(formatCompressionStats(40 * 1024, 45 * 1024)).toBe('40 KB → 45 KB (+13%)');
  });
});