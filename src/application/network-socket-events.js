import { installPartyNetwork } from './party.js';
import { prepareNetworkDeveloper } from './network-developer.js';
import { applyLocalPlayerSnapshot } from './player-snapshot.js';
import { applyLocalActivePetSnapshot } from './pet-snapshot.js';
import { getLocalWorldUpdateItemPorts } from './world-update-items.js';
import { restoreWorldTimerItems } from '../features/items/network-restoration.js';
import {
  applyLocalMonsterMovementEvents,
  applyLocalPetMovementEvents,
  restoreLocalActiveMonsters,
} from './world-update-entities.js';
import { applyLocalWorldUpdateDirtyCells } from './world-update-cells.js';
import {
  applyLocalGridEffectMessage,
  applyLocalWorldUpdateExplosionEvents,
  applyLocalWorldUpdateGridEffects,
} from './world-update-effects.js';
import { applyLocalRemotePlayerMovement, applyOnlinePlayerSnapshot } from './remote-player-presence.js';
import { showNetworkConfirmation, showNetworkInteractionUI } from './network-interaction-prompts.js';

import { beginLocalNetworkItemPlacement } from './network-item-placement.js';
import { refreshNetworkExitControls } from './network-mode-exit.js';
import { finalizeLocalWorldUpdate } from './world-update-finalizer.js';
import { applyLocalForcedNetworkFloorSwitch, applyLocalNetworkFloorSwitch } from './network-floor-switch.js';
import {
  announceNetworkConnectionAttempt,
  applyNetworkConnected,
  applyNetworkConnectionError,
  applyNetworkDisconnected,
  notifySocketInitializationFailure,
  watchDroppedNetworkActions,
} from './network-connection.js';
import { applyLocalNetworkGameInitialization } from './network-game-initialization.js';
import {
  appendNetworkLogMessage,
  applyNetworkUpgradePhase,
  redrawAfterRemotePlayerMovement,
  showNetworkPlacementInstruction,
  showNetworkNotification,
} from './network-ui-events.js';
import { getLocalActor } from './actor-directory.js';
import { validateServerMessage } from '../features/network/server-messages.js';
import { installNetworkState } from './network-state-bundle.js';
import { normalizeNetworkPlayerCreation } from '../features/network/multiplayer-dialog.js';
import { watchNetworkGameSetupReceipts, updateNetworkStartupProgress } from './network-dialog.js';
import { restoreTimedMonsterReferences } from '../features/persistence/timed-monsters.js';
import { showNetworkProfession } from './network-profession.js';
import { PROFESSION_SELECTION_CAPABILITY } from '../features/network/character-creation.js';

/** Register a server event whose payload is checked before it can touch game state. */
function onServerMessage(runtime, event, handler) {
  runtime.session.on(event, (data, ...rest) => {
    const problem = runtime.session.validatesServerMessages ? null : validateServerMessage(event, data);
    if (problem) {
      runtime.platform.console?.warn?.(`已忽略服务器消息: ${problem}`, data);
      return undefined;
    }
    return handler(data, ...rest);
  });
}

const registeredRuntimes = new WeakSet();

export function initializeNetworkSocket(runtime, url, playerCreation = undefined) {
  // connect owns old transport cleanup while retaining the exact-endpoint ticket
  // and spent sequence. disconnect is an explicit leave, not a reconnect step.
  let creation;
  try {
    creation = normalizeNetworkPlayerCreation(playerCreation);
  } catch (error) {
    notifySocketInitializationFailure(runtime, error);
    return false;
  }
  try {
    announceNetworkConnectionAttempt(runtime, url);
    prepareNetworkDeveloper(runtime);
    watchNetworkGameSetupReceipts(runtime);
    watchDroppedNetworkActions(runtime);
    installPartyNetwork(runtime);
    installNetworkState(runtime);
    // GameSession retains inactive subscriptions. Register before starting the socket,
    // including the control events, so even a synchronous connect cannot be missed.
    if (runtime.session.retainsListeners && !registeredRuntimes.has(runtime))
      registerNetworkSocketListeners(runtime);
    runtime.state.network.socket = runtime.session.connect(url, {
      query: {
        name: runtime.state.network.玩家名称,
      },
      auth: { ...(creation ?? {}), professionSelection: PROFESSION_SELECTION_CAPABILITY },
    });

    runtime.state.network.联机模式 = true;
    refreshNetworkExitControls(runtime);
    if (!runtime.session.retainsListeners) registerNetworkSocketListeners(runtime);
    return true;
  } catch (error) {
    // A failed candidate is retired by GameSession, without an explicit leave. Do not
    // keep the previous socket in UI state or clear the retained native-authority guard.
    runtime.state.network.socket = runtime.session.transport?.socket ?? null;
    notifySocketInitializationFailure(runtime, error);
    return false;
  }
}

