import { generateLevelSignatureWithRuntime } from '../application/level-signatures.js';

/**
 * persistence/level-signatures
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'persistence/level-signatures';

export function install($game) {
  // Original statement 873, HTML line 55513
  $game.defineFunction('生成签名', async function 生成签名(dataString) {
    return generateLevelSignatureWithRuntime($game, dataString);
  });
}
