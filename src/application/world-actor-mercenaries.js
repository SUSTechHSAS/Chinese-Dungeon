import { isWorldActor, itemDomainsFor, statusTypeFor } from './actor-rules.js';
import { getWorldFloorEpoch } from './world-floor-lifetime.js';
import { shouldTickWorldSurvivalMonster } from './world-survival-stone.js';
import {
  createSkeletonMinionLifetime,
  createWorldActorMercenaryMinionExecution,
  registerWorldActorMercenaryMinion,
  getSkeletonMinion,
} from './world-actor-minions.js';
import {
  getStatusContext,
  retireActorStatusEffect,
  restoreLiveActorStatusEffect,
} from '../features/player/actor-status-effect.js';
import { retireMonsterWork } from './monster-work-lifetime.js';
import { isPreparingNetworkState } from './network-construction.js';
import { createWorldActorProjectileContext } from './world-actor-projectiles.js';
import { getLocalStatusEffectPorts } from './player-status-effect.js';
import { isWorldActorPresent } from './world-actor-presence.js';
import {
  detachWorldFishingNetStatus,
  renewWorldFishingNetStatus,
  snapshotWorldFishingNetStatus,
} from './world-actor-fishing-net.js';

const states = new WeakMap();
const creationLeases = new WeakMap();
const travelTickets = new WeakMap();
const MAX_MERCENARIES = 128;
const MAX_OWNER_MERCENARIES = 20;
const ARRIVAL_DELAY = 500;
const ownValue = (object, key) => Object.getOwnPropertyDescriptor(object, key)?.value;
const remove = (list, unit) => {
  if (!Array.isArray(list)) return;
  for (let index = list.length - 1; index >= 0; index--) if (list[index] === unit) list.splice(index, 1);
};
const occurrences = (list, unit) => list.reduce((count, entry) => count + (entry === unit ? 1 : 0), 0);
const checkpointCheck = (value, message) => {
  if (!value) throw new TypeError(`Mercenary checkpoint: ${message}`);
  return value;
};
function dataField(object, key, optional = false) {
  const descriptor = Object.getOwnPropertyDescriptor(object, key);
  if (!descriptor && optional) return undefined;
  checkpointCheck(descriptor && Object.hasOwn(descriptor, 'value'), `${String(key)} is not plain data`);
  return descriptor.value;
}
function dataArray(value, label, maximum = 4000000) {
  checkpointCheck(
    Array.isArray(value) && Object.getPrototypeOf(value) === Array.prototype,
    `${label} is not a native array`,
  );
  const size = dataField(value, 'length');
  checkpointCheck(Number.isSafeInteger(size) && size >= 0 && size <= maximum, `${label} exceeds its bound`);
  return size;
}
function unitIsCanonical(runtime, actor, unit) {
  const life = ownValue(unit, '生命周期'),
    follow = ownValue(unit, '跟随层数'),
    health = ownValue(unit, '当前生命值');
  return (
    !runtime.disposed &&
    !isPreparingNetworkState(runtime) &&
    isWorldActor(runtime, actor) &&
    typeof runtime.types.佣兵单位 === 'function' &&
    Object.getPrototypeOf(unit) === runtime.types.佣兵单位.prototype &&
    ownValue(unit, '主人') === actor.position &&
    ownValue(unit, '类型') === '佣兵单位' &&
    Number.isFinite(health) &&
    health > 0 &&
    Number.isSafeInteger(life) &&
    life > 0 &&
    life <= 999999 &&
    Number.isSafeInteger(follow) &&
    follow >= 0 &&
    follow <= 3
  );
}
function capturedClock(runtime) {
  const platform = runtime.platform,
    performance = platform.performance;
  // Both production platforms expose performance. The wall-clock fallback is
  // compatibility only; it is not described as a monotonic clock.
  const receiver = performance && typeof performance.now === 'function' ? performance : platform;
  const method = receiver === performance ? performance.now : platform.now;
  checkpointCheck(typeof method === 'function', 'arrival has no platform clock');
  return () => {
    const value = Reflect.apply(method, receiver, []);
    checkpointCheck(Number.isFinite(value), 'arrival clock is not finite');
    return value;
  };
}
function monsterStatus(table, unit) {
  if (Object.getPrototypeOf(table) === WeakMap.prototype)
    return Reflect.apply(WeakMap.prototype.get, table, [unit]) ?? null;
  checkpointCheck(Object.getPrototypeOf(table) === Map.prototype, 'monster status table is not native');
  return Reflect.apply(Map.prototype.get, table, [unit]) ?? null;
}
function checkLiveStatus(runtime, unit, status) {
  if (status == null) return;
  const context = getStatusContext(status);
  checkpointCheck(context && !context.authoritative, 'status lacks its native execution context');
  if (context.worldSnare === true) {
    checkpointCheck(
      context.actor === null &&
        dataField(status, '关联怪物') === unit &&
        snapshotWorldFishingNetStatus(runtime, status),
      'world snare lacks its exact native net/unit receipt',
    );
    return;
  }
  const actor = context.actor,
    directory = runtime.players;
  checkpointCheck(
    isWorldActor(runtime, actor) ||
      (directory.localIsObserver !== true &&
        directory.local === actor &&
        directory.has(actor.id) &&
        directory.require(actor.id) === actor),
    'status owner is not a current real body in this runtime',
  );
  checkpointCheck(dataField(status, '关联怪物') === unit, 'status belongs to another unit');
  for (const key of ['类型', '颜色', '图标'])
    checkpointCheck(typeof dataField(status, key) === 'string', 'invalid status text');
  const duration = dataField(status, '持续时间'),
    remaining = dataField(status, '剩余回合'),
    strength = dataField(status, '强度');
  checkpointCheck(
    Number.isSafeInteger(duration) &&
      duration > 0 &&
      Number.isSafeInteger(remaining) &&
      remaining >= 0 &&
      Number.isFinite(strength) &&
      strength > 0,
    'invalid live status counters',
  );
  dataField(status, '来源');
}

