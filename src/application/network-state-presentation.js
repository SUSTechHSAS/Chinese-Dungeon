import { getLocalActor } from './actor-directory.js';
import { rebaseViewportForActor } from './camera.js';
import { cancelNetworkItemPlacement, refreshNetworkItemPlacement } from './network-item-placement.js';
import { initializeLocalNetworkView } from './network-game-initialization.js';
import { runLocalCraftingOperation } from './player-crafting.js';
import { refreshSnapshotResourceBars } from '../ui/player/snapshot-bars.js';
import { renderTrackingHint } from '../ui/hud/tracking-hint.js';
import { renderPartyPanel } from '../ui/party-panel.js';
import { walkToTeammate } from './remote-player-presence.js';
import { presentNetworkStatuses, presentNetworkDowned } from '../ui/network-state.js';
import { presentNetworkMovement } from './network-movement-presentation.js';
import { presentNetworkEquipmentAnimation } from './network-equipment-animation.js';
import {
  applyLocalWorldUpdateExplosionEvents,
  applyLocalWorldUpdateGridEffects,
  clearLocalWorldUpdateEffects,
} from './world-update-effects.js';
import { showMonsterFeedback, showTeammateFeedback } from './world-feedback.js';
import { summarizeMonsters, diffMonsters } from '../features/network/world-feedback.js';
import { refreshNetworkWarpDialog, hideNetworkWarpDialog } from './network-warp-interactions.js';
import { refreshNetworkShopDialog } from './network-shop-interactions.js';
import { refreshNetworkRepairDialog, cancelNetworkRepairDialog } from './network-repair-interactions.js';
import { refreshNetworkWish, hideNetworkWish } from './network-wishing-well.js';
import { refreshNetworkCleansingStone, hideNetworkCleansingStone } from './network-cleansing-stone.js';
import { refreshNetworkShrine, hideNetworkShrine } from './network-shrine.js';
import { refreshNetworkAltar, hideNetworkAltar } from './network-altars.js';
import { refreshNetworkChallengeStone, hideNetworkChallengeStone } from './network-challenge-stone.js';
import { presentNetworkColorSwitch, cancelNetworkColorSwitch } from './network-color-switches.js';
import { refreshNetworkUpgrade, cancelNetworkUpgrade } from './network-upgrade.js';
import { refreshNetworkTeamRecovery, cancelNetworkTeamRecovery } from './network-team-recovery.js';
import {
  beginNetworkPartyTrade,
  isNetworkPartyTradeRuntime,
  refreshNetworkPartyTrade,
  cancelNetworkPartyTrade,
} from './network-party-trade.js';
import { retireActorStatusEffect } from '../features/player/actor-status-effect.js';
import { PLAYER_EXPLORATION_CAPABILITY } from '../features/network/player-exploration.js';

const pendingMaps = new WeakMap();

function drawNetworkMaps(runtime, full) {
  const draw = () => {
    runtime.rules.minimap.绘制小地图.call(void 0);
    if (runtime.state.render.大地图状态?.可见) runtime.rules.worldMap?.绘制大地图?.call(void 0);
  };
  if (full || runtime.headless || typeof runtime.platform.afterFrame !== 'function') {
    pendingMaps.delete(runtime);
    draw();
    return;
  }
  if (pendingMaps.has(runtime)) return;
  const token = {};
  pendingMaps.set(runtime, token);
  runtime.platform.requestAnimationFrame(() => {
    if (pendingMaps.get(runtime) !== token) return;
    pendingMaps.delete(runtime);
    if (!runtime.disposed && runtime.state.network.联机模式) draw();
  });
}

