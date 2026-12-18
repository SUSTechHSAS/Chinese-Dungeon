import { attemptPlayerInteraction } from '../features/player/interaction-entry.js';

import { assertLocalPlayerActor, runLocalInteractionForRuntime } from './player-interaction.js';
import {
  captureInteractionButton,
  clearInteractionButton,
  clearInventoryHighlights,
  hideTeleportToolPanels,
  highlightInteractionButton,
} from '../ui/input/interaction-editor-mode.js';
import { getLocalActor } from './actor-directory.js';
import { requestNetworkColorSwitch } from './network-color-switches.js';
import { hasNativePlayerAuthority, isNativePlayerInputBlocked } from './network-player-lifecycle.js';
import { selectAdjacentRescueTarget } from '../features/network/rescue-target.js';
import { PARTY_WALK_THROUGH_CAPABILITY } from '../features/network/action-parity.js';
import { movementInputPosition } from '../features/rendering/movement-animation.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  return {
    isDeathScreenVisible: () => runtime.state.ui.死亡界面已显示,
    selectActor: (actor) =>
      actor === undefined ? getLocalActor(runtime) : assertLocalPlayerActor(runtime, actor),
    isOnline: () => runtime.state.network.联机模式,
    sendInteraction: () => runtime.session.send('playerAction', { type: 'interact' }),
    canInterruptAutoMove: () => runtime.state.game.游戏设置.自动移动可打断,
    stopAutoMove: () => runtime.rules.automove.停止自动移动.call(void 0),
    isMapEditor: () => runtime.state.game.游戏状态 === '地图编辑器',
    captureInteractionButton: () => captureInteractionButton(runtime.platform.document),
    getEditorMode: () => runtime.state.editor.编辑器状态.模式,
    setEditorMode: (mode) => {
      runtime.state.editor.编辑器状态.模式 = mode;
    },
    setOldEditorMode: (mode) => {
      runtime.state.editor.旧编辑器状态 = mode;
    },
    notify: (message, severity) => runtime.rules.notifications.显示通知.call(void 0, message, severity),
    clearInteractionButton,
    hideTeleportToolPanels: () => hideTeleportToolPanels(runtime.platform.document),
    highlightInteractionButton,
    clearEditorSelection: () => {
      runtime.state.editor.编辑器状态.当前选中 = null;
    },
    clearInventoryHighlights: () => clearInventoryHighlights(runtime.platform.document),
    draw: () => runtime.rules.renderer.绘制.call(void 0),
    updateEditorQuickAccess: () => runtime.rules.editor.更新编辑器快速访问栏.call(void 0),
    interactWithWorld: (actor) => runLocalInteractionForRuntime(runtime, actor),
  };
}

export function attemptPlayerInteractionWithRuntime(runtime, actor) {
  const native = hasNativePlayerAuthority(runtime);
  if (native && isNativePlayerInputBlocked(runtime)) return false;
  if (
    native ||
    ((runtime.session?.ready === false || runtime.session?.protocol?.enabled) &&
      runtime.state.network?.联机模式)
  ) {
    if (runtime.state.ui.死亡界面已显示) return false;
    const selected = actor === undefined ? getLocalActor(runtime) : assertLocalPlayerActor(runtime, actor);
    if (
      runtime.session?.ready === false ||
      !(selected.attributes.当前生命值 > 0) ||
      selected.attributes.允许移动 > 0
    )
      return false;
    if (runtime.state.game.游戏设置.自动移动可打断) runtime.rules.automove.停止自动移动.call(void 0);
    // A visible nearby downed body takes priority over standing on a colour switch.
    // The public roster only selects the intent; the host independently rechecks contact and HP.
    if (
      native &&
      selectAdjacentRescueTarget(movementInputPosition(selected), runtime.state.network.其他玩家列表, {
        exceptId: runtime.state.network.本地玩家ID,
        allowSameCell: runtime.session?.hasCapability?.(PARTY_WALK_THROUGH_CAPABILITY),
      })
    )
      return runtime.session.send('playerAction', { type: 'interact' }) !== false;
    const requested = requestNetworkColorSwitch(runtime, selected);
    return requested !== null
      ? requested
      : runtime.session.send('playerAction', { type: 'interact' }) !== false;
  }
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return attemptPlayerInteraction(actor, portsByRuntime.get(runtime));
}
