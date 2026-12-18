import {
  addNotificationLogWithRuntime,
  hideNotificationWithRuntime,
  toggleNotificationCollectionWithRuntime,
} from '../application/notifications.js';

/**
 * ui/notification-history
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'ui/notification-history';

export function install($game) {
  // Original statement 774, HTML line 51236
  $game.defineFunction('隐藏通知', function 隐藏通知(通知元素) {
    return hideNotificationWithRuntime($game, 通知元素);
  });

  // Original statement 775, HTML line 51249
  $game.defineFunction('添加日志', function 添加日志(内容, 类型 = '信息') {
    return addNotificationLogWithRuntime($game, 内容, 类型);
  });

  // Original statement 776, HTML line 51260
  $game.defineFunction('收纳通知', function 收纳通知() {
    return toggleNotificationCollectionWithRuntime($game);
  });
}
