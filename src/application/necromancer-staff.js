import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';
import { assertItemOwner } from '../features/items/ownership.js';
import { resolveWeaponScope } from './weapon-domain.js';
import { createWorldActorWeaponWorkflow } from './world-actor-weapon-workflow.js';
import { isRetiredWorldActorWeapon, trackWorldActorWeaponWork } from './world-actor-weapons.js';
import { isCompletedWorldActorDelayedContinuation } from './world-actor-delayed-weapons.js';
import { callWeaponPort, invokeWeaponEffect } from '../features/combat/weapon-calls.js';
import { getLocalMonsterMinionPorts } from './monster-minions.js';
import { createSkeletonMinionLifetime, bindSkeletonMinion } from './world-actor-minions.js';
import { useNecromancerStaff } from '../features/monsters/minions.js';
import { findNearbyPlacement } from '../world/nearby-placement.js';
import { runActorInventoryOperation } from './player-items.js';
import { isWorldActorPresent } from './world-actor-presence.js';

export function useNecromancerStaffForRuntime(runtime, item, user) {
  return useNecromancerStaffWithScope(runtime, resolveWeaponScope(item, runtime), null, null, user);
}

/** One native use, including its optional second summon, with the wielder's actual costs. */
export function useNecromancerStaffWithScope(runtime, execution, _targets, _paths, user) {
  execution.check();
  const { actor, item } = execution,
    remote = isWorldActor(runtime, actor);
  if (!remote && actor !== getLocalActor(runtime)) throw new TypeError('Unknown necromancer staff actor');
  if (
    remote &&
    (isRetiredWorldActorWeapon(runtime, actor, item, execution.ports) ||
      isCompletedWorldActorDelayedContinuation(runtime, execution))
  )
    return false;
  assertItemOwner(actor, item);
  const workflow = remote ? createWorldActorWeaponWorkflow(runtime, execution) : null;
  workflow?.scope.requireAvailable();
  const lifetime = createSkeletonMinionLifetime(runtime, actor);
  const inventory = actor.inventory,
    data = item.自定义数据,
    id = item.唯一标识;
  const position = actor.position,
    originX = position.x,
    originY = position.y;
  const listed = inventory.get(id) === item;
  let retired = false,
    settled = false;
  const current = () =>
    lifetime.current() &&
    position.x === originX &&
    position.y === originY &&
    (workflow
      ? workflow.current()
      : actor.inventory === inventory &&
        item.自定义数据 === data &&
        (retired
          ? item.唯一标识 === null && ![...inventory.values()].includes(item)
          : item.唯一标识 === id && (!listed || inventory.get(id) === item)));
  const expired = new TypeError('Necromancer staff actor or world lifetime changed');
  const check = () => {
    if (!current()) throw expired;
    workflow?.scope.check();
  };
  const base = remote ? null : getLocalMonsterMinionPorts(runtime);
  const call = (name, ...args) =>
    invokeWeaponEffect(workflow.scope, callWeaponPort(workflow.scope, workflow.scope.ports, name), args);
  const guarded =
    (fn) =>
    (...args) => {
      check();
      const result = fn(...args);
      check();
      return result;
    };
  const effect = (localName, worldName) => (selected) => {
    if (selected !== actor) throw new TypeError('Necromancer staff actor mismatch');
    return guarded((...args) =>
      remote ? call(worldName, ...args) : Reflect.apply(base.effects[localName](actor), undefined, args),
    );
  };
  const point = (x, y) =>
    Number.isSafeInteger(x) &&
    Number.isSafeInteger(y) &&
    x >= 0 &&
    y >= 0 &&
    x < lifetime.size &&
    y < lifetime.size &&
    Boolean(lifetime.dungeon[y]?.[x]);
  const available = guarded(
    (x, y) =>
      point(x, y) &&
      !runtime.players
        .list()
        .some(
          (body) => isWorldActorPresent(runtime, body) && body.position.x === x && body.position.y === y,
        ) &&
      runtime.rules.placement.位置是否可用(x, y, false),
  );
  const records = new Map();
  const ports = {
    actor,
    check,
    types: { skeletonMinion: runtime.types.骷髅仆从 },
    canStart(origin) {
      check();
      if (remote && origin !== actor.position) throw new TypeError('Summon origin belongs to another actor');
      // Explicit null retains the native argument error; no silent local-origin substitution.
      const { x, y } = origin;
      return (
        point(x, y) &&
        actor.attributes.当前生命值 > 0 &&
        Number.isSafeInteger(item.堆叠数量) &&
        item.堆叠数量 > 0 &&
        (!data.has('静默回合') || (Number.isFinite(data.get('静默回合')) && data.get('静默回合') <= 0))
      );
    },
    getCooldown: () =>
      remote
        ? callWeaponPort(workflow.scope, workflow.scope.ports, 'getFinalWeaponCooldown', [item])
        : item.最终冷却回合,
    getDurabilityCost: () =>
      remote
        ? callWeaponPort(workflow.scope, workflow.scope.ports, 'getWeaponDurabilityCost', [item])
        : item.耐久消耗,
    createMinion(configuration) {
      check();
      const minion = new runtime.types.骷髅仆从({ ...configuration });
      check();
      records.set(minion, bindSkeletonMinion(runtime, minion, lifetime));
      return minion;
    },
    commitMinion(minion) {
      check();
      records.get(minion).commit();
    },
    commitCast() {
      check();
      settled = true;
    },
    discardMinion(minion) {
      records.get(minion)?.finish();
    },
    effects: {
      getNotify: effect('getNotify', 'getNotify'),
      getPlanCellEffects: effect('getPlanCellEffects', 'getCellEffect'),
      getUpdateEquipment: effect('getUpdateEquipment', 'getRefreshEquipment'),
      getRandom: effect('getRandom', 'getRandom'),
      getFindPosition: () =>
        guarded((x, y) => {
          if (!point(x, y)) return null;
          if (!remote) {
            const native = base.effects.getFindPosition(actor)(x, y);
            check();
            if (!native || available(native.x, native.y)) return native;
          }
          return findNearbyPlacement({
            getOrigin: () => ({ x, y }),
            getSize: () => lifetime.size,
            isAvailable: available,
          });
        }),
      getPlaceMonster: () =>
        guarded((minion, x, y) => {
          if (!records.has(minion) || !available(x, y)) return false;
          const result = runtime.rules.placement.放置怪物到单元格(minion, x, y);
          check();
          return (
            result === true &&
            lifetime.dungeon[y]?.[x]?.关联怪物 === minion &&
            lifetime.world.所有怪物.includes(minion)
          );
        }),
      getDestroyItem: () => (itemId, direct) => {
        check();
        const result = remote
          ? call('getDestroyItem', itemId, direct)
          : runActorInventoryOperation(runtime, actor, 'destroyItem', itemId, direct);
        if (
          !remote &&
          lifetime.current() &&
          itemId === id &&
          item.唯一标识 === null &&
          item.自定义数据 === data &&
          actor.inventory === inventory &&
          ![...inventory.values()].includes(item)
        )
          retired = true;
        check();
        return result;
      },
    },
  };
  const release = remote ? trackWorldActorWeaponWork(item) : () => {};
  try {
    return useNecromancerStaff(actor, item, user, ports);
  } catch (error) {
    if (error !== expired && current()) throw error;
    return false;
  } finally {
    for (const record of records.values()) if (!settled || !record.committed || !current()) record.finish();
    release();
  }
}
