import { useTrackingWindMissile } from '../features/items/tracking-wind-missile-launch.js';

import { destroyActorInventoryItem } from './player-items.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';
import { assertItemOwner } from '../features/items/ownership.js';
import { resolveWeaponScope } from './weapon-domain.js';
import { useWorldTrackingWind } from './world-actor-tracking-wind.js';
import { isCompletedWorldActorDelayedContinuation } from './world-actor-delayed-weapons.js';

export const id = 'application/item-tracking-wind-missile';

const portsByRuntime = new WeakMap();
const localLaunches = new WeakSet();

function assertLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Tracking-wind missile use requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Tracking-wind missile use requires this runtime local actor');
}

function createPorts(runtime) {
  const assertActor = (actor) => assertLocalActor(runtime, actor);
  return {
    assertActor,
    generation: {
      findPosition(actor, usagePosition) {
        assertActor(actor);
        const findPosition = runtime.rules.generation.寻找可放置位置;
        return findPosition.call(void 0, usagePosition.x, usagePosition.y);
      },
    },
    inventory: {
      destroy(actor, item, direct) {
        assertActor(actor);
        return destroyActorInventoryItem(runtime, actor, item.唯一标识, direct);
      },
      refresh(actor) {
        assertActor(actor);
        return runtime.rules.inventory.更新背包显示.call(void 0);
      },
    },
    equipment: {
      refresh(actor) {
        assertActor(actor);
        return runtime.rules.equipment.更新装备显示.call(void 0);
      },
    },
    projectiles: {
      create(actor, item) {
        assertActor(actor);
        const Projectile = runtime.types.追踪风弹弹头;
        return new Projectile({ 强化: item.强化 });
      },
    },
    placement: {
      place(actor, projectile, spawn) {
        assertActor(actor);
        const placeMonster = runtime.rules.placement.放置怪物到单元格;
        return placeMonster.call(void 0, projectile, spawn.x, spawn.y);
      },
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

/** A synchronous placement hook can reenter use or replace the local world. Keep a launch's
 * original item/world until the placement commit, without changing legacy origin arguments.
 */
function launchLocal(runtime, item, actor, position) {
  if (localLaunches.has(item)) return false;
  localLaunches.add(item);
  try {
    return runLocalLaunch(runtime, item, actor, position);
  } finally {
    localLaunches.delete(item);
  }
}

function runLocalLaunch(runtime, item, actor, position) {
  const world = runtime.state.world,
    dungeon = world.地牢,
    statuses = world.怪物状态表,
    animations = world.怪物动画状态,
    inventory = actor.inventory,
    attributes = actor.attributes,
    data = item.自定义数据,
    id = item.唯一标识,
    listed = inventory.get(id) === item;
  const expired = new TypeError('Local tracking launch lifetime changed');
  let projectile,
    placed = false,
    committed = false;
  const current = () =>
    runtime.state.world === world &&
    world.地牢 === dungeon &&
    world.怪物状态表 === statuses &&
    world.怪物动画状态 === animations &&
    actor.inventory === inventory &&
    actor.attributes === attributes &&
    item.自定义数据 === data &&
    item.唯一标识 === id &&
    (!listed || inventory.get(id) === item);
  const check = () => {
    if (!current()) throw expired;
  };
  const base = getPorts(runtime);
  try {
    return useTrackingWindMissile(actor, item, position, {
      ...base,
      assertActor(selected) {
        base.assertActor(selected);
        check();
        if (placed) committed = true;
      },
      generation: {
        findPosition(...args) {
          check();
          const spawn = base.generation.findPosition(...args);
          check();
          return spawn;
        },
      },
      projectiles: {
        create(...args) {
          check();
          projectile = base.projectiles.create(...args);
          check();
          return projectile;
        },
      },
      placement: {
        place(...args) {
          check();
          const result = base.placement.place(...args);
          check();
          placed = result !== false;
          return result;
        },
      },
    });
  } catch (error) {
    if (error !== expired) throw error;
    return false;
  } finally {
    if (projectile && !committed) {
      const cell = dungeon?.[projectile.y]?.[projectile.x];
      if (cell?.关联怪物 === projectile) {
        cell.关联怪物 = null;
        if (cell.类型 === runtime.data.单元格类型?.怪物)
          cell.类型 = cell.关联物品 ? runtime.data.单元格类型.物品 : null;
      }
      statuses?.delete(projectile);
      animations?.delete(projectile);
      if (runtime.state.world === world && world.地牢 === dungeon && world.怪物状态表 === statuses)
        world.所有怪物 = world.所有怪物.filter((entry) => entry !== projectile);
      projectile.血条元素?.remove();
      projectile.血条元素 = null;
      projectile.当前生命值 = 0;
    }
  }
}

export function useTrackingWindMissileForRuntime(runtime, item, actor, usagePosition) {
  if (actor && isWorldActor(runtime, actor)) {
    assertItemOwner(actor, item);
    const scope = resolveWeaponScope(item, runtime);
    if (scope.actor !== actor) throw new TypeError('Tracking missile received another actor weapon');
    return useTrackingWindMissileWithScope(runtime, scope, usagePosition);
  }
  assertLocalActor(runtime, actor);
  assertItemOwner(actor, item);
  const selectedPosition = usagePosition === undefined ? actor.position : usagePosition;
  return launchLocal(runtime, item, actor, selectedPosition);
}

export function useTrackingWindMissileWithScope(runtime, scope, user) {
  if (isWorldActor(runtime, scope.actor)) {
    if (isCompletedWorldActorDelayedContinuation(runtime, scope)) return false;
    return useWorldTrackingWind(runtime, scope, user);
  }
  return useTrackingWindMissileForRuntime(runtime, scope.item, scope.actor, user);
}
