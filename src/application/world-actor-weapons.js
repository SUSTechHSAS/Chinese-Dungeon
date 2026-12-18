import { getItemOwner, resolveItemDomain } from '../features/items/ownership.js';
import { itemDomainsFor } from './actor-rules.js';
import { boundWorldWeaponRange, isWorldWeaponTarget } from './world-actor-targeting.js';
import { invokeWorldActorMonsterDamage } from './monster-damage-credit.js';
import { createWorldActorWeaponStatusType } from './world-actor-weapon-status.js';
import { getItemWorkflowCheck, withItemWorkflowCheck } from '../features/items/workflow-scope.js';
import { getWorldFloorEpoch } from './world-floor-lifetime.js';

const pending = new WeakMap();
const bursts = new WeakMap();
const executions = new WeakMap();
const bindings = new WeakMap();

export function isCurrentWorldActorWeaponBinding(runtime, actor, item, domain) {
  const binding = bindings.get(domain);
  return (
    binding?.runtime === runtime &&
    binding.actor === actor &&
    binding.item === item &&
    itemDomainsFor(runtime, actor)?.weapon === binding.base &&
    getItemOwner(item) === actor &&
    resolveItemDomain(item, 'weapon', () => null)?.ports === domain
  );
}

/** Only a successful destruction through this binding can acknowledge the native null-ID
 * tombstone. A cleared ID, detached item or copied save field by itself grants no continuation.
 */
export function isRetiredWorldActorWeapon(runtime, actor, item, domain) {
  const retired = bindings.get(domain)?.retired;
  return Boolean(
    retired &&
      isCurrentWorldActorWeaponBinding(runtime, actor, item, domain) &&
      actor.inventory === retired.inventory &&
      item.自定义数据 === retired.data &&
      item.唯一标识 === null &&
      runtime.state.world.地牢 === retired.dungeon &&
      runtime.state.world.怪物状态表 === retired.statuses &&
      ![...retired.inventory.values()].includes(item),
  );
}

/** Report actual synchronous hits, including secondary and targetless area kills. Delayed
 * damage remains a later world result, never a speculative killed flag on the initial action.
 */
export function observeWorldActorWeaponUse(item, run) {
  const previous = executions.get(item);
  const result = { used: false, killed: false };
  executions.set(item, result);
  try {
    result.used = Boolean(run());
    return result;
  } finally {
    if (previous) {
      previous.killed = previous.killed || result.killed;
      executions.set(item, previous);
    } else executions.delete(item);
  }
}

/** Delayed swings must finish before the same weapon is fired again or handed off. */
export function isWorldActorWeaponBusy(item) {
  return (pending.get(item) ?? 0) > 0 || bursts.has(item);
}

/** Unequipping cancels even if the same item is put back in the same slot before the timer fires. */
export function cancelWorldActorWeaponBurst(item) {
  bursts.get(item)?.finish();
}

/**
 * One equipment burst owns its original item, slot, page and world. A scheduled continuation
 * always runs its cleanup, even after ownership changes; it never borrows a new weapon in that
 * slot. Visual/effect timers may overlap the 200ms cadence, but outside attacks and transfers
 * remain busy. `shoot` is private to this invocation and reacquires live targets every time.
 */
export function burstWorldActorWeapon(runtime, actor, item, count, shoot) {
  if (isWorldActorWeaponBusy(item) || !Number.isSafeInteger(count) || count < 1) return false;
  const base = itemDomainsFor(runtime, actor)?.weapon;
  const domain = resolveItemDomain(item, 'weapon', () => null)?.ports;
  const inventory = actor.inventory;
  const equipment = actor.equipment;
  const data = item.自定义数据;
  const slot = item.装备槽位;
  const page = actor.equipmentPage;
  const dungeon = runtime.state.world.地牢;
  let remaining = Math.min(count, 32);
  let cooldown;
  const sameLifetime = () =>
    base &&
    itemDomainsFor(runtime, actor)?.weapon === base &&
    runtime.players.has(actor.id) &&
    runtime.players.require(actor.id) === actor &&
    getItemOwner(item) === actor &&
    actor.inventory === inventory &&
    inventory.get(item.唯一标识) === item &&
    item.自定义数据 === data &&
    resolveItemDomain(item, 'weapon', () => null)?.ports === domain &&
    runtime.state.world.地牢 === dungeon;
  const active = () =>
    sameLifetime() &&
    actor.attributes.当前生命值 > 0 &&
    actor.equipment === equipment &&
    actor.equipmentPage === page &&
    item.装备槽位 === slot &&
    equipment.get(slot) === item &&
    item.堆叠数量 > 0;
  const token = {
    finish() {
      if (bursts.get(item) !== token) return;
      bursts.delete(item);
      // A cancelled volley still owes the last shot's cooldown, but never writes a new owner's
      // state or a restored/replaced inventory. The stored value is the actual weapon settlement.
      if (cooldown !== undefined && sameLifetime()) data.set('冷却剩余', cooldown);
    },
  };
  const fire = () => {
    if (bursts.get(item) !== token) return false;
    try {
      if (!active() || data.get('冷却剩余') != 0) {
        token.finish();
        return false;
      }
      const used = shoot();
      remaining--;
      if (used && active() && remaining > 0) {
        cooldown = data.get('冷却剩余');
        data.set('冷却剩余', 0);
        // Use the base scheduler, not the effect-domain wrapper that suppresses stale callbacks.
        Reflect.apply(base.getSetTimeout(), undefined, [fire, 200]);
      } else {
        if (used) cooldown = undefined; // the final shot has already settled its own cooldown
        token.finish();
      }
      return used;
    } catch (error) {
      token.finish();
      throw error;
    }
  };
  bursts.set(item, token);
  return fire();
}

