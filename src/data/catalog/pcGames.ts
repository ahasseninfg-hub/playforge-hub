import { hydratePcVaultEntries } from './pcVaultHelpers';
import { RAW_PC_VAULT_EXPANSION_100 } from './pcVaultExpansion100';
import { RAW_PC_VAULT_ORIGINAL_24 } from './pcVaultOriginal24';

export const PC_VAULT_GAMES = hydratePcVaultEntries([
  ...RAW_PC_VAULT_ORIGINAL_24,
  ...RAW_PC_VAULT_EXPANSION_100,
]);
