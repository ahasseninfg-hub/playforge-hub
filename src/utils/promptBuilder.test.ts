import { describe, expect, it } from 'vitest';
import { buildMasterPrompt } from './promptBuilder';

const blueprint = {
  genre: 'Arcade',
  visualStyle: 'Neon Cyberpunk',
  difficulty: 'Balanced Arcade',
  controls: 'Hybrid (Desktop + Mobile Touch Buttons)',
  inGameLanguage: 'en' as const,
  customConcept: 'A quick arena duel',
};

describe('buildMasterPrompt', () => {
  it('adds local two-player controls and score reporting when selected', () => {
    const prompt = buildMasterPrompt(blueprint, 'local_2p', 'Neon Rush');
    expect(prompt).toContain('P1 controls: W/A/S/D');
    expect(prompt).toContain('P2 controls: Arrow Keys');
    expect(prompt).toContain('split-bottom touch controls');
    expect(prompt).toContain("window.playforgeReportScore?.(topScore, 'gameover')");
    expect(prompt).toContain('WEEKLY GAME JAM THEME: Neon Rush');
  });

  it('keeps the existing solo prompt unchanged when optional mode details are omitted', () => {
    const prompt = buildMasterPrompt(blueprint);
    expect(prompt).not.toContain('LOCAL 2-PLAYER MODE');
    expect(prompt).not.toContain('WEEKLY GAME JAM THEME');
  });
});