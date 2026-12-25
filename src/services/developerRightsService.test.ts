import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { uploadDeveloperRightsProof } from './developerRightsService';

const mocks = vi.hoisted(() => ({
  bucket: { upload: vi.fn() },
  supabase: { storage: { from: vi.fn() } },
}));

vi.mock('./supabaseClient', () => ({ supabase: mocks.supabase }));

describe('Developer Rights proof upload service', () => {
  beforeEach(() => {
    mocks.bucket.upload.mockReset().mockResolvedValue({ error: null });
    mocks.supabase.storage.from.mockReset().mockReturnValue(mocks.bucket);
  });

  afterEach(() => vi.restoreAllMocks());

  it('uploads an accepted image under a generated private proof path without upsert', async () => {
    const uuid = vi.spyOn(crypto, 'randomUUID').mockReturnValue('4a9ad7e7-9be7-48d0-9080-3d4c37eaed22');
    const file = { type: 'image/png', size: 1024, name: 'dashboard.png' } as File;

    await expect(uploadDeveloperRightsProof(file)).resolves.toBe('proofs/4a9ad7e7-9be7-48d0-9080-3d4c37eaed22.png');
    expect(mocks.supabase.storage.from).toHaveBeenCalledWith('developer-rights-proofs');
    expect(mocks.bucket.upload).toHaveBeenCalledWith(
      'proofs/4a9ad7e7-9be7-48d0-9080-3d4c37eaed22.png',
      file,
      { contentType: 'image/png', upsert: false },
    );
    expect(uuid).toHaveBeenCalledOnce();
  });

  it('rejects invalid files without attempting storage upload', async () => {
    await expect(uploadDeveloperRightsProof({ type: 'image/svg+xml', size: 100 } as File)).rejects.toThrow(/PNG, JPEG, or WebP/);
    expect(mocks.bucket.upload).not.toHaveBeenCalled();
  });
});