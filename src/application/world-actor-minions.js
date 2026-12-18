import { getLocalActor } from './actor-directory.js';
import { isWorldActor, statusTypeFor } from './actor-rules.js';
import { createWorldActorProjectileContext } from './world-actor-projectiles.js';
import { createWorldOwnedMonsterMovement } from './world-actor-tracking-movement.js';
import { getWorldActorNavigation, isWorldWeaponTarget } from './world-actor-targeting.js';
import { invokeGuardedMonsterDamage, invokeWorldActorMonsterDamage } from './monster-damage-credit.js';
import {
  getStatusContext,
  retireActorStatusEffect,
  restoreLiveActorStatusEffect,
} from '../features/player/actor-status-effect.js';
import { getLocalStatusEffectPorts } from './player-status-effect.js';
import { retireMonsterWork } from './monster-work-lifetime.js';
import { runtimeDateNow } from './runtime-clock.js';
import { createWorldEntityRelocation } from './world-entity-relocation.js';
import { renewWorldFishingNetStatus, snapshotWorldFishingNetStatus } from './world-actor-fishing-net.js';
import { shouldTickWorldSurvivalMonster } from './world-survival-stone.js';
import { isWorldActorPresent } from './world-actor-presence.js';
import {
  attackSkeletonMinion,
  damageSkeletonMinion,
  findNearestSkeletonMonsterTarget,
  moveMercenaryMinion,
  moveSkeletonMinion,
  selectSkeletonTarget,
} from '../features/monsters/minions.js';

const states = new WeakMap();

function stateFor(runtime) {
  let state = states.get(runtime);
  if (state) return state;
  state = { records: new WeakMap(), active: new Set(), mercenaries: new WeakSet(), disposed: false };
  states.set(runtime, state);
  const off = runtime.events?.on?.('team:arrived', () => {
    // Ordinary staff summons remain floor-bound. A registered mercenary manager
    // owns its quiet departure/arrival lease and must not be killed in transit.
    for (const record of state.active) if (!state.mercenaries.has(record)) record.finish();
  });
  runtime.onDispose?.(() => {
    state.disposed = true;
    cancelSkeletonMinions(runtime);
    off?.();
  });
  return state;
}

/** A summon keeps its original actor/world generation, independently of the spent staff. */
export function createSkeletonMinionLifetime(runtime, actor) {
  const state = stateFor(runtime),
    remote = isWorldActor(runtime, actor);
  if (!remote && actor !== getLocalActor(runtime)) throw new TypeError('Unknown skeleton owner');
  const projectile = remote ? createWorldActorProjectileContext(runtime, actor) : null;
  const world = runtime.state.world,
    dungeon = world.地牢,
    statuses = world.怪物状态表;
  const animations = world.怪物动画状态,
    rooms = world.房间地图,
    size = world.地牢大小;
  const floor = world.当前层数,
    attributes = actor.attributes,
    summons = actor.summons;
  const position = actor.position;
  const current = () =>
    !state.disposed &&
    (remote ? projectile.current() : getLocalActor(runtime) === actor) &&
    runtime.state.world === world &&
    world.地牢 === dungeon &&
    world.怪物状态表 === statuses &&
    world.怪物动画状态 === animations &&
    world.房间地图 === rooms &&
    world.地牢大小 === size &&
    world.当前层数 === floor &&
    actor.attributes === attributes &&
    actor.summons === summons &&
    actor.position === position;
  return { actor, remote, projectile, world, dungeon, statuses, animations, size, summons, current };
}

export function getSkeletonMinion(runtime, minion) {
  return states.get(runtime)?.records.get(minion) ?? null;
}

export function cancelSkeletonMinions(runtime, actor) {
  for (const record of states.get(runtime)?.active ?? [])
    if (!actor || record.actor === actor) record.finish();
}

export function prepareSkeletonMinions(runtime) {
  const state = states.get(runtime);
  if (!state?.active.size) return;
  const listed = new Set(runtime.state.world.所有怪物);
  for (const record of state.active)
    if (
      shouldTickWorldSurvivalMonster(runtime, record.minion) !== false &&
      (!record.current() ||
        record.minion.当前生命值 <= 0 ||
        (record.committed && (!listed.has(record.minion) || !record.actor.summons.includes(record.minion))))
    )
      record.finish();
}

