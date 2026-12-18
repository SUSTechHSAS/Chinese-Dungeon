import { hideNetworkUpgradeTransition } from '../ui/network-event-presentation.js';
import { openNetworkUpgrade } from './network-upgrade.js';
import { deferUntilNetworkTransitionEnds } from './network-transition.js';

export function showNetworkNotification(runtime, data) {
  runtime.rules.notifications.显示通知.call(
    void 0,
    data.content,
    data.type,
    typeof data.force === 'boolean' ? data.force : false,
    Number.isFinite(data.duration) && data.duration >= 0 ? data.duration : 1500,
    true,
  );
}

export function appendNetworkLogMessage(runtime, data) {
  runtime.rules.notifications.添加日志.call(void 0, data.content, data.type);
}

export function redrawAfterRemotePlayerMovement(runtime) {
  runtime.rules.renderer.绘制.call(void 0);
}

export function showNetworkPlacementInstruction(runtime) {
  runtime.rules.notifications.显示通知.call(void 0, '请点击地图位置放置', '信息');
}

export function applyNetworkUpgradePhase(runtime, data) {
  if (runtime.state.network?.联机模式 && runtime.session?.ready === false) return false;
  if (runtime.session?.protocol?.enabled) {
    if (deferUntilNetworkTransitionEnds(runtime, 'upgrade', () => openNetworkUpgrade(runtime, data)))
      return true;
    return openNetworkUpgrade(runtime, data);
  }
  hideNetworkUpgradeTransition(runtime.platform.document);
  runtime.rules.turns.显示升级界面.call(void 0);
}
