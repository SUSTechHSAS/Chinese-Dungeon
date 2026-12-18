/** Scene copies are shared by portal projections and editor clipboard operations.
 * Their identity/reset policy differs from inventory item cloning. */
import {
  cloneCellWithRuntime,
  cloneEditorItemWithRuntime,
  cloneEditorMonsterWithRuntime,
} from '../application/cell-cloning.js';

export const id = 'world/cell-cloning';

export function install($game) {
  $game.defineFunction('克隆物品编辑器', function 克隆物品编辑器(原始物品) {
    return cloneEditorItemWithRuntime($game, 原始物品);
  });

  $game.defineFunction('克隆怪物编辑器', function 克隆怪物编辑器(原始怪物) {
    return cloneEditorMonsterWithRuntime($game, 原始怪物);
  });

  $game.defineFunction('克隆单元格', function 克隆单元格(原始单元格) {
    return cloneCellWithRuntime($game, 原始单元格);
  });
}
