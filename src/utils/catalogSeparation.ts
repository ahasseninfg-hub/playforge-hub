import type { ManagedGame } from '../types';

export function isDeveloperSubmittedManagedGame(game: Pick<ManagedGame, 'payload'>): boolean {
  return typeof game.payload?.developerSubmissionId === 'string'
    || (typeof game.payload?.mobileGame === 'object'
      && game.payload.mobileGame !== null
      && !Array.isArray(game.payload.mobileGame)
      && typeof (game.payload.mobileGame as Record<string, unknown>).id === 'string'
      && ((game.payload.mobileGame as Record<string, unknown>).id as string).startsWith('submission-'));
}