/** Index exact entity identities without calling unit/cell getters or native AI.
 * A cached copy of the current floor is superseded by its authoritative roots,
 * matching the existing host-checkpoint floor collection.
 */
function checkpointMembership(runtime, units) {
  const world = runtime.state.world,
    currentFloor = dataField(world, '当前层数'),
    layers = dataField(world, '所有地牢层');
  checkpointCheck(Object.getPrototypeOf(layers) === Map.prototype, 'floor cache is not a native Map');
  const floors = [...Reflect.apply(Map.prototype.entries, layers, [])].filter(
    ([floor]) => floor !== currentFloor,
  );
  checkpointCheck(floors.length < 256, 'floor cache exceeds its bound');
  floors.push([currentFloor, { 地牢数组: dataField(world, '地牢'), 所有怪物: dataField(world, '所有怪物') }]);
  const result = new Map([...units].map((unit) => [unit, { lists: [], cells: [], summons: [] }]));
  let cellCount = 0;
  for (const [floor, data] of floors) {
    checkpointCheck(Number.isSafeInteger(floor), 'invalid floor identity');
    const monsters = dataField(data, '所有怪物'),
      dungeon = dataField(data, '地牢数组');
    const count = dataArray(monsters, 'monsters'),
      size = dataArray(dungeon, 'dungeon', 512);
    for (let index = 0; index < count; index++) {
      const membership = result.get(dataField(monsters, String(index)));
      if (membership) membership.lists.push({ floor, index });
    }
    for (let y = 0; y < size; y++) {
      const row = dataField(dungeon, String(y));
      checkpointCheck(dataArray(row, 'dungeon row', 512) === size, 'dungeon is not square');
      checkpointCheck((cellCount += size) <= 4000000, 'floor cells exceed their bound');
      for (let x = 0; x < size; x++) {
        const cell = dataField(row, String(x));
        const membership = result.get(dataField(cell, '关联怪物', true));
        if (membership) membership.cells.push({ floor, x, y, cell });
      }
    }
  }
  const bodies = runtime.players.list();
  checkpointCheck(bodies.length <= 256, 'body roster exceeds its bound');
  for (const actor of bodies) {
    const summons = actor.summons,
      count = dataArray(summons, 'summons');
    for (let index = 0; index < count; index++) {
      const membership = result.get(dataField(summons, String(index)));
      if (membership) membership.summons.push(actor);
    }
  }
  return result;
}
function checkMembership(runtime, actor, unit, phase, membership) {
  if (phase === 'arrival') {
    checkpointCheck(
      !membership.lists.length && !membership.cells.length && !membership.summons.length,
      'travelling unit also occupies a floor or summon roster',
    );
    checkpointCheck(
      monsterStatus(runtime.state.world.怪物状态表, unit) === null,
      'travelling status is still installed in the live floor',
    );
    return;
  }
  const paused = shouldTickWorldSurvivalMonster(runtime, unit) === false;
  checkpointCheck(
    membership.lists.length === 1 &&
      membership.cells.length === (paused ? 0 : 1) &&
      membership.summons.length === 1 &&
      membership.summons[0] === actor,
    'active unit is not uniquely admitted',
  );
  const list = membership.lists[0],
    cell = paused
      ? {
          floor: list.floor,
          x: ownValue(unit, 'x'),
          y: ownValue(unit, 'y'),
          cell: runtime.state.world.地牢[unit.y]?.[unit.x],
        }
      : membership.cells[0];
  checkpointCheck(
    list.floor === runtime.state.world.当前层数 &&
      cell.floor === list.floor &&
      cell.x === ownValue(unit, 'x') &&
      cell.y === ownValue(unit, 'y') &&
      Object.getPrototypeOf(cell.cell) === runtime.types.单元格.prototype &&
      dataField(cell.cell, '类型') === (paused ? runtime.data.单元格类型.墙壁 : runtime.data.单元格类型.怪物),
    'active unit lacks its actual current native cell',
  );
}