/** One publication pass per root revision, never a sequence of legacy worldUpdate/selfUpdate handlers. */
export function presentLocalNetworkState(runtime, prepared, message) {
  // A later HUD/DOM failure cannot turn a successfully committed native move into a teleport.
  presentNetworkMovement(runtime, prepared, message);
  const {
    full,
    graphChanged,
    worldChanged,
    explorationChanged,
    positionChanged,
    playersChanged,
    downedChanged,
  } = prepared;
  const actor = getLocalActor(runtime),
    document = runtime.platform.document;
  if (!full) {
    refreshNetworkItemPlacement(runtime, message);
    refreshNetworkWarpDialog(runtime);
    refreshNetworkShopDialog(runtime);
    refreshNetworkRepairDialog(runtime);
    refreshNetworkWish(runtime);
    refreshNetworkCleansingStone(runtime);
    refreshNetworkShrine(runtime);
    refreshNetworkAltar(runtime);
    refreshNetworkChallengeStone(runtime);
    presentNetworkColorSwitch(runtime, message);
    refreshNetworkUpgrade(runtime);
    refreshNetworkTeamRecovery(runtime);
    refreshNetworkPartyTrade(runtime);
  }
  if (full) {
    clearLocalWorldUpdateEffects(runtime);
    cancelNetworkItemPlacement(runtime);
    cancelNetworkUpgrade(runtime);
    cancelNetworkTeamRecovery(runtime);
    cancelNetworkPartyTrade(runtime);
    cancelNetworkRepairDialog(runtime);
    hideNetworkWarpDialog(runtime);
    hideNetworkWish(runtime);
    hideNetworkCleansingStone(runtime);
    hideNetworkShrine(runtime);
    hideNetworkAltar(runtime);
    hideNetworkChallengeStone(runtime);
    cancelNetworkColorSwitch(runtime);
    actor.itemTargetHandler = null;
    if (actor.grappleTimer != null) runtime.platform.clearInterval(actor.grappleTimer);
    actor.grappleTimer = null;
    actor.distanceMap = [];
    const game = runtime.state.game,
      phase = game.游戏状态;
    try {
      if (!prepared.continuous) {
        runtime.rules.menu.隐藏主菜单.call(void 0);
        initializeLocalNetworkView(runtime);
      }
    } finally {
      // Legacy menu setup writes 游戏中. Native life/phase was already committed with the bundle.
      // A view failure or downed reconnect must not overwrite it, nor a replaced game root.
      if (runtime.state.game === game) game.游戏状态 = phase;
    }
  }
  const nextMonsters = runtime.state.world.所有怪物;
  const monstersChanged = prepared.oldMonsters !== nextMonsters;
  if (monstersChanged) {
    const currentMonsters = new Set(nextMonsters);
    for (const monster of prepared.oldMonsters)
      if (!currentMonsters.has(monster)) monster.血条元素?.remove?.();
  }
  if (downedChanged || prepared.endingChanged)
    presentNetworkDowned(document, prepared.self.downed && !prepared.self.ending?.active);
  if (graphChanged) {
    for (const status of prepared.oldStatuses ?? []) {
      if (!actor.statuses.includes(status)) retireActorStatusEffect(status);
    }
    presentNetworkStatuses(actor, prepared.oldStatuses, runtime.types.进度条元素);
    runLocalCraftingOperation(runtime, 'updateFusionWindow');
    runLocalCraftingOperation(runtime, 'checkFusionRecipe');
  }
  if (
    graphChanged ||
    prepared.equipmentPageChanged ||
    message.self?.equipmentPageSize !== undefined ||
    message.self?.equipmentCapacity !== undefined
  )
    runtime.rules.equipment.更新装备显示.call(void 0);
  if (graphChanged || message.self?.inventoryCapacity !== undefined)
    runtime.rules.inventory.更新背包显示.call(void 0);
  presentNetworkEquipmentAnimation(runtime, prepared.equipmentAnimation);
  if (full || message.self?.attributes) refreshSnapshotResourceBars(actor, { document });
  if (prepared.trackingChanged) {
    const tracking = runtime.data.怪物追踪提示;
    if (tracking?.容器元素) renderTrackingHint(() => tracking, () => actor.trackingMonsterCount);
  }
  if (prepared.killsChanged)
    runtime.data.击杀提示?.更新({ 内容: `已击杀怪物：${runtime.state.world.已击杀怪物数}` });
  if (playersChanged || positionChanged)
    renderPartyPanel(
      document,
      runtime.state.network.其他玩家列表,
      actor.position,
      (id) => walkToTeammate(runtime, id),
      isNetworkPartyTradeRuntime(runtime) ? (id) => beginNetworkPartyTrade(runtime, id) : null,
    );
  if (worldChanged || positionChanged || explorationChanged || prepared.previewCameraCorrection) {
    if (full && !prepared.continuous) rebaseViewportForActor(runtime, actor);
    const visual = prepared.visualMoveTarget;
    if (worldChanged || !prepared.previewCameraMatched)
      runtime.rules.camera.更新视口.call(void 0, full && !prepared.continuous, visual?.x, visual?.y);
    runtime.rules.indicators.更新物体指示器.call(void 0);
    if (runtime.session?.hasCapability?.(PLAYER_EXPLORATION_CAPABILITY) !== true)
      runtime.rules.turns.更新洞穴视野.call(void 0);
  }
  if (worldChanged || positionChanged || explorationChanged || playersChanged || prepared.previewRoomsChanged)
    drawNetworkMaps(runtime, full);
  if (full || explorationChanged || message.self?.permanentBuffs || message.self?.profession || message.self?.attributes)
    runtime.rules.canvas.更新界面状态.call(void 0);
  const world = message.world;
  if (!full) {
    if (world && monstersChanged)
      showMonsterFeedback(
        runtime,
        diffMonsters(
          summarizeMonsters(prepared.oldMonsters),
          summarizeMonsters(nextMonsters),
          world.怪物移动事件,
          world.脏单元格,
        ),
      );
    if (playersChanged)
      showTeammateFeedback(runtime, prepared.oldPlayers, runtime.state.network.其他玩家列表);
    const damage = prepared.oldHealth - actor.attributes.当前生命值;
    if (damage > 0 && document.querySelector('.health-bar')) {
      runtime.rules.indicators.触发扣血特效.call(void 0);
      runtime.rules.input.触发HUD显示.call(void 0);
      runtime.rules.effects.显示浮动文字.call(
        void 0,
        `-${damage.toFixed(0)}`,
        actor.position.x,
        actor.position.y,
        '#ff0000',
      );
    }
  }
  if (world?.格子特效事件) applyLocalWorldUpdateGridEffects(runtime, world.格子特效事件);
  if (world?.爆炸特效事件) applyLocalWorldUpdateExplosionEvents(runtime, world.爆炸特效事件);
  runtime.rules.renderer.绘制.call(void 0);
}
