import { describe, expect, it } from 'vitest';
import { isIosSafari, isStandaloneDisplay, shouldRegisterPwa } from './registerPwa';

describe('PWA capability helpers', () => {
  it('registers only in production browsers with service worker support', () => {
    expect(shouldRegisterPwa(true, true)).toBe(true);
    expect(shouldRegisterPwa(false, true)).toBe(false);
    expect(shouldRegisterPwa(true, false)).toBe(false);
  });

  it('detects Safari on iOS for the Add to Home Screen hint without mislabeling iOS Chrome', () => {
    expect(isIosSafari('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1')).toBe(true);
    expect(isIosSafari('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 CriOS/120.0.0.0 Mobile/15E148 Safari/604.1')).toBe(false);
    expect(isIosSafari('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36')).toBe(false);
  });

  it('recognizes browser and legacy standalone display modes', () => {
    expect(isStandaloneDisplay(true)).toBe(true);
    expect(isStandaloneDisplay(false, true)).toBe(true);
    expect(isStandaloneDisplay(false, false)).toBe(false);
  });

});