export function runSkeletonMinionTurn(runtime, minion) {
  const record = getSkeletonMinion(runtime, minion);
  if (!record) return false;
  if (shouldTickWorldSurvivalMonster(runtime, minion) === false) return true;
  record.turn();
  return true;
}

/** Bind before effectful placement; weak tombstones keep old native callbacks from becoming local. */
export function bindSkeletonMinion(runtime, minion, lifetime) {
  const state = stateFor(runtime);
  if (state.records.has(minion)) throw new TypeError('Skeleton already bound');
  const record = createMinionExecution(runtime, minion, lifetime);
  state.records.set(minion, record);
  state.active.add(record);
  return record;
}

/** A stable, native-only mercenary delegate stays installed even after retirement.
 * Per-floor executions below are never published over its weak tombstone.
 */
export function registerWorldActorMercenaryMinion(runtime, minion, record) {
  const state = stateFor(runtime);
  if (
    state.disposed ||
    state.records.has(minion) ||
    !isWorldActor(runtime, record?.actor) ||
    typeof runtime.types.佣兵单位 !== 'function' ||
    Object.getPrototypeOf(minion) !== runtime.types.佣兵单位.prototype ||
    record.minion !== minion ||
    minion.主人 !== record.actor.position ||
    !['current', 'finish', 'turn'].every((name) => typeof record[name] === 'function')
  )
    throw new TypeError('Mercenary requires an unbound native unit and real owner');
  state.records.set(minion, record);
  state.mercenaries.add(record);
  state.active.add(record);
  return () => state.active.delete(record);
}

/** The same native AI/terrain/damage kernel, under one manager's new floor lease.
 * Mercenaries have synchronous damage credit; an immutable launched-projectile
 * binding would incorrectly pin their source identity to the first floor.
 */
export function createWorldActorMercenaryMinionExecution(runtime, minion, lifetime, owner) {
  const state = states.get(runtime);
  if (
    !state?.mercenaries.has(owner) ||
    state.records.get(minion) !== owner ||
    lifetime.actor !== owner.actor ||
    !isWorldActor(runtime, owner.actor) ||
    Object.getPrototypeOf(minion) !== runtime.types.佣兵单位.prototype ||
    !lifetime.current()
  )
    throw new TypeError('Mercenary execution requires its registered owner and current floor');
  return createMinionExecution(runtime, minion, lifetime, owner);
}