/** No state allocation, cancellation, RNG, hydration or gameplay callbacks. */
export function snapshotWorldActorMercenaries(runtime) {
  checkpointCheck(
    !runtime.disposed && !isPreparingNetworkState(runtime),
    'runtime is not a live checkpoint authority',
  );
  const state = states.get(runtime);
  if (!state) return [];
  checkpointCheck(
    !state.disposed && state.active.size <= MAX_MERCENARIES,
    'invalid mercenary registry capacity',
  );
  const records = [...state.active],
    owners = new Map();
  if (!records.length) return [];
  for (const record of records) {
    owners.set(record.actor, (owners.get(record.actor) ?? 0) + 1);
    checkpointCheck(
      owners.get(record.actor) <= MAX_OWNER_MERCENARIES &&
        unitIsCanonical(runtime, record.actor, record.minion) &&
        record.current() &&
        !record.busy,
      'unit owner, lifetime, capacity or action is unstable',
    );
  }
  const memberships = checkpointMembership(
    runtime,
    records.map((record) => record.minion),
  );
  return records.map((record) => {
    const snapshot = record.checkpointSnapshot();
    checkMembership(runtime, record.actor, record.minion, snapshot.phase, memberships.get(record.minion));
    checkLiveStatus(runtime, record.minion, snapshot.status);
    checkpointCheck(record.current() && !record.busy, 'unit changed during checkpoint inspection');
    return snapshot;
  });
}
function finishRecords(records) {
  let failure = null;
  for (const record of records) {
    try {
      record.finish();
    } catch (error) {
      failure ??= error;
    }
  }
  if (failure) throw failure;
}

function stateFor(runtime) {
  let state = states.get(runtime);
  if (state) return state;
  state = { records: new WeakMap(), active: new Set(), disposed: false };
  states.set(runtime, state);
  const offRemove = runtime.players.onRemove((actor) => {
    finishRecords([...state.active].filter((record) => record.actor === actor));
  });
  const offArrival = runtime.events?.on?.('team:arrived', () => {
    // A floor switch outside the owned departure path retires the old unit
    // immediately, before the next public/private state graph is projected.
    finishRecords([...state.active].filter((record) => !record.current()));
  });
  runtime.onDispose?.(() => {
    state.disposed = true;
    try {
      finishRecords([...state.active]);
    } finally {
      offRemove();
      offArrival?.();
    }
  });
  return state;
}

function capacity(state, actor) {
  return (
    !state.disposed &&
    state.active.size < MAX_MERCENARIES &&
    [...state.active].filter((record) => record.actor === actor).length < MAX_OWNER_MERCENARIES
  );
}

/** Quote/payment preflight only: never allocates a state, watcher or lifetime. */
export function canCreateWorldActorMercenary(runtime, actor) {
  if (runtime.disposed || !isWorldActor(runtime, actor)) return false;
  const state = states.get(runtime);
  return !state || capacity(state, actor);
}

function captureOwner(runtime, actor, state) {
  const directory = runtime.players,
    world = runtime.state.world,
    types = runtime.types,
    domains = itemDomainsFor(runtime, actor);
  const position = actor.position,
    attributes = actor.attributes,
    inventory = actor.inventory,
    equipment = actor.equipment;
  if (!isWorldActor(runtime, actor) || !domains || !Array.isArray(actor.summons))
    throw new TypeError('Mercenary owner must be a registered native body');
  return () =>
    !state.disposed &&
    !runtime.disposed &&
    runtime.players === directory &&
    runtime.state.world === world &&
    runtime.types === types &&
    isWorldActor(runtime, actor) &&
    itemDomainsFor(runtime, actor) === domains &&
    actor.position === position &&
    actor.attributes === attributes &&
    actor.inventory === inventory &&
    actor.equipment === equipment;
}

/** A host creates this before constructing the real unit. It is not wire data,
 * and binding consumes exactly this runtime/body/floor creation generation.
 */
export function createWorldActorMercenaryLifetime(runtime, actor) {
  if (!isWorldActor(runtime, actor)) throw new TypeError('Mercenary requires a registered native owner');
  const state = stateFor(runtime);
  if (!capacity(state, actor)) throw new RangeError('Native mercenary capacity reached');
  const ownerCurrent = captureOwner(runtime, actor, state);
  const native = createSkeletonMinionLifetime(runtime, actor);
  const current = () => ownerCurrent() && native.current();
  const lease = Object.freeze({
    actor,
    current,
    check() {
      if (!current()) throw new TypeError('Mercenary creation owner or floor changed');
    },
  });
  creationLeases.set(lease, { runtime, actor, state, ownerCurrent, native, consumed: false });
  return lease;
}

export function getWorldActorMercenary(runtime, unit) {
  return states.get(runtime)?.records.get(unit) ?? null;
}

/** A detached paid unit remains registered even while absent from the floor.
 * Checkpoint callers use the explicit snapshot, never infer absence from summons.
 */
export function hasWorldActorMercenaries(runtime) {
  return (states.get(runtime)?.active.size ?? 0) > 0;
}

/** Bind before native placement; the caller pushes the original summons array
 * once and calls commit only after actual cell/world-list admission succeeds.
 */
