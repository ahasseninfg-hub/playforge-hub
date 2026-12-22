let audioContext: AudioContext | null = null;
const MUTED_STORAGE_KEY = 'playforge_daily_arcade_muted_v1';

export function loadArcadeMutedPreference(): boolean {
  try {
    return localStorage.getItem(MUTED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveArcadeMutedPreference(muted: boolean): void {
  try {
    localStorage.setItem(MUTED_STORAGE_KEY, String(muted));
  } catch {
    // Audio preference is best-effort when storage is unavailable.
  }
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    const AudioContextClass = window.AudioContext;
    if (!AudioContextClass) return null;
    audioContext ??= new AudioContextClass();
    return audioContext;
  } catch {
    return null;
  }
}

export function unlockArcadeAudio(): void {
  const context = getAudioContext();
  if (context?.state === 'suspended') void context.resume().catch(() => undefined);
}

export function getArcadeComboFrequency(combo: number): number {
  const pentatonic = [0, 2, 4, 7, 9];
  const safeCombo = Math.max(0, Math.floor(combo));
  const octave = Math.floor(safeCombo / pentatonic.length);
  return Math.min(1320, 520 * (2 ** octave) * (2 ** (pentatonic[safeCombo % pentatonic.length] / 12)));
}

export function playArcadeTone(muted: boolean, frequency = 520, duration = 0.07): void {
  if (muted || typeof window === 'undefined') return;
  try {
    const context = getAudioContext();
    if (!context) return;
    if (context.state === 'suspended') void context.resume().catch(() => undefined);
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(Math.max(80, Math.min(1800, frequency)), context.currentTime);
    gain.gain.setValueAtTime(0.0001, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.055, context.currentTime + Math.min(0.012, duration / 3));
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + duration);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + duration);
  } catch {
    // Audio is an enhancement; gameplay remains available when browsers block it.
  }
}

export function playArcadeCombo(muted: boolean, combo: number): void {
  playArcadeTone(muted, getArcadeComboFrequency(combo), 0.11);
}

export function playArcadeVictory(muted: boolean): void {
  if (muted || typeof window === 'undefined') return;
  [0, 4, 7, 12].forEach((note, index) => {
    window.setTimeout(() => playArcadeTone(false, 520 * (2 ** (note / 12)), 0.22), index * 75);
  });
}