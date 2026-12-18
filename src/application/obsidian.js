import { collectActorInventoryItem, destroyActorInventoryItem } from './player-items.js';
import {
  removeObsidian,
  tryInteractObsidian,
  updateObsidian,
  useObsidianBlock,
} from '../features/items/obsidian.js';
import { getLocalActor } from './actor-directory.js';
import { ActorDirectory } from '../core/player-directory.js';
import {
  interactWorldActorObsidian,
  removeWorldActorObsidian,
  routesWorldActorObsidian,
  trackWorldActorObsidianReference,
  updateWorldActorObsidian,
  useWorldActorObsidian,
} from './world-actor-obsidian.js';

export const id = 'application/obsidian';

const portsByRuntime = new WeakMap();
const localTargets = new WeakSet();

export function markLocalObsidianInteractionTarget(item, prototype) {
  if (Object.getPrototypeOf(item) === prototype) localTargets.add(item);
}

export function isLocalObsidianInteractionTarget(item) {
  return item != null && localTargets.has(item);
}

function assertLocalActor(runtime, actor) {
  if (!actor) throw new TypeError('Obsidian operation requires an explicit actor');
  if (actor !== getLocalActor(runtime) || runtime.players?.localIsObserver === true)
    throw new TypeError('Obsidian operation requires this runtime local actor');
}

function createPorts(runtime) {
  const world = {};
  Object.defineProperties(world, {
    dungeon: { get: () => runtime.state.world.地牢 },
    size: { get: () => runtime.state.world.地牢大小 },
    timers: {
      get: () => runtime.state.world.所有计时器,
      set: (value) => {
        runtime.state.world.所有计时器 = value;
      },
    },
  });
  const actor = getLocalActor(runtime);
  const data = { cellType: {} };
  Object.defineProperties(data.cellType, {
    item: { get: () => runtime.data.单元格类型.物品 },
  });
  const types = {};
  types.createObsidian = (configuration) => new runtime.types.黑曜石(configuration);
  return {
    actor,
    assertActor: (selectedActor) => assertLocalActor(runtime, selectedActor),
    world,
    data,
    types,
    placement: {
      placeItem: (item, x, y) => runtime.rules.placement.放置物品到单元格.call(void 0, item, x, y),
    },
    generation: {
      findPlacement: (selectedActor, x, y) => {
        assertLocalActor(runtime, selectedActor);
        return runtime.rules.generation.寻找可放置位置.call(void 0, x, y);
      },
    },
    inventory: {
      collect: (selectedActor, item, direct) =>
        collectActorInventoryItem(runtime, selectedActor, item, direct),
      destroy: (selectedActor, id, direct) => destroyActorInventoryItem(runtime, selectedActor, id, direct),
    },
    actorCapabilities: {
      canBreakWalls: (selectedActor) => {
        assertLocalActor(runtime, selectedActor);
        return Boolean(selectedActor.attributes.能挖掘墙壁);
      },
    },
    turns: {
      process: (selectedActor) => {
        assertLocalActor(runtime, selectedActor);
        return runtime.rules.turns.处理回合逻辑.call(void 0);
      },
    },
    effects: {
      notify: (...args) => runtime.rules.notifications.显示通知.call(void 0, ...args),
      refreshInventory: () => runtime.rules.inventory.更新背包显示.call(void 0),
      refreshEquipment: () => runtime.rules.equipment.更新装备显示.call(void 0),
      draw: () => runtime.rules.renderer.绘制.call(void 0),
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function getLocalObsidianPorts(runtime, actor) {
  assertLocalActor(runtime, actor);
  return getPorts(runtime);
}

function routesObsidian(runtime, item) {
  if (
    localTargets.has(item) &&
    (runtime.players instanceof ActorDirectory || runtime.state.network?.联机模式)
  )
    trackWorldActorObsidianReference(runtime, item);
  return routesWorldActorObsidian(runtime, item);
}

export function useObsidianBlockForRuntime(runtime, item, actor) {
  if (routesObsidian(runtime, item)) return useWorldActorObsidian(runtime, actor, item).used;
  return useObsidianBlock(item, actor, getLocalObsidianPorts(runtime, actor));
}

export function tryInteractObsidianForRuntime(runtime, item, actor) {
  if (routesObsidian(runtime, item)) {
    const processTurn =
      actor === getLocalActor(runtime) && !runtime.players?.localIsObserver
        ? (selected) => {
            assertLocalActor(runtime, selected);
            return runtime.rules.turns.处理回合逻辑.call(void 0);
          }
        : undefined;
    return interactWorldActorObsidian(runtime, actor, item, { processTurn }).used;
  }
  return tryInteractObsidian(item, actor, getLocalObsidianPorts(runtime, actor));
}

export function updateObsidianForRuntime(runtime, item) {
  if (routesObsidian(runtime, item)) return updateWorldActorObsidian(runtime, item);
  return updateObsidian(item, getPorts(runtime));
}

export function removeObsidianForRuntime(runtime, item) {
  if (routesObsidian(runtime, item)) return removeWorldActorObsidian(runtime, item);
  return removeObsidian(item, getPorts(runtime));
}
