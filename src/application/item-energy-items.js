import { useAbsorbingEnergySeed, useEnergyGrass } from '../features/items/energy-items.js';
import { collectActorInventoryItem, destroyActorInventoryItem } from './player-items.js';
import { getLocalActor } from './actor-directory.js';
import { routesNativeEnergyItemUse, useActorEnergyItem } from './world-actor-energy-items.js';

const portsByRuntime = new WeakMap();

function assertLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Energy item use requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Energy item use requires this runtime local actor');
}

function createPorts(runtime) {
  const assertActor = (actor) => assertLocalActor(runtime, actor);
  return {
    assertActor,
    createEnergyGrass(actor) {
      assertActor(actor);
      return new runtime.types.能量草({});
    },
    spendEnergy(actor, amount) {
      assertActor(actor);
      return runtime.rules.energy.扣除能量.call(void 0, amount);
    },
    collectItem(actor, item, direct) {
      assertActor(actor);
      return collectActorInventoryItem(runtime, actor, item, direct);
    },
    destroyItem(actor, id, direct) {
      assertActor(actor);
      return destroyActorInventoryItem(runtime, actor, id, direct);
    },
    getInitialEnergy(actor) {
      assertActor(actor);
      return runtime.state.game.自定义全局设置.初始能量值;
    },
    notify(actor, ...args) {
      assertActor(actor);
      return runtime.rules.notifications.显示通知.call(void 0, ...args);
    },
    refreshInventory(actor) {
      assertActor(actor);
      return runtime.rules.inventory.更新背包显示.call(void 0);
    },
    refreshEquipment(actor) {
      assertActor(actor);
      return runtime.rules.equipment.更新装备显示.call(void 0);
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function useAbsorbingEnergySeedForRuntime(runtime, item, actor) {
  if (routesNativeEnergyItemUse(runtime, item)) return useActorEnergyItem(runtime, actor, item).used;
  assertLocalActor(runtime, actor);
  return useAbsorbingEnergySeed(actor, item, getPorts(runtime));
}

export function useEnergyGrassForRuntime(runtime, item, actor) {
  if (routesNativeEnergyItemUse(runtime, item)) return useActorEnergyItem(runtime, actor, item).used;
  assertLocalActor(runtime, actor);
  return useEnergyGrass(actor, item, getPorts(runtime));
}
