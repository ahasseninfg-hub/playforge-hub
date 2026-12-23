import type { ControlBinding, DifficultyLevel, GameControl } from '../types';

export interface OptionalGameDetails {
  controls: GameControl[];
  difficulty?: DifficultyLevel;
  estimated_duration?: string;
}

const EMPTY_DETAILS: OptionalGameDetails = { controls: [] };
const DIFFICULTIES = new Set<DifficultyLevel>(['Easy', 'Medium', 'Hard', 'Variable']);

function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function normalizeControls(value: unknown): GameControl[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    const item = record(entry);
    const key = typeof item.key === 'string' ? item.key.trim().slice(0, 40) : '';
    const action = typeof item.action === 'string' ? item.action.trim().slice(0, 120) : '';
    const actionAr = typeof item.actionAr === 'string' ? item.actionAr.trim().slice(0, 120) : '';
    return key && action ? [{ key, action, ...(actionAr ? { actionAr } : {}) }] : [];
  }).slice(0, 12);
}

function controlsFromLegacy(value: unknown): GameControl[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    const item = record(entry);
    if (!Array.isArray(item.keys)) return [];
    const action = typeof item.actionEn === 'string' ? item.actionEn.trim() : '';
    const actionAr = typeof item.actionAr === 'string' ? item.actionAr.trim() : '';
    if (!action) return [];
    return item.keys.flatMap((key) => typeof key === 'string' && key.trim()
      ? [{ key: key.trim().slice(0, 40), action: action.slice(0, 120), ...(actionAr ? { actionAr: actionAr.slice(0, 120) } : {}) }]
      : []);
  }).slice(0, 12);
}

export function readOptionalGameDetails(value: unknown): OptionalGameDetails {
  const source = record(value);
  const controls = Array.isArray(source.controls)
    ? normalizeControls(source.controls)
    : controlsFromLegacy(source.controls_json);
  const difficulty = DIFFICULTIES.has(source.difficulty as DifficultyLevel)
    ? source.difficulty as DifficultyLevel
    : undefined;
  const durationValue = Object.prototype.hasOwnProperty.call(source, 'estimated_duration')
    ? source.estimated_duration
    : source.playtime_label;
  const estimatedDuration = typeof durationValue === 'string' ? durationValue.trim().slice(0, 100) : '';
  return {
    controls,
    ...(difficulty ? { difficulty } : {}),
    ...(estimatedDuration ? { estimated_duration: estimatedDuration } : {}),
  };
}

export function optionalDetailsToMetadata(details: OptionalGameDetails): Record<string, unknown> {
  const controls = normalizeControls(details.controls);
  const difficulty = DIFFICULTIES.has(details.difficulty as DifficultyLevel) ? details.difficulty : undefined;
  const estimatedDuration = typeof details.estimated_duration === 'string' ? details.estimated_duration.trim().slice(0, 100) : '';
  return {
    controls,
    difficulty: difficulty ?? null,
    estimated_duration: estimatedDuration || null,
  };
}

export function optionalControlsToBindings(controls: GameControl[]): ControlBinding[] {
  return normalizeControls(controls).map(({ key, action, actionAr }) => ({
    keys: [key],
    actionEn: action,
    actionAr: actionAr ?? action,
  }));
}

export function legacyBindingsToOptionalControls(bindings: unknown): GameControl[] {
  return controlsFromLegacy(bindings);
}

export function emptyOptionalGameDetails(): OptionalGameDetails {
  return { ...EMPTY_DETAILS, controls: [] };
}