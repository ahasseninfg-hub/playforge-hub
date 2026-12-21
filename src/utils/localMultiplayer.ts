export interface LocalMultiplayerCandidate {
  player_mode?: string | null;
  tags?: readonly string[] | null;
}

const LOCAL_MULTIPLAYER_TAG = /^(?:2p|2-player|two-player|local-multiplayer|local multiplayer|split-screen|same-device)$/i;

export function isLocalTwoPlayerGame(game: LocalMultiplayerCandidate): boolean {
  return game.player_mode === 'local_2p' || Boolean(game.tags?.some((tag) => LOCAL_MULTIPLAYER_TAG.test(tag.trim())));
}

export function filterLocalTwoPlayerGames<T extends LocalMultiplayerCandidate>(games: readonly T[]): T[] {
  return games.filter(isLocalTwoPlayerGame);
}