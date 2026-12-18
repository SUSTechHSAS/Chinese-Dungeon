import {
  closeLocalTeleportMenu,
  deleteLocalTeleportPoint,
  executeLocalTeleportPoint,
  openLocalTeleportMenu,
  refreshLocalTeleportMenu,
  saveLocalTeleportPoint,
} from '../../application/local-teleport.js';

/**
 * features/teleport/controller
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'features/teleport/controller';

export function install($game) {
  // Original statement 625, HTML line 42103
  $game.defineFunction('保存传送点', function 保存传送点() {
    return saveLocalTeleportPoint($game);
  });

  // Original statement 626, HTML line 42157
  $game.defineFunction('打开传送菜单', function 打开传送菜单() {
    return openLocalTeleportMenu($game);
  });

  // Original statement 627, HTML line 42225
  $game.defineFunction('刷新传送菜单', function 刷新传送菜单() {
    return refreshLocalTeleportMenu($game);
  });

  // Original statement 628, HTML line 42302
  $game.defineFunction('关闭传送菜单', function 关闭传送菜单() {
    return closeLocalTeleportMenu($game);
  });

  // Original statement 629, HTML line 42315
  $game.defineFunction('执行传送', function 执行传送(目标点标识) {
    return executeLocalTeleportPoint($game, 目标点标识);
  });

  // Original statement 630, HTML line 42378
  $game.defineFunction('删除传送点', function 删除传送点(目标点标识) {
    return deleteLocalTeleportPoint($game, 目标点标识);
  });
}
