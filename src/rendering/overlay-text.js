import { showOverlayTextWithRuntime } from '../application/overlay-text.js';

/** rendering/overlay-text: retain the public effect binding as a thin entry. */
export const id = 'rendering/overlay-text';

export function install($game) {
  // Original statement 934, HTML line 57124
  $game.defineFunction(
    '显示屏显大文字',
    function 显示屏显大文字(内容, 持续时间 = 3000, 字体大小 = '4rem', 颜色 = '#FFFFFF') {
      return showOverlayTextWithRuntime($game, 内容, 持续时间, 字体大小, 颜色);
    },
  );
}
