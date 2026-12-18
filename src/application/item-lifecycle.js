import { assertItemOwner, resolveItemDomain } from '../features/items/ownership.js';
import { advanceItemCountdown, removeItemFromWorld } from '../features/items/lifecycle.js';
import { getLocalActor } from './actor-directory.js';

const localAdapters = new WeakMap();
export function getLocalItemLifecycleDomain(runtime) {
  if (!localAdapters.has(runtime)) {
    localAdapters.set(runtime, {
      actor: getLocalActor(runtime),
      ports: {
        world: {
          get dungeon() {
            return runtime.state.world.地牢;
          },
          get timers() {
            return runtime.state.world.所有计时器;
          },
          set timers(value) {
            runtime.state.world.所有计时器 = value;
          },
        },
        types: {
          get weapon() {
            return runtime.types.武器类;
          },
        },
        effects: {
          getItemName: (_actor, item) => item.获取名称,
          getLog: () => runtime.rules.notifications.添加日志,
          getRefreshInventory: () => runtime.rules.inventory.更新背包显示,
          getRefreshEquipment: () => runtime.rules.equipment.更新装备显示,
        },
      },
    });
  }
  return localAdapters.get(runtime);
}

export function updateItemCountdown(runtime, item) {
  const { actor, ports } = resolveItemDomain(item, 'inventory', () => getLocalItemLifecycleDomain(runtime));
  return advanceItemCountdown(actor, item, ports);
}

/** Advance a player-owned item timer only for the actor explicitly supplied by its caller. */
export function updateItemCountdownForActor(runtime, actor, item) {
  if (actor == null) throw new TypeError('Item countdown requires an explicit actor');
  const local = getLocalItemLifecycleDomain(runtime);
  if (actor !== local.actor) throw new TypeError('Item countdown requires this runtime local actor');
  assertItemOwner(actor, item);
  return advanceItemCountdown(actor, item, local.ports);
}

export function removePlacedItem(runtime, item) {
  const { ports } = resolveItemDomain(item, 'inventory', () => getLocalItemLifecycleDomain(runtime));
  return removeItemFromWorld(item, ports.world);
}