export function bindWorldActorMercenary(runtime, actor, unit, lease) {
  const creation = creationLeases.get(lease);
  if (
    !creation ||
    creation.consumed ||
    creation.runtime !== runtime ||
    creation.actor !== actor ||
    !lease.current() ||
    !capacity(creation.state, actor) ||
    typeof runtime.types.佣兵单位 !== 'function' ||
    Object.getPrototypeOf(unit) !== runtime.types.佣兵单位.prototype ||
    ownValue(unit, '主人') !== actor.position ||
    ownValue(unit, '类型') !== '佣兵单位' ||
    !Number.isFinite(ownValue(unit, '当前生命值')) ||
    !(ownValue(unit, '当前生命值') > 0) ||
    ownValue(unit, '生命周期') !== 999999 ||
    ownValue(unit, '跟随层数') !== 3 ||
    runtime.players.list().some((body) => body.summons.includes(unit)) ||
    runtime.state.world.所有怪物.includes(unit)
  )
    throw new TypeError('Mercenary binding requires one fresh canonical native unit');
  creation.consumed = true;
  return createMercenaryManager(runtime, actor, unit, creation);
}

/** Dedicated checkpoint admission, not a relaxation of the paid fresh binder.
 * The decoded unit is already in one native floor/cell/summons graph. No place,
 * constructor, AI, payment, follow decrement or stat recalculation is replayed.
 */
export function bindRestoredWorldActorMercenary(runtime, actor, unit) {
  checkpointCheck(
    unitIsCanonical(runtime, actor, unit) &&
      !getSkeletonMinion(runtime, unit) &&
      !states.get(runtime)?.records.has(unit),
    'restored unit must be a new unbound canonical native instance',
  );
  const previous = states.get(runtime);
  checkpointCheck(!previous || capacity(previous, actor), 'restored mercenary capacity reached');
  checkMembership(runtime, actor, unit, 'active', checkpointMembership(runtime, [unit]).get(unit));
  const state = stateFor(runtime),
    ownerCurrent = captureOwner(runtime, actor, state),
    native = createSkeletonMinionLifetime(runtime, actor);
  const record = createMercenaryManager(runtime, actor, unit, { state, ownerCurrent, native });
  try {
    record.commit();
    return record;
  } catch (error) {
    record.finish();
    throw error;
  }
}

