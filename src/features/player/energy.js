/**
 * features/player/energy
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { spendLocalPlayerEnergy } from '../../application/player-resource-commands.js';

export const id = 'features/player/energy';

export function install($game) {
  // Original statement 684, HTML line 45883
  $game.defineFunction('扣除能量', function 扣除能量(能量, 是否卷轴 = false) {
    return spendLocalPlayerEnergy($game, 能量, 是否卷轴);
  });
}
