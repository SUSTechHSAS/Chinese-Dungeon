import { restoreFloor } from './floor-restoration.js';
import { getLocalFloorRestorationPorts } from '../application/floor-restoration.js';

/**
 * persistence/floors-restore
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'persistence/floors-restore';

export function install($game) {
  // Original statement 987, HTML line 63368
  $game.defineFunction('恢复楼层', function 恢复楼层(层号, 楼层存档数据, 全局物品实例映射, 全局物品标识映射) {
    return restoreFloor(
      getLocalFloorRestorationPorts($game),
      层号,
      楼层存档数据,
      全局物品实例映射,
      全局物品标识映射,
    );
  });
}