function createMercenaryManager(runtime, actor, unit, creation, initialStatus = null, carried = false) {
  const { state } = creation;
  let ownerCurrent = creation.ownerCurrent;
  const world = runtime.state.world;
  const expired = new TypeError('Mercenary owner, unit or travel generation changed');
  let phase = carried ? 'carried' : 'prepared',
    native = null,
    floorLease = creation.native,
    generation = null,
    trip = null,
    status = initialStatus,
    timer = null,
    release = () => {};
  const identity = () =>
    ownerCurrent() &&
    Object.getPrototypeOf(unit) === runtime.types.佣兵单位.prototype &&
    ownValue(unit, '主人') === actor.position &&
    ownValue(unit, '类型') === '佣兵单位';
  const current = () =>
    phase !== 'retired' &&
    identity() &&
    (phase === 'carried' ||
      (phase === 'waiting' ? trip?.arrivalCurrent() === true : native?.current() === true));
  const check = () => {
    if (!current()) throw expired;
  };
  const cancelTimer = () => {
    if (timer !== null) runtime.platform.clearTimeout(timer);
    timer = null;
  };
  const finish = () => {
    if (phase === 'retired') return;
    phase = 'retired';
    generation = null;
    let failure = null;
    const cleanup = (operation) => {
      try {
        operation();
      } catch (error) {
        failure ??= error;
      }
    };
    cleanup(cancelTimer);
    trip = null;
    cleanup(() => retireActorStatusEffect(status));
    status = null;
    // A quiet-detached execution is already a tombstone. Its finish must not
    // revive old cleanup callbacks or permanently retire the carried unit early.
    cleanup(() => native?.finish());
    cleanup(() => remove(floorLease?.summons, unit));
    cleanup(() => {
      if (runtime.players === worldOwnerDirectory && isWorldActor(runtime, actor))
        remove(actor.summons, unit);
    });
    cleanup(() => retireMonsterWork(runtime, unit));
    cleanup(() => {
      unit.生命周期 = 0;
      unit.当前生命值 = 0;
    });
    cleanup(release);
    state.active.delete(record);
    if (failure) throw failure;
  };
  const worldOwnerDirectory = runtime.players;
  const invoke = (name, fallback, ...args) => {
    if (phase !== 'active' && phase !== 'prepared') return fallback;
    if (!current()) {
      finish();
      return fallback;
    }
    return native[name](...args);
  };
  const installExecution = (base) => {
    floorLease = base;
    const token = Symbol('mercenary-floor');
    generation = token;
    const lifetime = {
      ...base,
      current: () => phase !== 'retired' && generation === token && identity() && base.current(),
    };
    native = createWorldActorMercenaryMinionExecution(runtime, unit, lifetime, record);
  };
  const commit = () => {
    if (phase !== 'prepared') throw expired;
    check();
    if (
      occurrences(world.所有怪物, unit) !== 1 ||
      occurrences(actor.summons, unit) !== 1 ||
      runtime.players.list().some((body) => body !== actor && body.summons.includes(unit))
    )
      throw expired;
    if (shouldTickWorldSurvivalMonster(runtime, unit) === false) native.commitRestoredStash();
    else native.commit();
    check();
    phase = 'active';
  };
  const record = {
    actor,
    minion: unit,
    current,
    finish,
    commit,
    get committed() {
      return phase === 'active' && native.committed;
    },
    get busy() {
      return native?.busy === true || phase === 'prepared';
    },
    /** This private manager renews only an already-admitted, quiet, active native unit. */
    captureRespawn() {
      if (phase !== 'active' || !current() || native.busy || !unitIsCanonical(runtime, actor, unit))
        return null;
      const previousAttributes = actor.attributes,
        oldEpoch = getWorldFloorEpoch(runtime),
        previousNative = native,
        previousOwner = ownerCurrent;
      const roots = ['position', 'inventory', 'equipment', 'summons'].map((key) => [key, actor[key]]);
      const dungeon = world.地牢,
        statuses = world.怪物状态表,
        floor = world.当前层数;
      const values = ['x', 'y', '当前生命值', '生命周期', '跟随层数', '主人'].map((key) => [
        key,
        ownValue(unit, key),
      ]);
      const previousStatus = monsterStatus(statuses, unit);
      checkLiveStatus(runtime, unit, previousStatus);
      let retired = false,
        renewed = false;
      const stable = () =>
        !runtime.disposed &&
        runtime.state.world === world &&
        world.地牢 === dungeon &&
        world.怪物状态表 === statuses &&
        world.当前层数 === floor &&
        isWorldActor(runtime, actor) &&
        state.records.get(unit) === record &&
        state.active.has(record) &&
        roots.every(([key, value]) => actor[key] === value) &&
        values.every(([key, value]) => ownValue(unit, key) === value) &&
        occurrences(world.所有怪物, unit) === 1 &&
        occurrences(actor.summons, unit) === 1 &&
        dungeon[unit.y]?.[unit.x]?.关联怪物 === unit &&
        monsterStatus(statuses, unit) === previousStatus;
      const valid = () =>
        !retired &&
        !renewed &&
        stable() &&
        phase === 'active' &&
        current() &&
        native === previousNative &&
        ownerCurrent === previousOwner &&
        actor.attributes === previousAttributes &&
        getWorldFloorEpoch(runtime) === oldEpoch &&
        !native.busy;
      if (!valid()) return null;
      return Object.freeze({
        current: valid,
        retire() {
          if (!valid()) throw new TypeError('Respawn mercenary source changed');
          const receipt = native.retireForRespawn();
          if (!receipt || receipt.status !== previousStatus) throw expired;
          retired = true;
          generation = null;
          phase = 'respawning';
        },
        renew() {
          if (
            !retired ||
            renewed ||
            phase !== 'respawning' ||
            !stable() ||
            actor.attributes === previousAttributes ||
            getWorldFloorEpoch(runtime) === oldEpoch
          )
            throw new TypeError('Respawn mercenary owner rebuild changed');
          renewed = true;
          ownerCurrent = captureOwner(runtime, actor, state);
          phase = 'prepared';
          installExecution(createSkeletonMinionLifetime(runtime, actor));
          commit();
          native.restoreTravelStatus(previousStatus);
          if (!current()) throw expired;
        },
      });
    },
    checkpointSnapshot() {
      check();
      checkpointCheck(
        (phase === 'active' || phase === 'waiting') && !record.busy,
        'finish unit placement or floor departure before saving',
      );
      let travel = null;
      if (phase === 'waiting') {
        checkpointCheck(
          trip &&
            Number.isSafeInteger(timer) &&
            timer > 0 &&
            Number.isFinite(trip.deadline) &&
            typeof trip.clock === 'function' &&
            trip.toFloor === world.当前层数,
          'arrival has no stable scheduled timer',
        );
        travel = {
          fromFloor: trip.floor,
          toFloor: trip.toFloor,
          remainingDelayMs: Math.min(ARRIVAL_DELAY, Math.max(0, trip.deadline - trip.clock())),
        };
      }
      return {
        actor,
        unit,
        phase: phase === 'active' ? 'active' : 'arrival',
        status: phase === 'active' ? monsterStatus(world.怪物状态表, unit) : status,
        travel,
      };
    },
    select: () => invoke('select', null),
    nearest: () => invoke('nearest', null),
    move: () => invoke('move', undefined),
    attack: () => invoke('attack', false),
    hurt: (...args) => invoke('hurt', undefined, ...args),
    path: (...args) => invoke('path', [], ...args),
    targetPath: (...args) => invoke('targetPath', null, ...args),
    escape: (...args) => invoke('escape', null, ...args),
    terrain: () => invoke('terrain', undefined),
    randomMove: () => invoke('randomMove', undefined),
    restore: () => invoke('restore', undefined),
    save: (...args) => invoke('save', undefined, ...args),
    canMove: (...args) => invoke('canMove', false, ...args),
    isValid: (...args) => invoke('isValid', false, ...args),
    plan: () => invoke('plan', null),
    draw: (...args) => invoke('draw', undefined, ...args),
    turn: () => invoke('turn', undefined),
    relocate: (...args) => invoke('relocate', false, ...args),
    depart(provider) {
      if (phase === 'retired') return null;
      if (!identity() || !provider.current() || !(unit.当前生命值 > 0)) {
        finish();
        return null;
      }
      const epoch = getWorldFloorEpoch(runtime),
        dungeon = world.地牢,
        floor = world.当前层数;
      // A repeated departure on the same generation cannot spend a fourth copy
      // of the ticket or decrement the advertised three floor crossings twice.
      if (phase === 'carried' && trip?.epoch === epoch && trip.dungeon === dungeon && trip.floor === floor)
        return trip.ticket;
      if ((phase !== 'active' && phase !== 'waiting') || !current() || native?.busy) {
        finish();
        return null;
      }
      if (
        (phase === 'active' &&
          (occurrences(world.所有怪物, unit) !== 1 || occurrences(actor.summons, unit) !== 1)) ||
        runtime.players.list().some((body) => body !== actor && body.summons.includes(unit)) ||
        (phase === 'waiting' && (world.所有怪物.includes(unit) || actor.summons.includes(unit)))
      ) {
        finish();
        return null;
      }
      const remaining = ownValue(unit, '跟随层数');
      if (!Number.isSafeInteger(remaining) || remaining < 0 || remaining > 3) {
        finish();
        return null;
      }
      if (remaining === 0) {
        finish();
        provider.notify('佣兵的契约已结束，离开了队伍。', '信息');
        return null;
      }
      cancelTimer();
      if (phase === 'active') {
        const detached = native.detachForTravel();
        if (!detached || !identity() || !provider.current() || ownValue(unit, '跟随层数') !== remaining) {
          finish();
          return null;
        }
        status = detached.status;
      }
      generation = null;
      phase = 'carried';
      unit.跟随层数 = remaining - 1;
      const ticket = Object.freeze({ ownerId: actor.id });
      trip = { provider, ticket, epoch, dungeon, floor, arrivalCurrent: () => false };
      travelTickets.set(ticket, record);
      if (getStatusContext(status)?.worldSnare === true) {
        const carriedStatus = status;
        detachWorldFishingNetStatus(
          runtime,
          unit,
          carriedStatus,
          () =>
            current() &&
            phase !== 'retired' &&
            status === carriedStatus &&
            unitIsCanonical(runtime, actor, unit),
        );
      }
      return ticket;
    },
    restoreArrivalTicket(provider, travel) {
      checkpointCheck(
        phase === 'carried' && native === null && trip === null && identity() && provider.current(),
        'arrival restoration cannot reuse an old execution or ticket',
      );
      const ticket = Object.freeze({ ownerId: actor.id });
      trip = {
        provider,
        ticket,
        floor: travel.fromFloor,
        toFloor: travel.toFloor,
        epoch: null,
        dungeon: null,
        arrivalCurrent: () => false,
      };
      travelTickets.set(ticket, record);
      return ticket;
    },
    schedule(ticket, provider, delay = ARRIVAL_DELAY) {
      checkpointCheck(
        Number.isFinite(delay) && delay >= 0 && delay <= ARRIVAL_DELAY,
        'invalid arrival delay',
      );
      if (phase === 'waiting' && trip?.ticket === ticket && trip.provider === provider) return true;
      if (phase !== 'carried' || trip?.ticket !== ticket || trip.provider !== provider) return false;
      if (!identity() || !provider.current()) {
        finish();
        return false;
      }
      const pending = trip;
      const dungeon = world.地牢,
        floor = world.当前层数,
        epoch = getWorldFloorEpoch(runtime),
        summons = actor.summons,
        statuses = world.怪物状态表,
        animations = world.怪物动画状态,
        roomMap = world.房间地图,
        size = world.地牢大小;
      pending.toFloor = floor;
      pending.clock = capturedClock(runtime);
      pending.deadline = pending.clock() + delay;
      // Destination capture occurs after the floor has become authoritative.
      pending.arrivalCurrent = () =>
        identity() &&
        provider.current() &&
        world.地牢 === dungeon &&
        world.当前层数 === floor &&
        getWorldFloorEpoch(runtime) === epoch &&
        actor.summons === summons &&
        world.怪物状态表 === statuses &&
        world.怪物动画状态 === animations &&
        world.房间地图 === roomMap &&
        world.地牢大小 === size;
      phase = 'waiting';
      try {
        timer = runtime.platform.setTimeout(() => {
          if (phase !== 'waiting' || trip !== pending) return;
          timer = null;
          if (!pending.arrivalCurrent()) {
            finish();
            return;
          }
          const valid = () => phase !== 'retired' && trip === pending && pending.arrivalCurrent();
          const requireArrival = () => {
            if (!valid()) throw expired;
          };
          try {
            requireArrival();
            const placement = provider.findPlacement(actor.position.x, actor.position.y);
            requireArrival();
            const x = placement?.x,
              y = placement?.y,
              row = dungeon[y],
              cell = row?.[x];
            const available = () =>
              valid() &&
              Number.isSafeInteger(x) &&
              Number.isSafeInteger(y) &&
              x >= 0 &&
              y >= 0 &&
              x < world.地牢大小 &&
              y < world.地牢大小 &&
              dungeon[y] === row &&
              row[x] === cell &&
              cell instanceof runtime.types.单元格 &&
              !cell.关联怪物 &&
              !runtime.players
                .list()
                .some(
                  (body) =>
                    isWorldActorPresent(runtime, body) && body.position.x === x && body.position.y === y,
                ) &&
              !world.所有怪物.includes(unit) &&
              !runtime.players.list().some((body) => body.summons.includes(unit)) &&
              runtime.rules.placement.位置是否可用(x, y, false);
            if (!placement || !available()) {
              finish();
              if (identity() && provider.current())
                provider.notify('没有空间安置佣兵，佣兵离开了队伍。', '警告');
              return;
            }
            requireArrival();
            phase = 'prepared';
            installExecution(createSkeletonMinionLifetime(runtime, actor));
            requireArrival();
            unit.当前格 = cell.类型;
            if (!available() || runtime.rules.placement.放置怪物到单元格(unit, x, y) !== true) {
              finish();
              return;
            }
            requireArrival();
            if (
              world.地牢[y]?.[x] !== cell ||
              cell.关联怪物 !== unit ||
              occurrences(world.所有怪物, unit) !== 1
            )
              throw expired;
            actor.summons.push(unit);
            commit();
            requireArrival();
            native.restoreTravelStatus(status);
            status = null;
            requireArrival();
            trip = null;
          } catch (error) {
            const stale = error === expired || !valid();
            finish();
            if (!stale) throw error;
          }
        }, delay);
      } catch (error) {
        finish();
        throw error;
      }
      return true;
    },
  };
  release = registerWorldActorMercenaryMinion(runtime, unit, record);
  state.records.set(unit, record);
  state.active.add(record);
  try {
    if (creation.native) installExecution(creation.native);
  } catch (error) {
    finish();
    throw error;
  }
  return record;
}

