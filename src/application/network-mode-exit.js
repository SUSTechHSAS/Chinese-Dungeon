import { resetPartyPresence } from './remote-player-presence.js';
import { presentNetworkDowned } from '../ui/network-state.js';
import { updateNetworkConnectionIndicator } from '../ui/network-connection-status.js';

const exits = new WeakMap();
const buttonIds = ['退出联机按钮', '退出联机状态按钮'];

export function refreshNetworkExitControls(runtime) {
  for (const id of buttonIds) {
    const button = runtime.platform.document.getElementById(id);
    if (button) button.style.display = runtime.state.network.联机模式 === true ? '' : 'none';
  }
}

function finishExit(runtime, scope) {
  if (runtime.disposed || scope.finished || runtime.state.network.联机模式 !== true) return;
  scope.finished = true;
  const network = runtime.state.network;
  network.联机模式 = false;
  network.socket = null;
  network.本地玩家ID = null;
  refreshNetworkExitControls(runtime);
  if (scope.leavingPage) return;
  // This is presentation cleanup, not a local respawn/reset or a server save operation.
  runtime.state.game.游戏状态 = '主菜单';
  runtime.state.ui.死亡界面已显示 = false;
  const document = runtime.platform.document;
  document.getElementById('设置菜单')?.classList.remove('显示', '隐藏');
  presentNetworkDowned(document, false);
  resetPartyPresence(runtime);
  updateNetworkConnectionIndicator(document, '已退出联机', 'none');
  runtime.rules.menu.显示主菜单.call(void 0);
}

/** Explicit player departure: GameSession owns leaveSession, tickets and transport teardown. */
export function leaveNetworkMode(runtime) {
  const scope = installNetworkModeExit(runtime);
  if (!scope || runtime.state.network.联机模式 !== true) return false;
  try {
    runtime.session.disconnect();
  } catch (error) {
    runtime.platform.console?.warn?.('退出联机时传输清理失败', error);
  } finally {
    finishExit(runtime, scope);
  }
  return true;
}

export function installNetworkModeExit(runtime) {
  if (runtime.headless || runtime.disposed) return null;
  let scope = exits.get(runtime);
  if (scope) return scope;
  scope = { finished: false, leavingPage: false };
  exits.set(runtime, scope);
  const off = [];
  const on = (target, event, listener) => {
    if (!target) return;
    runtime.dom.on(target, event, listener);
    off.push(() => runtime.dom.off(target, event, listener));
  };
  for (const id of buttonIds)
    on(runtime.platform.document.getElementById(id), 'click', () => leaveNetworkMode(runtime));
  on(runtime.platform.window, 'pagehide', (event) => {
    // Back/forward cache is a resumable outage; a closed/reloaded page explicitly departs.
    if (event.persisted === true) return;
    scope.leavingPage = true;
    leaveNetworkMode(runtime);
  });
  off.push(
    runtime.events.on('session:disconnected', () => finishExit(runtime, scope)),
    runtime.events.on('session:connecting', () => {
      scope.finished = false;
      scope.leavingPage = false;
    }),
  );
  refreshNetworkExitControls(runtime);
  runtime.onDispose?.(() => {
    for (const stop of off) stop?.();
    exits.delete(runtime);
  });
  return scope;
}
