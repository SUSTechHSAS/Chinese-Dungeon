import { destroyActorInventoryItem } from './player-items.js';
import {
  collectFishingNetTrap,
  collectWebItem,
  initializeWebItem,
  removeWebItem,
  updateFishingNetTrap,
  updateWebItem,
  useFishingNet,
} from '../features/items/webs.js';
import { getLocalActor } from './actor-directory.js';
import { assertRuleActor, statusTypeFor } from './actor-rules.js';
import {
  collectNativeFishingNet,
  removeNativeFishingNet,
  routesNativeFishingNetTrap,
  routesNativeFishingNetUse,
  useActorFishingNet,
} from './world-actor-fishing-net.js';

export const id = 'application/item-webs';

const portsByRuntime = new WeakMap();

function assertLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Web item operation requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Web item operation requires this runtime local actor');
}

function createPorts(runtime) {
  const localActor = getLocalActor(runtime);
  const actor = {
    // A web snares whoever walks into it: the local player or another player's body.
    assertActor(selected) {
      assertRuleActor(runtime, selected, 'Web item operation');
    },
    applyPlayerSnare(selected, duration) {
      assertRuleActor(runtime, selected, 'Web item operation');
      // The seventh legacy argument is the status target; ActorStatusEffect maps this actor to player state.
      const StatusEffect = statusTypeFor(runtime, selected);
      return new StatusEffect(
        '牵制',
        '#FFFFFF',
        runtime.state.render.图标映射.蛛网,
        duration,
        null,
        null,
        selected,
      );
    },
    inventory: {
      destroy(selected, id, direct) {
        assertLocalActor(runtime, selected);
        return destroyActorInventoryItem(runtime, selected, id, direct);
      },
      refresh(selected) {
        assertLocalActor(runtime, selected);
        return runtime.rules.inventory.更新背包显示.call(void 0);
      },
    },
    equipment: {
      refresh(selected) {
        assertLocalActor(runtime, selected);
        return runtime.rules.equipment.更新装备显示.call(void 0);
      },
    },
    notify(selected, ...args) {
      assertLocalActor(runtime, selected);
      return runtime.rules.notifications.显示通知.call(void 0, ...args);
    },
    render() {
      return runtime.rules.renderer.绘制.call(void 0);
    },
  };

  const world = {};
  Object.defineProperties(world, {
    dungeon: { get: () => runtime.state.world.地牢 },
    timers: {
      get: () => runtime.state.world.所有计时器,
      set: (value) => {
        runtime.state.world.所有计时器 = value;
      },
    },
    gameState: { get: () => runtime.state.game.游戏状态 },
  });

  const types = {};
  Object.defineProperties(types, {
    monster: { get: () => runtime.types.怪物 },
    ghostMonster: { get: () => runtime.types.幽灵怪物 },
    statusEffect: { get: () => runtime.types.状态效果 },
  });
  types.createNetTrap = (selected, configuration) => {
    assertLocalActor(runtime, selected);
    return new runtime.types.渔网陷阱(configuration);
  };

  return {
    localActor,
    actor,
    world,
    data: {
      get itemCellType() {
        return runtime.data.单元格类型.物品;
      },
    },
    types,
    placement: {
      isAvailable(selected, x, y, ignoreMonsters) {
        assertLocalActor(runtime, selected);
        return runtime.rules.placement.位置是否可用.call(void 0, x, y, ignoreMonsters);
      },
      placeItem(item, x, y) {
        return runtime.rules.placement.放置物品到单元格.call(void 0, item, x, y);
      },
    },
    notifications: {
      addLog(...args) {
        return runtime.rules.notifications.添加日志.call(void 0, ...args);
      },
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function initializeWebItemForRuntime(runtime, item, configuration) {
  return initializeWebItem(item, configuration, getPorts(runtime));
}

export function updateWebItemForRuntime(runtime, item) {
  return updateWebItem(item, getPorts(runtime));
}

export function removeWebItemForRuntime(runtime, item) {
  if (routesNativeFishingNetTrap(runtime, item)) return removeNativeFishingNet(runtime, item);
  return removeWebItem(item, getPorts(runtime));
}

export function collectWebItemForRuntime(runtime, item, enterer, actor = null) {
  if (enterer === '玩家') assertRuleActor(runtime, actor, 'Web item operation');
  return collectWebItem(enterer, item, actor, getPorts(runtime));
}

export function collectFishingNetTrapForRuntime(runtime, enterer, item) {
  if (routesNativeFishingNetTrap(runtime, item)) return collectNativeFishingNet(runtime, enterer, item);
  return collectFishingNetTrap(enterer, item, getPorts(runtime));
}

export function updateFishingNetTrapForRuntime(runtime, item) {
  return updateFishingNetTrap(item, getPorts(runtime));
}

export function useFishingNetForRuntime(runtime, item, actor) {
  if (routesNativeFishingNetUse(runtime, item)) return useActorFishingNet(runtime, actor, item).used;
  assertLocalActor(runtime, actor);
  return useFishingNet(actor, item, getPorts(runtime));
}