function createMinionExecution(runtime, minion, lifetime, mercenary = null) {
  const state = stateFor(runtime);
  const { actor, world, dungeon, statuses, animations, size, summons } = lifetime;
  if (!mercenary) lifetime.projectile?.bind(minion);
  const originalMonsters = world.所有怪物;
  let done = false,
    committed = false,
    busy = false,
    hurting = false,
    inAction = false;
  const current = () => !done && lifetime.current() && minion.主人 === actor.position;
  const expired = new TypeError('Skeleton actor or world lifetime changed');
  const check = () => {
    if (!current()) throw expired;
  };
  const point = (x, y) =>
    Number.isSafeInteger(x) &&
    Number.isSafeInteger(y) &&
    x >= 0 &&
    y >= 0 &&
    x < size &&
    y < size &&
    Boolean(dungeon[y]?.[x]);
  const alive = () =>
    current() &&
    committed &&
    minion.当前生命值 > 0 &&
    summons.includes(minion) &&
    point(minion.x, minion.y) &&
    dungeon[minion.y][minion.x].关联怪物 === minion;
  const removeFrom = (list) => {
    for (let i = list.length - 1; i >= 0; i--) if (list[i] === minion) list.splice(i, 1);
  };
  const finish = () => {
    if (done) return;
    done = true;
    state.active.delete(record);
    retireMonsterWork(runtime, minion);
    retireActorStatusEffect(statuses.get(minion));
    statuses.delete(minion);
    animations.delete(minion);
    const cell = dungeon[minion.y]?.[minion.x];
    if (cell?.关联怪物 === minion) {
      cell.关联怪物 = null;
      if (cell.类型 === runtime.data.单元格类型.怪物)
        cell.类型 = cell.关联物品 ? runtime.data.单元格类型.物品 : null;
    }
    if (runtime.state.world === world && world.地牢 === dungeon && world.怪物状态表 === statuses)
      world.所有怪物 = world.所有怪物.filter((entry) => entry !== minion);
    else removeFrom(originalMonsters);
    removeFrom(summons);
    minion.血条元素?.remove();
    minion.血条元素 = null;
    minion.仇恨 = null;
    minion.目标 = null;
    minion.目标路径 = [];
    minion.通向目标路径 = [];
    minion.生命周期 = 0;
    minion.当前生命值 = 0;
    mercenary?.finish();
  };
  const guarded =
    (fn) =>
    (...args) => {
      check();
      const result = fn(...args);
      check();
      return result;
    };
  const relocation = createWorldEntityRelocation(runtime, minion, {
    kind: 'monster',
    current,
    present: () => alive() && world.所有怪物.includes(minion),
    busy: () => busy || hurting,
    retire: finish,
  });
  const run = (fn) => {
    if (shouldTickWorldSurvivalMonster(runtime, minion) === false) return;
    if (relocation.active) return;
    if (!alive() || (!inAction && !(minion.生命周期 > 0))) {
      finish();
      return;
    }
    if (busy) return;
    busy = true;
    try {
      return fn();
    } catch (error) {
      if (error !== expired && current()) throw error;
      finish();
    } finally {
      busy = false;
      if (!current() || minion.当前生命值 <= 0) finish();
    }
  };
  const access =
    (fn, fallback) =>
    (...args) => {
      if (relocation.active) return fallback;
      if (!current() || !(minion.当前生命值 > 0)) {
        finish();
        return fallback;
      }
      // A placement draw is allowed, but callbacks cannot move a not-yet-committed summon.
      if (!committed) return fallback;
      // Native knockback temporarily vacates its cell between restore/save/coordinate writes.
      if (!busy && !hurting && !alive()) {
        finish();
        return fallback;
      }
      try {
        return guarded(fn)(...args);
      } catch (error) {
        if (error !== expired && current()) throw error;
        finish();
        return fallback;
      }
    };
  const navigation = getWorldActorNavigation(runtime, actor);
  const BaseStatus = lifetime.projectile?.createStatusType() ?? runtime.types.状态效果;
  class Status extends BaseStatus {
    constructor(...args) {
      check();
      super(...args);
      check();
    }
  }
  const movement = createWorldOwnedMonsterMovement(runtime, minion, lifetime, check, Status);
  const path = guarded((x, y) => {
    const result = movement.path(x, y);
    minion.通向目标路径 = result?.slice() ?? result;
    return result;
  });
  const eligible = (target) => {
    check();
    return (
      point(target?.x, target?.y) &&
      dungeon[target.y][target.x].关联怪物 === target &&
      isWorldWeaponTarget(runtime, target) &&
      !(target instanceof runtime.types.远射陷阱) &&
      !(target instanceof runtime.types.巡逻怪物)
    );
  };
  const effect = guarded((...args) => runtime.rules.effects.计划显示格子特效(...args));
  const ports = {
    actor,
    managedLifetime: true,
    world: {
      dungeon,
      monsterAnimations: animations,
      monsterStatuses: statuses,
      get monsters() {
        check();
        return world.所有怪物;
      },
    },
    data: { monsterStates: runtime.data.怪物状态, cellTypes: runtime.data.单元格类型 },
    types: {
      monster: runtime.types.怪物,
      skeletonMinion: runtime.types.骷髅仆从,
      rangedTrap: runtime.types.远射陷阱,
      patrolMonster: runtime.types.巡逻怪物,
    },
    canTarget: eligible,
    retire: () => {
      if (done) return;
      const x = minion.x,
        y = minion.y;
      finish();
      if (lifetime.current()) runtime.rules.effects.计划显示格子特效([{ x, y }], 'FFFFFF');
    },
    damage: guarded((target, amount, source) => {
      if (!alive() || !eligible(target) || !world.所有怪物.includes(target)) return;
      const method = target.受伤;
      check();
      return lifetime.remote
        ? invokeWorldActorMonsterDamage(runtime, actor, target, method, [amount, source], check)
        : invokeGuardedMonsterDamage(runtime, target, method, [amount, source], check);
    }),
    navigation: { getPath: () => minion.计算路径 },
    effects: {
      getLineOfSight: () => guarded(navigation.lineOfSight),
      getDeepCompare: () =>
        guarded(
          (left, right) =>
            left === right ||
            (typeof left?.受伤 !== 'function' && left?.x === right?.x && left?.y === right?.y),
        ),
      getStraightPath: () => guarded(navigation.straightPath),
      getPlanCellEffects: () => effect,
      getPositionAvailable: () =>
        guarded(
          (x, y) =>
            point(x, y) &&
            !runtime.players
              .list()
              .some(
                (body) =>
                  isWorldActorPresent(runtime, body) && body.position.x === x && body.position.y === y,
              ) &&
            runtime.rules.placement.位置是否可用(x, y, true, false),
        ),
      getCheckMovement: () => guarded(navigation.canMove),
      getRandom: () => guarded(() => runtime.state.game.prng()),
      getNow: () => guarded(() => runtimeDateNow(runtime)),
    },
  };
  const attack = () => {
    if (!alive() || ['冻结', '眩晕'].includes(statuses.get(minion)?.类型)) return false;
    if (!world.所有怪物.includes(minion.仇恨)) return false;
    return attackSkeletonMinion(actor, minion, ports);
  };
  const advance = (withAttack = true) => {
    if (!Number.isFinite(minion.生命周期) || minion.生命周期 <= 0) {
      finish();
      return;
    }
    minion.生命周期--;
    inAction = true;
    try {
      minion.目标 = selectSkeletonTarget(actor, minion, ports);
      if (mercenary)
        moveMercenaryMinion(actor, minion, ports, () =>
          moveSkeletonMinion(actor, minion, ports, movement.move),
        );
      else moveSkeletonMinion(actor, minion, ports, movement.move);
      if (withAttack && alive()) attack();
    } finally {
      inAction = false;
      // A natural final action still attacks before the original white dissipation cue.
      // Stale, cancelled or already-dead executions keep their quiet cleanup path.
      if (minion.生命周期 <= 0 && alive() && world.所有怪物.includes(minion)) ports.retire();
      else if (minion.生命周期 <= 0 || !current() || minion.当前生命值 <= 0) finish();
    }
  };
  const record = {
    actor,
    minion,
    current,
    finish,
    relocate: relocation.move,
    get committed() {
      return committed;
    },
    get busy() {
      return busy || hurting || inAction || relocation.active;
    },
    commit() {
      check();
      committed = true;
      if (!alive() || !world.所有怪物.includes(minion)) throw expired;
    },
    /** Birth-only restore of a proven native arena root, without cell placement. */
    commitRestoredStash() {
      check();
      if (
        committed ||
        shouldTickWorldSurvivalMonster(runtime, minion) !== false ||
        minion.当前生命值 <= 0 ||
        !point(minion.x, minion.y) ||
        dungeon[minion.y][minion.x].关联怪物 === minion ||
        world.所有怪物.filter((value) => value === minion).length !== 1 ||
        summons.filter((value) => value === minion).length !== 1 ||
        runtime.players.list().some((body) => body !== actor && body.summons.includes(minion))
      )
        throw expired;
      committed = true;
    },
    /** Retire only this execution generation; a native respawn preserves the actual unit graph. */
    retireForRespawn() {
      if (!mercenary || busy || hurting || inAction || relocation.active) return null;
      check();
      if (!alive() || !world.所有怪物.includes(minion)) return null;
      const status = statuses.get(minion) ?? null;
      done = true;
      state.active.delete(record);
      animations.delete(minion);
      return { status };
    },
    // This path is reachable only by the registered mercenary manager, outside
    // an AI/relocation callback. It retires the captured execution, not the unit.
    detachForTravel() {
      if (!mercenary || busy || hurting || inAction || relocation.active) return null;
      check();
      if (!alive() || !world.所有怪物.includes(minion)) return null;
      const status = statuses.get(minion) ?? null;
      done = true;
      statuses.delete(minion);
      animations.delete(minion);
      const cell = dungeon[minion.y]?.[minion.x];
      if (cell?.关联怪物 === minion) {
        cell.关联怪物 = null;
        if (cell.类型 === runtime.data.单元格类型.怪物)
          cell.类型 = cell.关联物品 ? runtime.data.单元格类型.物品 : (minion.当前格 ?? null);
      }
      world.所有怪物 = world.所有怪物.filter((entry) => entry !== minion);
      removeFrom(summons);
      minion.血条元素?.remove();
      minion.血条元素 = null;
      minion.仇恨 = null;
      minion.目标 = null;
      minion.目标路径 = [];
      minion.通向目标路径 = [];
      return { status };
    },
    restoreTravelStatus(previous) {
      if (!mercenary || previous == null) return;
      check();
      if (!alive()) throw expired;
      if (getStatusContext(previous)?.worldSnare === true) {
        // The unit's real manager/placement is already admitted above. Its net
        // effect keeps the original world source, not this purchaser's body.
        const restored = renewWorldFishingNetStatus(runtime, minion, previous);
        check();
        statuses.set(minion, restored);
        retireActorStatusEffect(previous);
        check();
        if (!snapshotWorldFishingNetStatus(runtime, restored)) throw expired;
        return;
      }
      const sourceActor = getStatusContext(previous)?.actor;
      if (
        !sourceActor ||
        !runtime.players.has(sourceActor.id) ||
        runtime.players.require(sourceActor.id) !== sourceActor ||
        (runtime.players.localIsObserver && sourceActor === getLocalActor(runtime))
      ) {
        retireActorStatusEffect(previous);
        return;
      }
      // A different body may have applied poison/corrosion to this unit. Keep
      // that effect owner, not the mercenary's purchaser, under the new floor.
      const SourceBase =
        sourceActor === actor
          ? BaseStatus
          : isWorldActor(runtime, sourceActor)
            ? createWorldActorProjectileContext(runtime, sourceActor).createStatusType()
            : statusTypeFor(runtime, sourceActor);
      const localSource = sourceActor === getLocalActor(runtime);
      if (!localSource && typeof SourceBase.restoreLive !== 'function') throw expired;
      class TravelStatus extends SourceBase {
        更新状态() {
          if (current()) return super.更新状态();
        }
        移除状态() {
          if (current()) return super.移除状态();
        }
      }
      const restored = localSource
        ? restoreLiveActorStatusEffect(
            TravelStatus,
            sourceActor,
            minion,
            previous,
            getLocalStatusEffectPorts(runtime),
          )
        : TravelStatus.restoreLive(minion, previous);
      check();
      statuses.set(minion, restored);
      retireActorStatusEffect(previous);
      check();
    },
    select: () => run(() => selectSkeletonTarget(actor, minion, ports)),
    nearest: () => run(() => findNearestSkeletonMonsterTarget(actor, minion, ports)),
    move: () => run(() => advance(false)),
    attack: () => run(attack),
    hurt(amount, source) {
      if (shouldTickWorldSurvivalMonster(runtime, minion) === false) return;
      if (relocation.active) return;
      if (!alive()) {
        finish();
        return;
      }
      if (hurting) return;
      hurting = true;
      try {
        return damageSkeletonMinion(actor, minion, amount, source, ports);
      } catch (error) {
        if (error !== expired && current()) throw error;
        finish();
      } finally {
        hurting = false;
        if (!current() || minion.当前生命值 <= 0) finish();
      }
    },
    path: access(path, []),
    targetPath: access(movement.targetPath, null),
    escape: access(movement.escape, null),
    terrain: access(() => movement.terrain(minion)),
    randomMove: access(movement.randomMove),
    restore: access(movement.restore),
    save: access(movement.save),
    canMove: access(movement.canMove, false),
    isValid: access(movement.isValid, false),
    plan: access(movement.plan, null),
    draw: (draw) => {
      if (current() && minion.当前生命值 > 0) return access(draw)();
    },
    turn: () =>
      run(() => {
        statuses.get(minion)?.更新状态();
        if (!alive()) {
          finish();
          return;
        }
        // Conveyors retain their original status-only phase; action-count auras remain native.
        if (dungeon[minion.y][minion.x].关联物品 instanceof runtime.types.传送带) return;
        const actions =
          Number.isSafeInteger(minion.本回合行动次数) && minion.本回合行动次数 > 0
            ? Math.min(minion.本回合行动次数, 32)
            : 1;
        for (let i = 0; i < actions && alive(); i++) advance();
        minion.本回合行动次数 = 1;
      }),
  };
  return record;
}