/** Read-only whole-owner admission. Waiting/travelling or foreign summons are explicitly unsupported. */
export function captureWorldActorRespawnMercenaries(runtime, actor) {
  if (!isWorldActor(runtime, actor)) return null;
  const state = states.get(runtime),
    summons = actor.summons;
  const records = [...(state?.active ?? [])].filter((record) => record.actor === actor);
  if (summons.some((unit) => !records.some((record) => record.minion === unit))) return null;
  const leases = [];
  for (const record of records) {
    const lease = record.captureRespawn();
    if (!lease) return null;
    leases.push(lease);
  }
  let retired = false,
    renewed = false;
  const current = () =>
    !retired &&
    !renewed &&
    actor.summons === summons &&
    isWorldActor(runtime, actor) &&
    leases.every((lease) => lease.current());
  if (!current()) return null;
  return Object.freeze({
    current,
    retire() {
      if (!current()) throw new TypeError('Respawn mercenary roster changed');
      retired = true;
      for (const lease of leases) lease.retire();
    },
    renew() {
      if (!retired || renewed || actor.summons !== summons)
        throw new TypeError('Respawn mercenary roster changed');
      renewed = true;
      for (const lease of leases) lease.renew();
    },
  });
}

/** Native team-floor assembly owns this provider; neither a client-authored
 * floor number nor a saved array can mint a travel ticket or arrival callback.
 */
