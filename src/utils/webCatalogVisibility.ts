export function filterVisibleBaseWebGames<T extends { hidden?: boolean }>(games: T[]): T[] {
  return games.filter((game) => game.hidden !== true);
}