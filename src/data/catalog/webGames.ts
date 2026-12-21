import { hydrateWebArcadeEntries } from './webArcadeHelpers.js';
import { RAW_WEB_ARCADE_EXPANSION_100 } from './webArcadeExpansion100.js';
import { WEB_ARCADE_ORIGINAL_30 } from './webArcadeOriginal30.js';

export const WEB_ARCADE_GAMES = [
  ...WEB_ARCADE_ORIGINAL_30,
  ...hydrateWebArcadeEntries(RAW_WEB_ARCADE_EXPANSION_100),
];
