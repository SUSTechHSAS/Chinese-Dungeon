import { deductInventoryGold } from '../features/inventory/currency.js';
import { closeReforgePanel, executeReforge } from '../features/crafting/reforging-rules.js';
import {
  closeReforgeOverlay,
  getSelectedFusionItems,
  getSelectedRepairableItem,
} from '../ui/crafting/reforging.js';
import { closeRepairStationPanel } from '../ui/crafting/repair-station.js';
import { destroyActorInventoryItem } from './player-items.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';
import { beginWorldActorRepair } from './world-actor-repair.js';
import { openNetworkRepairDialog, requestNetworkRepair } from './network-repair-interactions.js';

const stateByRuntime = new WeakMap();

function state(runtime) {
  let value = stateByRuntime.get(runtime);
  if (!value) {
    value = { station: null, overlay: null, networkData: null };
    stateByRuntime.set(runtime, value);
  }
  return value;
}

function assertLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Reforge operation requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Reforge operation only has the existing local-player capability');
  return actor;
}

export function rememberReforgeStation(runtime, station) {
  state(runtime).station = station;
  return station;
}

export function rememberReforgeOverlay(runtime, overlay) {
  state(runtime).overlay = overlay;
  return overlay;
}

export function rememberNetworkReforge(runtime, data) {
  state(runtime).networkData = data;
  return data;
}

export function clearReforgeState(runtime) {
  const current = state(runtime);
  current.station = null;
  current.overlay = null;
  current.networkData = null;
}

export function closeRepairPanelForActor(runtime, actor, heldAttributes = null) {
  assertLocalActor(runtime, actor);
  const attributes = heldAttributes ?? actor.attributes;
  const opened = state(runtime),
    station = opened.station,
    overlay = opened.overlay;
  return closeRepairStationPanel(
    {
      getDocument: () => runtime.platform.document,
      setTimeout: (callback, delay) => runtime.platform.setTimeout.call(void 0, callback, delay),
    },
    () => {
      attributes.允许移动--;
      attributes.允许移动 = Math.max(0, attributes.允许移动);
      if (opened.station === station && opened.overlay === overlay) clearReforgeState(runtime);
    },
  );
}

// The opened station and overlay are remembered by the adapters that open them; nothing reads or
// writes page globals, so a stale window field cannot select another station.
function currentStation(runtime) {
  return state(runtime).station;
}

function currentOverlay(runtime) {
  return state(runtime).overlay;
}

function currentNetworkData(runtime) {
  return state(runtime).networkData;
}

function createPorts(runtime, actor) {
  const selectedActor = assertLocalActor(runtime, actor);
  return {
    assertActor: (candidate) => assertLocalActor(runtime, candidate),
    ui: {
      getOverlay: () => currentOverlay(runtime),
      clearOverlay: () => {
        state(runtime).overlay = null;
      },
      clearStation: () => {
        state(runtime).station = null;
        state(runtime).networkData = null;
      },
      closeOverlay: (overlay, onClosed) =>
        closeReforgeOverlay(
          overlay,
          { setTimeout: (callback, delay) => runtime.platform.setTimeout.call(void 0, callback, delay) },
          onClosed,
        ),
      getSelectedRepairableItem: () => getSelectedRepairableItem(() => runtime.platform.document),
      getSelectedFusionItems: () => getSelectedFusionItems(() => runtime.platform.document),
    },
    effects: {
      notify: (candidate, ...args) => {
        assertLocalActor(runtime, candidate);
        return runtime.rules.notifications.显示通知.call(void 0, ...args);
      },
      refreshInventory: (candidate) => {
        assertLocalActor(runtime, candidate);
        return runtime.rules.inventory.更新背包显示.call(void 0);
      },
    },
    network: {
      online: Boolean(runtime.state.network.联机模式),
      send: (...args) => runtime.session.send(...args),
      getStationId: () => currentNetworkData(runtime)?.data?.id,
    },
    closeRepair: (candidate) => closeRepairPanelForActor(runtime, candidate),
    station: { getCurrent: () => currentStation(runtime) },
    gold: {
      deduct: (candidate, amount) => {
        assertLocalActor(runtime, candidate);
        return deductInventoryGold(candidate, amount, () => runtime.types.金币);
      },
    },
    inventory: {
      destroy: (candidate, id, direct) => {
        assertLocalActor(runtime, candidate);
        return destroyActorInventoryItem(runtime, candidate, id, direct);
      },
    },
    actor: selectedActor,
  };
}

export function closeReforgeForRuntime(runtime, actor) {
  return closeReforgePanel(assertLocalActor(runtime, actor), createPorts(runtime, actor));
}

export function executeReforgeForRuntime(runtime, actor) {
  assertLocalActor(runtime, actor);
  if (
    runtime.state.network?.联机模式 &&
    (runtime.session?.ready === false || runtime.session?.protocol?.enabled)
  )
    return false;
  return executeReforge(assertLocalActor(runtime, actor), createPorts(runtime, actor));
}

export function useReforgeStationForRuntime(runtime, station, actor) {
  if (isWorldActor(runtime, actor)) return beginWorldActorRepair(runtime, actor, station);
  const selectedActor = assertLocalActor(runtime, actor);
  const network = requestNetworkRepair(runtime, selectedActor, station);
  if (network !== null) return network;
  if (station.自定义数据.get('耐久') <= 0) {
    runtime.rules.notifications.显示通知.call(void 0, '修复台的能量已经耗尽！', '错误');
    return false;
  }
  rememberReforgeStation(runtime, station);
  runtime.rules.reforging.显示修复界面.call(void 0, station, selectedActor);
  return true;
}

export function openNetworkReforgeForRuntime(runtime, data) {
  if (runtime.state.network?.联机模式 && runtime.session?.ready === false) return false;
  if (runtime.session?.protocol?.enabled) return openNetworkRepairDialog(runtime, data);
  const actor = getLocalActor(runtime);
  rememberNetworkReforge(runtime, data);
  const station = new runtime.types.重铸台({
    数据: { 耐久: data.data.durability, 最大耐久: data.data.maxDurability },
  });
  runtime.rules.reforging.显示修复界面.call(void 0, station, actor);
  return station;
}