function registerNetworkSocketListeners(runtime) {
  onServerMessage(runtime, 'characterCreation', (data) => showNetworkProfession(runtime, data));
  onServerMessage(runtime, 'initGame', (data) => {
    applyLocalNetworkGameInitialization(runtime, data);
  });
  onServerMessage(runtime, 'gameover', (data) => {
    runtime.rules.lifecycle.玩家死亡.call(void 0, data.reason);
  });
  onServerMessage(runtime, 'floorSwitch', (data) => {
    applyLocalNetworkFloorSwitch(runtime, data);
  });
  onServerMessage(runtime, 'worldUpdate', (data) => {
    const worldItemPorts = getLocalWorldUpdateItemPorts(runtime);
    // 1. 更新单元格
    applyLocalWorldUpdateDirtyCells(runtime, data.脏单元格, worldItemPorts);

    // 2. 更新怪物列表
    restoreLocalActiveMonsters(runtime, data.活跃怪物);

    // 3. 更新计时器物品
    const 新计时器 = restoreWorldTimerItems(worldItemPorts, data.计时器物品);
    restoreTimedMonsterReferences(
      { world: runtime.state.world, types: runtime.types },
      {
        地牢数组: runtime.state.world.地牢,
        所有怪物: runtime.state.world.所有怪物,
        所有计时器: 新计时器,
      },
      { 序列化怪物列表: data.活跃怪物, 计时怪物引用: data.计时怪物引用 },
    );
    runtime.state.world.所有计时器 = 新计时器;
    if (data.在线玩家) {
      applyOnlinePlayerSnapshot(runtime, data);
    }

    if (data.怪物移动事件) {
      applyLocalMonsterMovementEvents(runtime, data.怪物移动事件);
    }

    if (data.格子特效事件) {
      applyLocalWorldUpdateGridEffects(runtime, data.格子特效事件);
    }

    if (data.爆炸特效事件) {
      applyLocalWorldUpdateExplosionEvents(runtime, data.爆炸特效事件);
    }

    if (data.活跃宠物) {
      applyLocalActivePetSnapshot(runtime, data.活跃宠物);
    }

    if (data.宠物移动事件) {
      applyLocalPetMovementEvents(runtime, data.宠物移动事件);
    }

    finalizeLocalWorldUpdate(runtime, data);
  });

  onServerMessage(runtime, 'gridEffect', (data) => {
    applyLocalGridEffectMessage(runtime, data);
  });

  onServerMessage(runtime, 'playerMoved', (data) => {
    applyLocalRemotePlayerMovement(runtime, data);
    redrawAfterRemotePlayerMovement(runtime);
  });

  onServerMessage(runtime, 'notification', (data) => {
    showNetworkNotification(runtime, data);
  });
  onServerMessage(runtime, 'logging', (data) => {
    appendNetworkLogMessage(runtime, data);
  });
  onServerMessage(runtime, 'selfUpdate', (data) => {
    applyLocalPlayerSnapshot(runtime, data);
  });

  runtime.session.on('startUpgradePhase', (data) => {
    applyNetworkUpgradePhase(runtime, data);
  });

  onServerMessage(runtime, 'forceClientFloorSwitch', (data) => {
    // 收到服务端强制切换信号，执行视觉转场
    // 此时数据已经通过 worldUpdate 同步，只需要做视觉效果
    applyLocalForcedNetworkFloorSwitch(runtime, data);
  });

  onServerMessage(runtime, 'startPlacement', (data) => {
    if (beginLocalNetworkItemPlacement(runtime, getLocalActor(runtime), data.id, data))
      showNetworkPlacementInstruction(runtime);
  });

  onServerMessage(runtime, 'openConfirm', (data) => {
    showNetworkConfirmation(runtime, data);
  });

  onServerMessage(runtime, 'openUI', (data) => {
    showNetworkInteractionUI(runtime, data);
  });

  runtime.session.on('connect', () => {
    applyNetworkConnected(runtime);
  });
  onServerMessage(runtime, 'sessionProgress', (data) => updateNetworkStartupProgress(runtime, data));
  runtime.session.on('connect_error', (err) => {
    applyNetworkConnectionError(runtime, err);
  });

  runtime.session.on('disconnect', (reason) => {
    applyNetworkDisconnected(runtime, reason);
  });
  registeredRuntimes.add(runtime);
}
