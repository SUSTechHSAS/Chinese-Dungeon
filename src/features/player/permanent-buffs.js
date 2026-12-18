/**
 * features/player/permanent-buffs
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { applyCurrentLocalPermanentBuffs } from '../../application/player-permanent-buffs.js';

export const id = 'features/player/permanent-buffs';

export function install($game) {
  // Original statement 847, HTML line 54640
  $game.defineFunction('应用永久Buffs', function 应用永久Buffs() {
    return applyCurrentLocalPermanentBuffs($game);
  });
}
