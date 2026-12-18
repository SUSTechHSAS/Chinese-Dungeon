/**
 * world/monster-placement
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import {
  placeGiantWithRuntime,
  placeMonsterInCellWithRuntime,
  placeMonsterInRoomWithRuntime,
  placeMonsterDroppedItemWithRuntime,
} from '../application/monster-placement.js';

export const id = 'world/monster-placement';

export function install($game) {
  // Original statement 998, HTML line 64447
  $game.defineFunction('放置怪物到房间', function 放置怪物到房间(怪物实例, 目标房间) {
    return placeMonsterInRoomWithRuntime($game, 怪物实例, 目标房间);
  });

  // Original statement 761; source retained in content-manifest.json
  $game.defineFunction('怪物放置物品', function 怪物放置物品(物品, x, y, 能否拾起 = false) {
    return placeMonsterDroppedItemWithRuntime($game, 物品, x, y, 能否拾起);
  });

  // Original statement 763; source retained in content-manifest.json
  $game.defineFunction('放置怪物到单元格', function 放置怪物到单元格(怪物, x, y) {
    return placeMonsterInCellWithRuntime($game, 怪物, x, y);
  });

  // Original statement 771; source retained in content-manifest.json
  $game.defineFunction('放置巨人', function 放置巨人(巨人实例, x, y) {
    return placeGiantWithRuntime($game, 巨人实例, x, y);
  });
}
