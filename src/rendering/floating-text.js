import { showFloatingTextWithRuntime } from '../application/floating-text.js';

/**
 * rendering/floating-text
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'rendering/floating-text';

export function install($game) {
  // Original statement 862, HTML line 54919
  $game.defineFunction('显示浮动文字', function 显示浮动文字(内容, x, y, 颜色 = '#ffffff') {
    showFloatingTextWithRuntime($game, 内容, x, y, 颜色);
  });
}
