import { renderCellEffectWithRuntime, scheduleCellEffectWithRuntime } from '../application/cell-effects.js';

/**
 * rendering/cell-effects
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'rendering/cell-effects';

export function install($game) {
  // Original statement 665, HTML line 44167
  $game.defineFunction('计划显示格子特效', function 计划显示格子特效(路径数组, 颜色 = 'FF0000', 间隔 = 100) {
    return scheduleCellEffectWithRuntime($game, 路径数组, 颜色, 间隔);
  });

  // Original statement 666, HTML line 44189
  $game.defineFunction('显示格子特效', function 显示格子特效(路径, 颜色 = 'FF0000', 间隔 = 100) {
    return renderCellEffectWithRuntime($game, 路径, 颜色, 间隔);
  });
}