function finishCallback(item) {
  const remaining = (pending.get(item) ?? 1) - 1;
  if (remaining > 0) pending.set(item, remaining);
  else pending.delete(item);
}

/** Reservations share the public busy gate, but never turn an ammo item into an owned weapon. */
export function trackWorldActorWeaponWork(item) {
  pending.set(item, (pending.get(item) ?? 0) + 1);
  let done = false;
  return () => {
    if (done) return;
    done = true;
    finishCallback(item);
  };
}

/** Committed projectiles clean up even when their weapon has worn out. The caller checks the
 * captured actor/world lifetime inside the callback, independent of inventory ownership.
 */
export function scheduleWorldActorWeaponWork(item, schedule, callback, delay) {
  const finish = trackWorldActorWeaponWork(item);
  try {
    return Reflect.apply(schedule, undefined, [
      () => {
        try {
          return callback();
        } finally {
          finish();
        }
      },
      delay,
    ]);
  } catch (error) {
    finish();
    throw error;
  }
}

/**
 * A weapon binding is one execution lifetime, not merely an actor ID. A stolen/destroyed weapon,
 * a removed player, or a replaced floor must not keep running callbacks against a new world or
 * owner. Reacquiring the same instance creates a different domain and does not revive old work.
 */
export function createWorldActorWeaponDomain(runtime, actor, item, ports) {
  let domain;
  const binding = { runtime, actor, item, base: ports, retired: null };
  const stillOwned = () =>
    getItemOwner(item) === actor &&
    itemDomainsFor(runtime, actor)?.weapon === ports &&
    actor.inventory.get(item.唯一标识) === item &&
    resolveItemDomain(item, 'weapon', () => null)?.ports === domain;
  domain = {
    ...ports,
    getDestroyItem() {
      const destroy = ports.getDestroyItem();
      return (id, direct) => {
        const inventory = actor.inventory,
          data = item.自定义数据;
        const dungeon = runtime.state.world.地牢,
          statuses = runtime.state.world.怪物状态表;
        const ownItem =
          id != null &&
          item.唯一标识 === id &&
          inventory.get(id) === item &&
          isCurrentWorldActorWeaponBinding(runtime, actor, item, domain);
        const result = Reflect.apply(destroy, undefined, [id, direct]);
        if (
          ownItem &&
          actor.inventory === inventory &&
          item.自定义数据 === data &&
          item.唯一标识 === null &&
          inventory.get(id) !== item &&
          runtime.state.world.地牢 === dungeon &&
          runtime.state.world.怪物状态表 === statuses &&
          isCurrentWorldActorWeaponBinding(runtime, actor, item, domain)
        ) {
          binding.retired = Object.freeze({ inventory, data, dungeon, statuses });
        }
        return result;
      };
    },
    getOwnedStatusType: () =>
      ports.status?.effects
        ? createWorldActorWeaponStatusType(runtime, actor, ports.status)
        : ports.getStatusType(),
    canAttackTarget: (target) => isWorldWeaponTarget(runtime, target),
    ...(typeof ports.getFinalWeaponAttackRange === 'function'
      ? {
          getFinalWeaponAttackRange: (weapon) =>
            boundWorldWeaponRange(runtime, ports.getFinalWeaponAttackRange(weapon)),
        }
      : {}),
    getTargetDamage(target) {
      const damage = ports.getTargetDamage(target);
      const executionCheck = getItemWorkflowCheck(item);
      // Some shared area-weapon rules retain v1535's literal source. On another player's weapon
      // this means the wielder, never the local player (kill energy, curse damage and knockback).
      return (amount, source, ...rest) => {
        const before = target.当前生命值;
        const result = invokeWorldActorMonsterDamage(
          runtime,
          actor,
          target,
          damage,
          [amount, source === '玩家' ? actor.position : source, ...rest],
          executionCheck,
        );
        const execution = executions.get(item);
        if (execution && before > 0 && target.当前生命值 <= 0) execution.killed = true;
        return result;
      };
    },
    getSetTimeout() {
      const schedule = ports.getSetTimeout();
      return (callback, delay) => {
        const executionCheck = getItemWorkflowCheck(item);
        const dungeon = runtime.state.world.地牢;
        const floorEpoch = getWorldFloorEpoch(runtime);
        const inventory = actor.inventory;
        const data = item.自定义数据;
        pending.set(item, (pending.get(item) ?? 0) + 1);
        try {
          return Reflect.apply(schedule, undefined, [
            () => {
              try {
                if (
                  stillOwned() &&
                  runtime.state.world.地牢 === dungeon &&
                  getWorldFloorEpoch(runtime) === floorEpoch &&
                  actor.inventory === inventory &&
                  item.自定义数据 === data &&
                  executionCheck?.current?.() !== false
                )
                  return executionCheck ? withItemWorkflowCheck(item, executionCheck, callback) : callback();
              } catch (error) {
                if (executionCheck?.isExpired?.(error) !== true || executionCheck.current?.() !== false)
                  throw error;
              } finally {
                finishCallback(item);
              }
            },
            delay,
          ]);
        } catch (error) {
          finishCallback(item);
          throw error;
        }
      };
    },
  };
  bindings.set(domain, binding);
  return domain;
}
