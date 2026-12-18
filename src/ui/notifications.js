import { showNotificationWithRuntime } from '../application/notifications.js';

/**
 * ui/notifications
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'ui/notifications';

export function install($game) {
  // Original statement 769, HTML line 51059
  $game.defineFunction(
    '显示通知',
    function 显示通知(内容, 类型 = '信息', 强制显示 = false, 持续时间 = 1500, 从服务器 = false) {
      return showNotificationWithRuntime($game, 内容, 类型, 强制显示, 持续时间, 从服务器);
    },
  );
}
