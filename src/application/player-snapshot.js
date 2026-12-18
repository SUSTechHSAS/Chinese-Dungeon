import { reconcileSnapshotPosition } from './move-prediction.js';
import { runLocalCraftingOperation } from './player-crafting.js';
import { applyPlayerSnapshot } from '../features/player/snapshot.js';
import { showSnapshotAttributeFeedback, refreshSnapshotResourceBars } from '../ui/player/snapshot-bars.js';
import { restoreLocalPlayerSnapshotItem, prepareLocalPetReferences } from './pet-snapshot.js';
import { getLocalActor } from './actor-directory.js';
import { refreshPartyPanelAfterSelfUpdate } from './remote-player-presence.js';
import { markLocalIlluminationStale } from './lighting.js';

const localScopes = new WeakMap();

function localSnapshotScope(runtime) {
  if (!localScopes.has(runtime)) {
    const actor = getLocalActor(runtime);
    const view = {
      get document() {
        return runtime.platform.document;
      },
      get initialEnergy() {
        return runtime.state.game.自定义全局设置.初始能量值;
      },
      getDamageEffect: () => runtime.rules.indicators.触发扣血特效,
      getShowHUD: () => runtime.rules.input.触发HUD显示,
      getFloatingText: () => runtime.rules.effects.显示浮动文字,
    };
    const effects = {
      isDeathVisible: () => runtime.state.ui.死亡界面已显示,
      getLighting: () => () => markLocalIlluminationStale(runtime),
      getMinimap: () => runtime.rules.minimap.绘制小地图,
      getViewport: () => runtime.rules.camera.更新视口,
      getFusionUpdate: () => (fusion) => {
        runtime.state.game.融合区物品 = fusion.物品.map((record) =>
          record ? runtime.rules.persistence.恢复物品.call(void 0, record, new Map()) : null,
        );
        runtime.state.game.fusionGoldQuantities = fusion.金币数量;
        runLocalCraftingOperation(runtime, 'updateFusionWindow');
        runLocalCraftingOperation(runtime, 'checkFusionRecipe');
      },
      getAttributeFeedback: () => (oldHealth) => showSnapshotAttributeFeedback(actor, oldHealth, view),
      getRestoreItem: () => (record, symbols) =>
        restoreLocalPlayerSnapshotItem(runtime, actor, record, symbols),
      preparePetReferences: (_actor, replacements, projected) =>
        prepareLocalPetReferences(runtime, actor, replacements, projected),
      getRefreshInventory: () => runtime.rules.inventory.更新背包显示,
      getRefreshEquipment: () => runtime.rules.equipment.更新装备显示,
      getDestroyProgress: (_actor, progress) => progress.销毁,
      getStatusType: () => runtime.types.状态效果,
      getRefreshInterface: () => runtime.rules.canvas.更新界面状态,
      getResourceBars: () => () => refreshSnapshotResourceBars(actor, view),
    };
    localScopes.set(runtime, { actor, ports: { effects } });
  }
  return localScopes.get(runtime);
}

/** selfUpdate addresses only the connected local player; socket IDs never resolve actor contexts. */
export function applyLocalPlayerSnapshot(runtime, snapshot) {
  const { actor, ports } = localSnapshotScope(runtime);
  const result = applyPlayerSnapshot(actor, reconcileSnapshotPosition(runtime, actor, snapshot), ports);
  refreshPartyPanelAfterSelfUpdate(runtime, snapshot);
  return result;
}
