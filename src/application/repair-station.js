import { executeRepair, selectRepairableItems } from '../features/crafting/repair.js';
import {
  closeRepairStationPanel,
  getSelectedRepairSelection,
  openRepairStationPanel,
} from '../ui/crafting/repair-station.js';

import { closeRepairPanelForActor, rememberReforgeOverlay, rememberReforgeStation } from './reforging.js';
import { getLocalActor } from './actor-directory.js';
import { requestNetworkRepair } from './network-repair-interactions.js';
import { getItemOwner } from '../features/items/ownership.js';

export const id = 'application/repair-station';
const localPanels = new WeakMap();

function nativeTarget(runtime, actor, station) {
  // The explicit legacy v1 UI constructs a presentation station, rather than a world instance.
  if (runtime.state.network?.联机模式 || station.唯一标识 == null) return null;
  const world = runtime.state.world;
  return {
    world,
    dungeon: world.地牢,
    floor: world.当前层数,
    id: station.唯一标识,
    data: station.自定义数据,
    carried: actor.inventory.get(station.唯一标识) === station,
    x: station.x,
    y: station.y,
    position: actor.position,
    origin: { ...actor.position },
  };
}

function targetCurrent(runtime, actor, station, target) {
  if (!target) return true;
  return (
    (!getItemOwner(station) || getItemOwner(station) === actor) &&
    runtime.state.world === target.world &&
    target.world.地牢 === target.dungeon &&
    target.world.当前层数 === target.floor &&
    station.唯一标识 === target.id &&
    station.自定义数据 === target.data &&
    actor.position === target.position &&
    actor.position.x === target.origin.x &&
    actor.position.y === target.origin.y &&
    (target.carried
      ? actor.inventory.get(target.id) === station
      : station.x === target.x &&
        station.y === target.y &&
        target.dungeon[target.y]?.[target.x]?.关联物品 === station)
  );
}

function requireLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Repair station operation requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Repair station only has the existing local-player capability');
  return actor;
}

function createCapabilities(runtime) {
  return {
    getInventory(actor) {
      requireLocalActor(runtime, actor);
      return actor.inventory;
    },
    isWeapon(actor, item) {
      requireLocalActor(runtime, actor);
      return item instanceof runtime.types.武器类;
    },
    isArmor(actor, item) {
      requireLocalActor(runtime, actor);
      return item instanceof runtime.types.防御装备类;
    },
    calculateCost(actor, station, item) {
      requireLocalActor(runtime, actor);
      return station.计算修复消耗(item);
    },
    isTemporalCompass(actor, item) {
      requireLocalActor(runtime, actor);
      return item instanceof runtime.types.时空罗盘;
    },
    deductGold(actor, amount) {
      requireLocalActor(runtime, actor);
      return Reflect.apply(runtime.rules.reforging.扣除金币, void 0, [amount]);
    },
    notify(actor, ...args) {
      requireLocalActor(runtime, actor);
      return Reflect.apply(runtime.rules.notifications.显示通知, void 0, args);
    },
    closePanel(actor) {
      requireLocalActor(runtime, actor);
      const panel = localPanels.get(runtime);
      if (panel) panel.closed = true;
      return closeRepairPanelForActor(runtime, actor, panel?.attributes);
    },
    updateInventory(actor) {
      requireLocalActor(runtime, actor);
      return Reflect.apply(runtime.rules.inventory.更新背包显示, void 0, []);
    },
    updateEquipment(actor) {
      requireLocalActor(runtime, actor);
      return Reflect.apply(runtime.rules.equipment.更新装备显示, void 0, []);
    },
  };
}

function decrementLocalMovement(runtime, actor, attributes) {
  requireLocalActor(runtime, actor);
  attributes.允许移动--;
  attributes.允许移动 = Math.max(0, attributes.允许移动);
}

