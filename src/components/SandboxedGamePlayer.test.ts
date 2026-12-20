import { describe, expect, it } from 'vitest';
import { validatePlayForgeScoreMessage } from './SandboxedGamePlayer';

describe('SandboxedGamePlayer score message validation', () => {
  const iframeWindow = {};

  it('accepts finite in-range scores only from the active iframe source', () => {
    expect(validatePlayForgeScoreMessage(iframeWindow, {
      type: 'PLAYFORGE_SCORE',
      score: 12.9,
      state: 'playing',
    }, iframeWindow)).toEqual({ score: 12, state: 'playing' });
    expect(validatePlayForgeScoreMessage(iframeWindow, {
      type: 'PLAYFORGE_SCORE',
      score: 0,
      state: 'gameover',
    }, iframeWindow)).toEqual({ score: 0, state: 'gameover' });
  });

  it.each([NaN, Infinity, -1, 1_000_000_001, '42'])('rejects invalid score values: %s', (score) => {
    expect(validatePlayForgeScoreMessage(iframeWindow, {
      type: 'PLAYFORGE_SCORE',
      score,
      state: 'playing',
    }, iframeWindow)).toBeNull();
  });

  it('rejects wrong sources, malformed payloads, and unsupported states', () => {
    expect(validatePlayForgeScoreMessage({}, { type: 'PLAYFORGE_SCORE', score: 1, state: 'playing' }, iframeWindow)).toBeNull();
    expect(validatePlayForgeScoreMessage(iframeWindow, null, iframeWindow)).toBeNull();
    expect(validatePlayForgeScoreMessage(iframeWindow, { type: 'OTHER', score: 1, state: 'playing' }, iframeWindow)).toBeNull();
    expect(validatePlayForgeScoreMessage(iframeWindow, { type: 'PLAYFORGE_SCORE', score: 1, state: 'win' }, iframeWindow)).toBeNull();
  });
});