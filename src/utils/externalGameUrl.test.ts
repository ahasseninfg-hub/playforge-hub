import { describe, expect, it } from 'vitest';
import { getSafeExternalGameUrl } from './externalGameUrl';

describe('getSafeExternalGameUrl', () => {
  it('accepts absolute HTTP and HTTPS game URLs', () => {
    expect(getSafeExternalGameUrl('https://games.example/play')).toBe('https://games.example/play');
    expect(getSafeExternalGameUrl('http://games.example/play')).toBe('http://games.example/play');
  });

  it('rejects unsafe, relative, and malformed URLs', () => {
    expect(getSafeExternalGameUrl('javascript:alert(1)')).toBeNull();
    expect(getSafeExternalGameUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(getSafeExternalGameUrl('ftp://games.example/play')).toBeNull();
    expect(getSafeExternalGameUrl('/play')).toBeNull();
    expect(getSafeExternalGameUrl('')).toBeNull();
    expect(getSafeExternalGameUrl(undefined)).toBeNull();
  });
});