function closeLocalRepairPanel(runtime) {
  const panel = localPanels.get(runtime);
  const actor = getLocalActor(runtime),
    attributes = panel?.attributes ?? actor.attributes;
  if (panel) panel.closed = true;
  closeRepairStationPanel(
    {
      getDocument: () => runtime.platform.document,
      setTimeout: (callback, delay) => runtime.platform.setTimeout.call(void 0, callback, delay),
    },
    () => decrementLocalMovement(runtime, actor, attributes),
  );
}

function showLocalRepairPanel(runtime, actor, station) {
  requireLocalActor(runtime, actor);
  const network = requestNetworkRepair(runtime, actor, station);
  if (network !== null) return network;
  const previous = localPanels.get(runtime);
  if (previous?.overlay?.parentNode) return previous.closed ? false : previous.overlay;
  const target = nativeTarget(runtime, actor, station);
  if (!targetCurrent(runtime, actor, station, target)) return false;
  const panel = {
    station,
    actor,
    inventory: actor.inventory,
    attributes: actor.attributes,
    target,
    overlay: null,
    closed: false,
    busy: false,
  };
  localPanels.set(runtime, panel);
  rememberReforgeStation(runtime, station);
  if (runtime.state.ui.界面可见性.背包) runtime.rules.inventory.切换背包显示.call(void 0);
  actor.attributes.允许移动++;

  const capabilities = createCapabilities(runtime);
  const overlay = openRepairStationPanel(station, () => selectRepairableItems(actor, capabilities), {
    getDocument: () => runtime.platform.document,
    requestAnimationFrame: (callback) => runtime.platform.requestAnimationFrame.call(void 0, callback),
    calculateCost: (item) => capabilities.calculateCost(actor, station, item),
    getCloseHandler: () => () => {
      panel.closed = true;
      return closeRepairPanelForActor(runtime, actor, panel.attributes);
    },
    execute: (repairStation) => executeLocalRepair(runtime, actor, repairStation),
  });
  panel.overlay = overlay;
  rememberReforgeOverlay(runtime, overlay);
  return overlay;
}

function executeLocalRepair(runtime, actor, station) {
  requireLocalActor(runtime, actor);
  if (
    runtime.state.network?.联机模式 &&
    (runtime.session?.ready === false || runtime.session?.protocol?.enabled)
  )
    return false;
  const panel = localPanels.get(runtime);
  if (!panel && station.唯一标识 != null) return false;
  if (
    panel &&
    (panel.closed ||
      panel.busy ||
      panel.station !== station ||
      actor.inventory !== panel.inventory ||
      actor.attributes !== panel.attributes ||
      !targetCurrent(runtime, actor, station, panel.target))
  )
    return false;
  if (panel) panel.busy = true;
  try {
    const selection = getSelectedRepairSelection(() => runtime.platform.document);
    // Real native items have stable IDs. Retained DOM nodes cannot repair an item already handed away.
    if (selection?.item?.唯一标识 != null && actor.inventory.get(selection.item.唯一标识) !== selection.item)
      return false;
    if (selection?.item && getItemOwner(selection.item) && getItemOwner(selection.item) !== actor)
      return false;
    if (station.唯一标识 != null && !(station.自定义数据.get('耐久') > 0)) {
      if (panel) panel.closed = true;
      closeRepairPanelForActor(runtime, actor, panel?.attributes);
      runtime.rules.notifications.显示通知.call(void 0, '修复台的能量已经耗尽！', '错误');
      return false;
    }
    return executeRepair(actor, station, selection, createCapabilities(runtime));
  } finally {
    if (panel) panel.busy = false;
  }
}

export function install($game) {
  // Original statement 778, HTML line 51298
  $game.defineFunction('显示修复界面', function 显示修复界面(station, actor = getLocalActor($game)) {
    return showLocalRepairPanel($game, actor, station);
  });

  // Original statement 779, HTML line 51380
  $game.defineFunction('关闭修复界面', function 关闭修复界面() {
    return closeLocalRepairPanel($game);
  });

  // Original statement 780, HTML line 51397
  $game.defineFunction('执行修复', function 执行修复(station, actor = getLocalActor($game)) {
    return executeLocalRepair($game, actor, station);
  });
}
