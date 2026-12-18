/**
 * features/player/combat
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { damageLocalPlayer } from '../../application/player-damage.js';
import { updateLocalWeaponCooldowns } from '../../application/player-resource-commands.js';

export const id = 'features/player/combat';

export function install($game) {
  // Original statement 715, HTML line 48452
  $game.defineFunction('伤害玩家', function 伤害玩家(原始攻击力, 伤害来源 = null, 目标玩家 = null) {
    return damageLocalPlayer($game, 原始攻击力, 伤害来源, 目标玩家);
  });

  // Original statement 716, HTML line 48628
  $game.defineFunction('更新武器冷却', function 更新武器冷却() {
    return updateLocalWeaponCooldowns($game);
  });
}
