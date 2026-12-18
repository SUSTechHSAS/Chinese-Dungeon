import { serializeCell, restoreCell } from '../features/persistence/cells.js';
import { getLocalCellPersistencePorts } from '../application/cell-persistence.js';

/**
 * persistence/cells
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'persistence/cells';

export function install($game) {
  // Original statement 980, HTML line 62374
  $game.defineFunction('序列化单元格', function 序列化单元格(单元格实例, 物品标识映射, 怪物索引映射) {
    return serializeCell(单元格实例, 物品标识映射, 怪物索引映射, getLocalCellPersistencePorts($game));
  });

  // Original statement 981, HTML line 62440
  $game.defineFunction(
    '恢复单元格',
    function 恢复单元格(单元格数据, x, y, 全局物品实例映射, 怪物实例映射, 门实例映射) {
      return restoreCell(
        单元格数据,
        x,
        y,
        全局物品实例映射,
        怪物实例映射,
        门实例映射,
        getLocalCellPersistencePorts($game),
      );
    },
  );
}