export function createWorldActorMercenaryTravel(runtime, actor, current, findPlacement, notify) {
  if (
    !isWorldActor(runtime, actor) ||
    ![current, findPlacement, notify].every((fn) => typeof fn === 'function')
  )
    throw new TypeError('Mercenary travel requires a real body and native floor capabilities');
  const state = stateFor(runtime);
  const provider = { current, findPlacement, notify };
  return Object.freeze({
    detach() {
      if (!current() || !isWorldActor(runtime, actor))
        throw new TypeError('Mercenary floor authority expired');
      const carried = [];
      for (const record of [...state.active]) {
        if (record.actor !== actor) continue;
        const ticket = record.depart(provider);
        if (ticket) carried.push(ticket);
      }
      return carried;
    },
    schedule(carried) {
      if (
        !Array.isArray(carried) ||
        carried.length > MAX_OWNER_MERCENARIES ||
        new Set(carried).size !== carried.length
      )
        throw new TypeError('Mercenary arrival requires bounded unique native tickets');
      for (const ticket of carried) {
        const record = travelTickets.get(ticket);
        if (!record || record.actor !== actor || state.records.get(record.minion) !== record)
          throw new TypeError('Mercenary arrival ticket belongs to another body');
        record.schedule(ticket, provider);
      }
    },
    /** Checkpoint-only hydration: retain the already-spent crossing and original
     * counters. The returned arm capability lets the caller finish all source
     * and status restoration before a zero-delay arrival can enter the FIFO.
     */
    restoreArrival(unit, travel, previousStatus = null) {
      checkpointCheck(
        unitIsCanonical(runtime, actor, unit) &&
          !getSkeletonMinion(runtime, unit) &&
          !state.records.has(unit) &&
          current() &&
          capacity(state, actor),
        'arrival needs a new unbound canonical unit and real floor authority',
      );
      checkpointCheck(
        travel &&
          (Object.getPrototypeOf(travel) === Object.prototype || Object.getPrototypeOf(travel) === null) &&
          Object.keys(travel).length === 3,
        'arrival needs a plain travel receipt',
      );
      const fromFloor = dataField(travel, 'fromFloor'),
        toFloor = dataField(travel, 'toFloor'),
        remainingDelayMs = dataField(travel, 'remainingDelayMs');
      const world = runtime.state.world,
        dungeon = world.地牢,
        summons = actor.summons,
        statuses = world.怪物状态表,
        animations = world.怪物动画状态,
        roomMap = world.房间地图,
        size = world.地牢大小,
        epoch = getWorldFloorEpoch(runtime),
        layers = world.所有地牢层;
      checkpointCheck(
        Number.isSafeInteger(fromFloor) &&
          Number.isSafeInteger(toFloor) &&
          fromFloor !== toFloor &&
          toFloor === world.当前层数 &&
          Reflect.apply(Map.prototype.has, layers, [fromFloor]) &&
          Number.isFinite(remainingDelayMs) &&
          remainingDelayMs >= 0 &&
          remainingDelayMs <= ARRIVAL_DELAY,
        'arrival receipt has an invalid source, destination or delay',
      );
      checkMembership(runtime, actor, unit, 'arrival', checkpointMembership(runtime, [unit]).get(unit));
      checkLiveStatus(runtime, unit, previousStatus);
      const ownerCurrent = captureOwner(runtime, actor, state);
      // This quiet native copy verifies that a retired/network status has not
      // been promoted, without tick/stack/source replay or live-map admission.
      let restoredStatus = null;
      if (previousStatus !== null) {
        const statusOwner = getStatusContext(previousStatus).actor;
        restoredStatus =
          getStatusContext(previousStatus).worldSnare === true
            ? renewWorldFishingNetStatus(runtime, unit, previousStatus, {
                targetFloor: toFloor,
                detached: {
                  current: () =>
                    ownerCurrent() &&
                    current() &&
                    unitIsCanonical(runtime, actor, unit) &&
                    runtime.state.world === world &&
                    world.地牢 === dungeon &&
                    world.当前层数 === toFloor &&
                    world.怪物状态表 === statuses &&
                    getWorldFloorEpoch(runtime) === epoch,
                },
              })
            : isWorldActor(runtime, statusOwner)
              ? createWorldActorProjectileContext(runtime, statusOwner)
                  .createStatusType()
                  .restoreLive(unit, previousStatus)
              : restoreLiveActorStatusEffect(
                  statusTypeFor(runtime, statusOwner),
                  statusOwner,
                  unit,
                  previousStatus,
                  getLocalStatusEffectPorts(runtime),
                );
      }
      const record = createMercenaryManager(
        runtime,
        actor,
        unit,
        { state, ownerCurrent, native: null },
        restoredStatus,
        true,
      );
      let ticket;
      try {
        ticket = record.restoreArrivalTicket(provider, { fromFloor, toFloor });
        if (getStatusContext(restoredStatus)?.worldSnare === true)
          detachWorldFishingNetStatus(
            runtime,
            unit,
            restoredStatus,
            () => record.current() && unitIsCanonical(runtime, actor, unit),
          );
        if (previousStatus !== null) retireActorStatusEffect(previousStatus);
      } catch (error) {
        record.finish();
        throw error;
      }
      let armed = false;
      return () => {
        if (armed) return record;
        armed = true;
        try {
          const valid =
            current() &&
            record.current() &&
            unitIsCanonical(runtime, actor, unit) &&
            runtime.state.world === world &&
            world.地牢 === dungeon &&
            world.当前层数 === toFloor &&
            getWorldFloorEpoch(runtime) === epoch &&
            actor.summons === summons &&
            world.怪物状态表 === statuses &&
            world.怪物动画状态 === animations &&
            world.房间地图 === roomMap &&
            world.地牢大小 === size &&
            world.所有地牢层 === layers;
          checkpointCheck(valid, 'deferred arrival authority or roots changed');
          checkMembership(runtime, actor, unit, 'arrival', checkpointMembership(runtime, [unit]).get(unit));
          checkpointCheck(
            record.schedule(ticket, provider, remainingDelayMs),
            'restored arrival could not be armed',
          );
          return record;
        } catch (error) {
          record.finish();
          throw error;
        }
      };
    },
  });
}
