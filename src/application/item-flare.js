import { removeFlareLightSource, updateFlareLightSource, useFlare } from '../features/items/flare.js';
import { destroyActorInventoryItem } from './player-items.js';
import { getLocalActor } from './actor-directory.js';
import { routesNativeConsumable, useActorConsumable } from './world-actor-consumables.js';
import { withConsumableWorldEffect } from './world-actor-consumable-effects.js';

const portsByRuntime = new WeakMap();

function assertLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Flare use requires an explicit actor');
  if (actor !== getLocalActor(runtime)) throw new TypeError('Flare use requires this runtime local actor');
}

function createPorts(runtime) {
  const world = {};
  Object.defineProperties(world, {
    dungeon: { get: () => runtime.state.world.地牢 },
    timers: {
      get: () => runtime.state.world.所有计时器,
      set: (value) => {
        runtime.state.world.所有计时器 = value;
      },
    },
  });
  const assertActor = (actor) => assertLocalActor(runtime, actor);
  return {
    assertActor,
    world,
    createLightSource(actor, enhanced) {
      assertActor(actor);
      return new runtime.types.照明弹光源({ 强化: enhanced });
    },
    placeItem(item, x, y) {
      return runtime.rules.placement.放置物品到单元格.call(void 0, item, x, y);
    },
    destroyItem(actor, id, direct) {
      assertActor(actor);
      return destroyActorInventoryItem(runtime, actor, id, direct);
    },
    refreshInventory(actor) {
      assertActor(actor);
      return runtime.rules.inventory.更新背包显示.call(void 0);
    },
    refreshEquipment(actor) {
      assertActor(actor);
      return runtime.rules.equipment.更新装备显示.call(void 0);
    },
    notify(actor, ...args) {
      assertActor(actor);
      return runtime.rules.notifications.显示通知.call(void 0, ...args);
    },
    render() {
      return runtime.rules.renderer.绘制.call(void 0);
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function updateFlareLightSourceForRuntime(runtime, item) {
  return withConsumableWorldEffect(runtime, item, () => updateFlareLightSource(item, getPorts(runtime)));
}

export function removeFlareLightSourceForRuntime(runtime, item) {
  return withConsumableWorldEffect(runtime, item, () => removeFlareLightSource(item, getPorts(runtime)));
}

export function useFlareForRuntime(runtime, item, actor) {
  if (routesNativeConsumable(runtime, item)) return useActorConsumable(runtime, actor, item).used;
  assertLocalActor(runtime, actor);
  return useFlare(item, actor, getPorts(runtime));
}
