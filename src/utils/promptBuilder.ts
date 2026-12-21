import type { GameBlueprint } from '../types';

export const BLUEPRINT_GENRES = [
  'Platformer',
  'Space Shooter',
  'Puzzle',
  'Endless Runner',
  'Retro Arcade',
  'Top-Down Survival',
] as const;

export const BLUEPRINT_STYLES = [
  'Neon Cyberpunk',
  'Retro Pixel Art',
  'Minimalist Geometric',
  'Vibrant Cartoon',
  'Dark Fantasy',
] as const;

export const BLUEPRINT_DIFFICULTIES = [
  'Casual & Relaxed',
  'Balanced Arcade',
  'Hardcore Challenge',
] as const;

export const BLUEPRINT_CONTROLS = [
  'Keyboard (Arrows / WASD)',
  'Mouse & Touch',
  'Hybrid (Desktop + Mobile Touch Buttons)',
] as const;

/**
 * Compiles user blueprint selections into a strict, single-file HTML5 Canvas
 * engineering prompt for Google AI Studio (Gemini).
 */
export function buildMasterPrompt(
  bp: GameBlueprint,
  playerMode: 'single' | 'local_2p' = 'single',
  jamTheme = ''
): string {
  const langInstruction =
    bp.inGameLanguage === 'ar'
      ? 'Arabic (set dir="rtl", lang="ar", render crisp Arabic HUD labels, start button, score, and game-over text inside the canvas/UI)'
      : 'English (clear crisp HUD labels, start button, score, and game-over text)';

  const touchInstruction =
    bp.controls.includes('Touch') || bp.controls.includes('Hybrid')
      ? '- Include clean, responsive on-screen translucent touch controls (D-pad / action buttons) that work smoothly on mobile and mouse pointer events.'
      : '- Implement responsive keyboard controls with smooth key state tracking.';

  const conceptLine = bp.customConcept.trim()
    ? bp.customConcept.trim()
    : `A creative, satisfying ${bp.visualStyle} ${bp.genre} game with escalating challenge and crisp feedback.`;
  const localMultiplayerInstructions = playerMode === 'local_2p'
    ? `
LOCAL 2-PLAYER MODE:
- Both players share one screen. Use unmistakable P1 violet/cyan and P2 gold/amber visual coding.
- P1 controls: W/A/S/D plus Space or F. P2 controls: Arrow Keys plus Enter or /. Call event.preventDefault() for handled arrows and Space so the page never scrolls.
- Add responsive opposite-side or split-bottom touch controls usable by two players on one mobile/tablet screen.
- Show a P1-vs-P2 score HUD, match/round winner banner, and instant rematch button.
- Preserve live calls to window.playforgeReportScore?.(score, 'playing') and report the top score with window.playforgeReportScore?.(topScore, 'gameover') on win/game over.`
    : '';
  const jamThemeInstruction = jamTheme.trim()
    ? `\nWEEKLY GAME JAM THEME: ${jamTheme.trim().slice(0, 180)}`
    : '';

  return `You are a Principal HTML5 Game Engineer. Build a complete, bug-free, visually polished 2D browser game matching this exact specification:

GAME SPECIFICATION:
- Genre: ${bp.genre}
- Visual Art Style: ${bp.visualStyle}
- Pace & Difficulty Curve: ${bp.difficulty}
- Control Scheme: ${bp.controls}
- In-Game UI Language: ${langInstruction}
- Core Concept & Mechanics: ${conceptLine}

STRICT OUTPUT & ARCHITECTURE RULES:
1. Output ONLY a single complete HTML5 document starting with <!DOCTYPE html> and ending with </html>. Do NOT wrap in explanations before or after the HTML.
2. Embed ALL CSS inside <style> and ALL JavaScript inside <script>.
3. ZERO external dependencies: NO external image URLs, NO external audio files, NO CDN scripts or Google Fonts links.
4. Draw all sprites, backgrounds, particles, and animations procedurally using HTML5 <canvas> (or inline SVG).
5. Synthesize satisfying sound effects (shoot, jump, collect, hit, game over) and subtle toggleable audio using the Web Audio API (initialized safely on first user interaction).
6. Include a polished Start Screen (title + brief controls + Play button), Live HUD (Score, High Score via safe try/catch localStorage fallback, Lives/Timer, Sound Mute toggle, Pause toggle), and a Game Over / Victory overlay with an instant Restart button.
${touchInstruction}
7. Viewport & Sandboxed Iframe Compatibility:
   - Use html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; } and dynamically resize the canvas to fill 100% of the viewport cleanly while preserving crisp aspect/scaling.
   - Call e.preventDefault() on ArrowUp, ArrowDown, ArrowLeft, ArrowRight, and Spacebar keydown events so the parent page never scrolls.
   - Do NOT reference window.parent, window.top, or external network requests.${localMultiplayerInstructions}${jamThemeInstruction}`;
}

export const TROUBLESHOOT_PROMPTS = {
  blankScreen:
    'The HTML5 game you generated showed a blank screen or runtime syntax error inside a strict sandboxed iframe (no external scripts, no localStorage if blocked). Wrap localStorage access in try/catch, fix any JS errors, verify canvas sizing on load, and return ONLY the complete fixed <!DOCTYPE html>...</html> document.',
  mobileControls:
    'Update this game so it works effortlessly on touchscreens and narrow viewports. Add responsive on-screen touch buttons (using pointerdown/pointerup/touchstart with passive:false and preventDefault), keep keyboard controls active, and return ONLY the complete updated <!DOCTYPE html>...</html> document.',
  upgradeGraphics:
    'Elevate the visual polish and game feel of this HTML5 Canvas game: add glowing particle effects, subtle screen shake on impacts, smooth easing transitions, richer procedural backgrounds, and crisp Web Audio API sound effects. Keep everything 100% self-contained with zero external URLs and return ONLY <!DOCTYPE html>...</html>.',
};
