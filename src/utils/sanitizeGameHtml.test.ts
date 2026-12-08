import { describe, expect, it } from 'vitest';
import { sanitizeGameHtml } from './sanitizeGameHtml';

describe('sanitizeGameHtml', () => {
  it('accepts a complete small HTML5 game', () => {
    const result = sanitizeGameHtml(
      '<html><head></head><body><canvas id="game"></canvas><script>console.log("ok")</script></body></html>'
    );

    expect(result.ok).toBe(true);
    expect(result.sanitizedHtml).toContain('Content-Security-Policy');
  });

  it('rejects missing canvas or script', () => {
    const result = sanitizeGameHtml('<html><head></head><body><div>Game</div></body></html>');

    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toContain('Missing playable');
  });

  it('neutralizes parent window access', () => {
    const result = sanitizeGameHtml(
      '<html><head></head><body><canvas></canvas><script>window.parent.postMessage("x", "*")</script></body></html>'
    );

    expect(result.sanitizedHtml).not.toContain('window.parent');
  });
});
