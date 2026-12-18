import { createItemMovementAnimationWithRuntime } from '../application/item-animation.js';

/**
 * rendering/item-animation
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'rendering/item-animation';

export function install($game) {
  // Original statement 1023, HTML line 66489
  $game.defineFunction(
    '创建并播放物品移动动画',
    function 创建并播放物品移动动画(起始元素, 获取目标元素的函数) {
      return createItemMovementAnimationWithRuntime($game, 起始元素, 获取目标元素的函数);
    },
  );
}
