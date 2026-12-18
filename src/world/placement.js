/**
 * world/placement
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { placeLocalPlayerItemNearRuntime } from '../application/player-item-placement.js';
import {
  isPositionAvailableWithRuntime,
  placeItemInCellWithRuntime,
  placeItemInRoomWithRuntime,
} from '../application/item-placement.js';

export const id = 'world/placement';

export function install($game) {
  // Original statement 646, HTML line 43203
  $game.defineFunction(
    '放置物品到房间',
    function 放置物品到房间(物品实例, 目标房间, 放置物体, 禁用光晕 = false, 特效 = false, 无视怪物 = false) {
      return placeItemInRoomWithRuntime($game, 物品实例, 目标房间, 放置物体, 禁用光晕, 特效, 无视怪物);
    },
  );

  // Original statement 647, HTML line 43248
  $game.defineFunction(
    '放置物品到单元格',
    function 放置物品到单元格(物品实例, x, y, 放置物体, 禁用光晕 = false, 无视怪物 = false) {
      return placeItemInCellWithRuntime($game, 物品实例, x, y, 放置物体, 禁用光晕, 无视怪物);
    },
  );

  // Original statement 648, HTML line 43290
  $game.defineFunction('位置是否可用', function 位置是否可用(x, y, 考虑玩家 = true, 无视怪物 = false) {
    return isPositionAvailableWithRuntime($game, x, y, 考虑玩家, 无视怪物);
  });

  // Original statement 762; source retained in content-manifest.json
  $game.defineFunction('玩家放置物品', function 玩家放置物品(物品, 能否拾起 = false) {
    return placeLocalPlayerItemNearRuntime($game, 物品, 能否拾起);
  });
}
