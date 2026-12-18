import { burstLocalPlayerWeapon, unequipLocalPlayerSlot } from '../../application/player-equipment.js';
import { useLocalEquippedItem } from '../../application/player-item-use.js';
/**
 * features/inventory/equipment-actions
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'features/inventory/equipment-actions';

export function install($game) {
  // Original statement 743, HTML line 49635
  $game.defineFunction('执行连发攻击', function 执行连发攻击(武器实例, 攻击次数, 当前次数 = 0) {
    return burstLocalPlayerWeapon($game, 武器实例, 攻击次数, 当前次数);
  });

  // Original statement 744, HTML line 49654
  $game.defineFunction('使用装备槽物品', function 使用装备槽物品(槽位编号, actor = null) {
    return useLocalEquippedItem($game, 槽位编号, actor);
  });

  // Original statement 745, HTML line 49750
  $game.defineFunction('卸下装备槽物品', function 卸下装备槽物品(槽位编号) {
    return unequipLocalPlayerSlot($game, 槽位编号);
  });
}
