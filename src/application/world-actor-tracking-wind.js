import { createWorldActorWeaponWorkflow } from './world-actor-weapon-workflow.js';
import { createWorldTrackingWindMovement } from './world-actor-tracking-movement.js';
import { isWorldWeaponTarget } from './world-actor-targeting.js';
import { callWeaponPort, invokeWeaponEffect } from '../features/combat/weapon-calls.js';
import { trackWorldActorWeaponWork } from './world-actor-weapons.js';
import { useTrackingWindMissile } from '../features/items/tracking-wind-missile-launch.js';
import { findNearbyPlacement } from '../world/nearby-placement.js';
import { getLocalActor } from './actor-directory.js';
import { damageWorldActorProjectile } from './monster-damage.js';
import { invokeWorldActorMonsterDamage } from './monster-damage-credit.js';
import { createWorldEntityRelocation } from './world-entity-relocation.js';
import { ActorDirectory } from '../core/player-directory.js';
import { isWorldActor, itemDomainsFor } from './actor-rules.js';
import { getItemOwner } from '../features/items/ownership.js';
import {
  createWorldActorProjectileContext,
  getWorldActorProjectileContext,
} from './world-actor-projectiles.js';
import { getWorldFloorEpoch, onWorldFloorEpochChange } from './world-floor-lifetime.js';
import { getWorldSurvivalCompoundBackups } from './world-survival-stone.js';
import { peekWorldActorFusion } from './world-actor-fusion.js';
import { validateHostTrackingWindShape } from '../persistence/host-tracking-wind.js';
import {
  explodeTrackingWindMissile,
  findNearestTrackingWindTarget,
  moveTrackingWindMissile,
} from '../features/projectiles/tracking-wind-missile.js';

const states = new WeakMap();
const launches = new WeakSet();
const kind = '追踪风弹弹头';
const own = (value, key) => {
  const field = value && Object.getOwnPropertyDescriptor(value, key);
  return field && Object.hasOwn(field, 'value') ? field.value : undefined;
};
const writable = (value, key) => {
  const field = value && Object.getOwnPropertyDescriptor(value, key);
  return Boolean(field && Object.hasOwn(field, 'value') && field.writable);
};
const nativeArray = (value) => Array.isArray(value) && Object.getPrototypeOf(value) === Array.prototype;
const nativeMap = (value) =>
  value != null && Object.getPrototypeOf(value) === Map.prototype && Reflect.ownKeys(value).length === 0;
const keyMap = (value) => {
  const prototype = value && Object.getPrototypeOf(value);
  if (![Map.prototype, WeakMap.prototype].includes(prototype) || Reflect.ownKeys(value).length) return null;
  const operations = {
    prototype,
    get: own(prototype, 'get'),
    set: own(prototype, 'set'),
    delete: own(prototype, 'delete'),
    has: own(prototype, 'has'),
  };
  if (!['get', 'set', 'delete', 'has'].every((key) => typeof operations[key] === 'function')) return null;
  try {
    Reflect.apply(operations.has, value, [value]);
  } catch {
    return null;
  }
  return operations;
};
const keyMapCurrent = (value, operations) =>
  Object.getPrototypeOf(value) === operations.prototype &&
  Reflect.ownKeys(value).length === 0 &&
  ['get', 'set', 'delete', 'has'].every((key) => own(operations.prototype, key) === operations[key]);
const method = (value, key) => {
  for (let cursor = value; cursor; cursor = Object.getPrototypeOf(cursor)) {
    const field = Object.getOwnPropertyDescriptor(cursor, key);
    if (field) return Object.hasOwn(field, 'value') ? field.value : undefined;
  }
  return undefined;
};
const reject = (value, message) => {
  if (!value) throw new TypeError('Tracking wind checkpoint: ' + message);
};

function nativeWind(runtime, missile) {
  const Type = own(runtime.types, kind),
    Monster = own(runtime.types, '怪物');
  if (
    typeof Type !== 'function' ||
    typeof Monster !== 'function' ||
    Object.getPrototypeOf(Type.prototype) !== Monster.prototype ||
    Object.getPrototypeOf(missile ?? {}) !== Type.prototype ||
    own(missile, '类型') !== kind
  )
    return null;
  const methods = new Map();
  for (
    let cursor = Type.prototype;
    cursor && cursor !== Object.prototype;
    cursor = Object.getPrototypeOf(cursor)
  )
    for (const key of Reflect.ownKeys(cursor)) {
      const field = Object.getOwnPropertyDescriptor(cursor, key);
      if (key !== 'constructor' && typeof field.value === 'function' && !methods.has(key))
        methods.set(key, field.value);
    }
  for (const [key, value] of methods) if (method(missile, key) !== value) return null;
  return { Type, Monster, prototype: Type.prototype, parent: Monster.prototype, methods };
}

function nativeWindCurrent(runtime, missile, source) {
  return (
    source &&
    own(runtime.types, kind) === source.Type &&
    own(runtime.types, '怪物') === source.Monster &&
    Object.getPrototypeOf(source.prototype) === source.parent &&
    Object.getPrototypeOf(missile) === source.prototype &&
    own(missile, '类型') === kind &&
    ['x', 'y', '强化', '当前生命值', '生命周期', '本回合行动次数'].every((key) =>
      Object.hasOwn(Object.getOwnPropertyDescriptor(missile, key) ?? {}, 'value'),
    ) &&
    [...source.methods].every(([key, value]) => method(missile, key) === value)
  );
}

function windValues(missile) {
  const ttl = own(missile, '生命周期'),
    actions = own(missile, '本回合行动次数'),
    health = own(missile, '当前生命值');
  return (
    writable(missile, '生命周期') &&
    Number.isSafeInteger(ttl) &&
    ttl >= 1 &&
    ttl <= 25 &&
    writable(missile, '本回合行动次数') &&
    Number.isSafeInteger(actions) &&
    actions >= 0 &&
    actions <= 32 &&
    Number.isFinite(health) &&
    health > 0 &&
    typeof own(missile, '强化') === 'boolean' &&
    getItemOwner(missile) === undefined
  );
}

/** This frame is actor/floor state, not the missile's done flag or remaining lifetime. */
function captureFrame(runtime, actor, anchor = null, cold = false) {
  const directory = runtime.players,
    state = runtime.state,
    world = state.world,
    game = state.game;
  reject(
    directory instanceof ActorDirectory &&
      directory.localIsObserver === true &&
      isWorldActor(runtime, actor) &&
      directory.has(actor.id) &&
      directory.require(actor.id) === actor &&
      !runtime.disposed &&
      !state.network?.联机模式 &&
      (cold ? !runtime.nativeHost?.closed : runtime.nativeHost && !runtime.nativeHost.closed),
    'a physical native caster and current rules host are required',
  );
  const dungeon = world.地牢,
    size = world.地牢大小,
    floor = world.当前层数,
    roomMap = world.房间地图,
    statuses = world.怪物状态表,
    animations = world.怪物动画状态,
    floors = world.所有地牢层,
    initialRoster = world.所有怪物,
    types = runtime.types,
    data = runtime.data,
    rules = runtime.rules,
    host = cold ? null : runtime.nativeHost,
    cellTypes = data.单元格类型,
    monsterStates = data.怪物状态,
    Cell = types.单元格,
    attributes = actor.attributes,
    position = actor.position,
    domains = itemDomainsFor(runtime, actor),
    weapon = domains?.weapon,
    statusOps = keyMap(statuses),
    animationOps = keyMap(animations),
    epoch = getWorldFloorEpoch(runtime),
    monsterCell = cellTypes.怪物,
    itemCell = cellTypes.物品,
    wallCell = cellTypes.墙壁,
    activeMonsterState = monsterStates.活跃;
  reject(
    Number.isSafeInteger(size) &&
      size > 0 &&
      size <= 512 &&
      Number.isSafeInteger(floor) &&
      nativeArray(dungeon) &&
      dungeon.length === size &&
      dungeon.every((row) => nativeArray(row) && row.length === size) &&
      nativeMap(floors) &&
      nativeArray(initialRoster) &&
      statusOps &&
      animationOps &&
      typeof Cell === 'function' &&
      weapon,
    'native floor, roster, status maps and caster domains are required',
  );
  const point = (x, y) =>
    Number.isSafeInteger(x) &&
    Number.isSafeInteger(y) &&
    x >= 0 &&
    y >= 0 &&
    x < size &&
    y < size &&
    Object.getPrototypeOf(dungeon[y]?.[x] ?? {}) === Cell.prototype &&
    own(dungeon[y][x], 'x') === x &&
    own(dungeon[y][x], 'y') === y;
  reject(point(own(position, 'x'), own(position, 'y')), 'caster has no original native floor cell');
  let live = true,
    lastRoster = initialRoster;
  const current = () => {
    if (!live) return false;
    let valid = false,
      roster;
    try {
      valid =
        !runtime.disposed &&
        runtime.state === state &&
        state.world === world &&
        state.game === game &&
        !state.network?.联机模式 &&
        runtime.players === directory &&
        directory.localIsObserver === true &&
        directory.has(actor.id) &&
        directory.require(actor.id) === actor &&
        isWorldActor(runtime, actor) &&
        itemDomainsFor(runtime, actor) === domains &&
        domains.weapon === weapon &&
        actor.attributes === attributes &&
        actor.position === position &&
        (cold ? !runtime.nativeHost?.closed : runtime.nativeHost === host && !host.closed) &&
        runtime.types === types &&
        types.单元格 === Cell &&
        runtime.data === data &&
        runtime.rules === rules &&
        data.单元格类型 === cellTypes &&
        cellTypes.怪物 === monsterCell &&
        cellTypes.物品 === itemCell &&
        cellTypes.墙壁 === wallCell &&
        data.怪物状态 === monsterStates &&
        world.地牢 === dungeon &&
        world.地牢大小 === size &&
        world.当前层数 === floor &&
        monsterStates.活跃 === activeMonsterState &&
        point(own(position, 'x'), own(position, 'y')) &&
        world.房间地图 === roomMap &&
        world.怪物状态表 === statuses &&
        world.怪物动画状态 === animations &&
        world.所有地牢层 === floors &&
        nativeMap(floors) &&
        nativeArray((roster = world.所有怪物)) &&
        keyMapCurrent(statuses, statusOps) &&
        keyMapCurrent(animations, animationOps) &&
        getWorldFloorEpoch(runtime) === epoch &&
        (!anchor || anchor.current());
    } catch {
      /* An unreadable original frame permanently loses authority. */
    }
    if (!valid) live = false;
    else lastRoster = roster;
    return valid;
  };
  return {
    runtime,
    actor,
    directory,
    state,
    game,
    world,
    dungeon,
    size,
    floor,
    roomMap,
    statuses,
    animations,
    floors,
    initialRoster,
    lastRoster: () => lastRoster,
    types,
    data,
    rules,
    host,
    cellTypes,
    monsterStates,
    Cell,
    statusOps,
    animationOps,
    monsterCell,
    itemCell,
    wallCell,
    point,
    current,
  };
}

function stateFor(runtime) {
  let state = states.get(runtime);
  if (state) return state;
  state = { records: new WeakMap(), active: new Set(), births: new Set(), busy: 0, disposed: false };
  states.set(runtime, state);
  const off = runtime.events?.on?.('team:arrived', () => cancelWorldTrackingWind(runtime));
  const offEpoch = onWorldFloorEpochChange(runtime, () => cancelWorldTrackingWind(runtime));
  const offActor = runtime.players?.onRemove?.((actor) => cancelWorldTrackingWind(runtime, actor));
  runtime.onDispose?.(() => {
    state.disposed = true;
    const errors = [];
    for (const action of [() => cancelWorldTrackingWind(runtime), off, offEpoch, offActor])
      try {
        action?.();
      } catch (error) {
        errors.push(error);
      }
    if (errors.length) throw errors[0];
  });
  return state;
}

/** Retain a tombstone in the weak map: a removed projectile must never fall back to local AI. */
export function getWorldTrackingWind(runtime, missile) {
  return states.get(runtime)?.records.get(missile) ?? null;
}

/** Launch may put a head under its owner. Preserve that overlap on re-entry only while
 * the exact native source is still alive on the owner's current floor and cell. */
export function getWorldTrackingWindAtOwner(runtime, actor) {
  const world = runtime.state.world;
  const { x, y } = actor.position;
  const head = world.地牢[y]?.[x]?.关联怪物;
  const record = getWorldTrackingWind(runtime, head);
  return record?.actor === actor &&
    record.current() &&
    head.x === x &&
    head.y === y &&
    head.当前生命值 > 0 &&
    head.生命周期 > 0 &&
    world.所有怪物.includes(head)
    ? head
    : null;
}

export function cancelWorldTrackingWind(runtime, actor) {
  const state = states.get(runtime),
    errors = [];
  for (const birth of [...(state?.births ?? [])])
    if (!actor || birth.controls.some((control) => control.actor === actor))
      try {
        birth.discard();
      } catch (error) {
        errors.push(error);
      }
  for (const record of [...(state?.active ?? [])])
    if (!actor || record.actor === actor)
      try {
        record.finish();
      } catch (error) {
        errors.push(error);
      }
  if (errors.length) throw errors[0];
}

export function prepareWorldTrackingWind(runtime) {
  const state = states.get(runtime);
  if (!state?.active.size || state.busy || state.births.size) return;
  const listed = new Set(runtime.state.world.所有怪物);
  for (const record of state.active) if (!record.current() || !listed.has(record.missile)) record.finish();
}

/** An owned projectile has its own turn; generic hostile AI must not gate it on the observer. */
export function runWorldTrackingWindTurn(runtime, missile) {
  const record = getWorldTrackingWind(runtime, missile);
  if (!record) return false;
  record.turn();
  return true;
}

function bindProjectile(runtime, missile, lifetime, born = null) {
  const state = stateFor(runtime),
    actor = lifetime.actor,
    frame = captureFrame(runtime, actor, lifetime, born !== null),
    source = nativeWind(runtime, missile);
  reject(
    !state.disposed &&
      source &&
      !state.records.has(missile) &&
      getWorldActorProjectileContext(runtime, missile) === null &&
      windValues(missile),
    'a fresh native missile may acquire one inert source controller',
  );
  const { world, dungeon, statuses, roomMap, size, monsterStates, animations } = frame;
  let done = false,
    busy = false,
    committed = false,
    control = null,
    birth = born;
  const cells = new Map();
  // active() belongs to the missile. current() deliberately does not: target
  // source:null stun states keep their independent original actor/floor context.
  lifetime = createWorldActorProjectileContext(runtime, actor, {
    current: frame.current,
    active: () => !done && committed && !birth?.open && current(),
  });
  const current = () => {
    try {
      return (
        !state.disposed &&
        lifetime.current() &&
        nativeWindCurrent(runtime, missile, source) &&
        getItemOwner(missile) === undefined
      );
    } catch {
      return false;
    }
  };
  const expired = new TypeError('Tracking projectile lifetime changed');
  const check = () => {
    if (done || !current()) throw expired;
  };
  const point = frame.point;
  const rememberCell = () => {
    const x = own(missile, 'x'),
      y = own(missile, 'y');
    if (!point(x, y)) return false;
    const cell = dungeon[y][x];
    if (own(cell, '关联怪物') !== missile) return false;
    cells.set(cell, { x, y, covered: own(missile, '当前格') });
    return true;
  };
  const alive = () =>
    !done && committed && !birth?.open && current() && own(missile, '当前生命值') > 0 && rememberCell();
  const finish = () => {
    if (done) return;
    done = true;
    state.active.delete(control);
    const errors = [],
      cleanup = (action) => {
        try {
          action();
        } catch (error) {
          errors.push(error);
        }
      };
    let owned = false;
    cleanup(() => {
      owned = nativeWindCurrent(runtime, missile, source) && getItemOwner(missile) === undefined;
    });
    if (owned) {
      cleanup(rememberCell);
      for (const [cell, location] of cells)
        cleanup(() => {
          if (
            Object.getPrototypeOf(cell) !== frame.Cell.prototype ||
            own(cell, 'x') !== location.x ||
            own(cell, 'y') !== location.y ||
            own(cell, '关联怪物') !== missile
          )
            return;
          if (own(cell, '类型') === frame.monsterCell) {
            // Restore the source's original covered cell type, including stairs;
            // this is the native occupancy rule, not a new movement or loot action.
            const covered = location.covered;
            cell.类型 =
              covered === frame.monsterCell || (covered === frame.itemCell && own(cell, '关联物品') === null)
                ? null
                : (covered ?? null);
          }
          cell.关联怪物 = null;
        });
      const rosters = new Set([frame.initialRoster, frame.lastRoster()]);
      cleanup(() => {
        if (
          runtime.state.world === world &&
          world.地牢 === dungeon &&
          world.当前层数 === frame.floor &&
          world.房间地图 === roomMap &&
          world.怪物状态表 === statuses &&
          world.怪物动画状态 === animations
        )
          rosters.add(world.所有怪物);
      });
      cleanup(() => {
        if (!nativeMap(frame.floors)) return;
        const cached = Map.prototype.get.call(frame.floors, frame.floor),
          roster = own(cached, '所有怪物');
        const maps = own(cached, '怪物状态表') === statuses && own(cached, '怪物动画状态') === animations;
        if (
          own(cached, '地牢数组') === dungeon &&
          own(cached, '房间地图') === roomMap &&
          (maps || roster === frame.initialRoster || roster === frame.lastRoster())
        )
          rosters.add(roster);
      });
      for (const roster of rosters)
        cleanup(() => {
          if (!nativeArray(roster)) return;
          for (let index = roster.length - 1; index >= 0; index--)
            if (own(roster, index) === missile) Array.prototype.splice.call(roster, index, 1);
        });
      cleanup(() => Reflect.apply(frame.statusOps.delete, statuses, [missile]));
      cleanup(() => Reflect.apply(frame.animationOps.delete, animations, [missile]));
      for (const [key, value] of [
        ['血条元素', null],
        ['目标路径', []],
        ['通向目标路径', []],
        ['当前生命值', 0],
      ])
        cleanup(() => {
          const field = Object.getOwnPropertyDescriptor(missile, key);
          if (field ? Object.hasOwn(field, 'value') && field.writable : Object.isExtensible(missile))
            missile[key] = value;
        });
    }
    cells.clear();
    if (errors.length) throw errors[0];
  };
  const requireCaller = (selected) => {
    if (selected !== actor && selected !== getLocalActor(runtime))
      throw new TypeError('Tracking projectile requires its owner or this runtime turn coordinator');
  };
  const relocation = createWorldEntityRelocation(runtime, missile, {
    kind: 'monster',
    current: () => !done && current(),
    present: () => alive() && world.所有怪物.includes(missile),
    busy: () => busy,
    retire: finish,
  });
  const run = (selected, action) => {
    if (done || !committed || birth?.open) return;
    if (relocation.active) return;
    if (!alive()) {
      finish();
      return;
    }
    requireCaller(selected);
    if (busy) return;
    busy = true;
    state.busy++;
    try {
      return action();
    } catch (error) {
      if (error !== expired && current()) throw error;
      finish();
    } finally {
      busy = false;
      state.busy--;
      if (!current() || missile.当前生命值 <= 0) finish();
    }
  };
  const hurt = (amount, source) => {
    if (done || !committed || birth?.open) return;
    if (relocation.active) return;
    if (!alive()) {
      finish();
      return;
    }
    check();
    state.busy++;
    try {
      return damageWorldActorProjectile(runtime, actor, missile, amount, source, check);
    } catch (error) {
      if (error !== expired && current()) throw error;
    } finally {
      state.busy--;
      if (!current() || missile.当前生命值 <= 0) finish();
    }
  };
  const retire = (reason) => {
    try {
      hurt(999, reason);
    } finally {
      finish();
    }
  };
  const eligible = (target) => {
    check();
    return (
      point(target?.x, target?.y) &&
      dungeon[target.y][target.x].关联怪物 === target &&
      isWorldWeaponTarget(runtime, target)
    );
  };
  const BaseStatus = lifetime.createStatusType();
  class Status extends BaseStatus {
    constructor(...args) {
      check();
      super(...args);
      check();
    }
  }
  const ports = {
    actor,
    world: {
      get monsters() {
        check();
        return world.所有怪物;
      },
      get dungeon() {
        check();
        return dungeon;
      },
      get dungeonSize() {
        check();
        return size;
      },
    },
    data: {
      activeMonsterState: monsterStates.活跃,
      get stunColor() {
        check();
        return runtime.data.效果颜色编号映射[runtime.data.效果名称编号映射.眩晕];
      },
      get stunIcon() {
        check();
        return runtime.state.render.图标映射.眩晕;
      },
    },
    types: { trackingWindMissile: runtime.types.追踪风弹弹头, statusEffect: Status },
    effects: {
      getPlanCellEffects:
        () =>
        (...args) => {
          check();
          const result = runtime.rules.effects.计划显示格子特效(...args);
          check();
          return result;
        },
    },
    canTarget: eligible,
    alive,
    retire,
    damage(target, amount, source) {
      if (!alive() || !eligible(target)) return;
      const method = target.受伤;
      check();
      invokeWorldActorMonsterDamage(runtime, actor, target, method, [amount, source], check);
      check();
    },
  };
  const movement = createWorldTrackingWindMovement(runtime, missile, lifetime, check, Status);
  const nearest = () => findNearestTrackingWindTarget(actor, missile, ports);
  const explode = () => explodeTrackingWindMissile(actor, missile, ports);
  const advance = () =>
    moveTrackingWindMissile(actor, missile, ports, {
      findTarget: nearest,
      findPath(x, y) {
        const path = movement.path(x, y);
        missile.通向目标路径 = path?.slice() ?? path;
        return path;
      },
      moveBase: movement.move,
      explode,
    });
  const record = {
    actor,
    missile,
    current: () => !done && committed && !birth?.open && current(),
    finish,
    relocate: relocation.move,
    canRelocate: (x, y) => run(actor, () => movement.isValid(x, y)),
    hurt,
    nearest: (selected) => run(selected, nearest),
    explode: (selected) => run(selected, explode),
    move: (selected) => run(selected, advance),
    turn: () =>
      run(actor, () => {
        if (!alive()) {
          finish();
          return;
        }
        statuses.get(missile)?.更新状态();
        if (!alive()) {
          finish();
          return;
        }
        if (dungeon[missile.y][missile.x].关联物品 instanceof runtime.types.传送带) return;
        const actions =
          Number.isSafeInteger(missile.本回合行动次数) && missile.本回合行动次数 > 0
            ? Math.min(missile.本回合行动次数, 32)
            : 1;
        for (let i = 0; i < actions && alive(); i++) advance();
        missile.本回合行动次数 = 1;
      }),
  };
  control = {
    actor,
    missile,
    frame,
    context: lifetime,
    current: () => !done && current(),
    pending: () => !committed || busy || relocation.active || Boolean(birth?.open),
    finish,
    snapshot() {
      reject(
        !done &&
          !this.pending() &&
          alive() &&
          windValues(missile) &&
          state.records.get(missile) === record &&
          getWorldActorProjectileContext(runtime, missile) === lifetime,
        'only committed, idle, original active missiles may be captured',
      );
      const index = Array.prototype.indexOf.call(world.所有怪物, missile);
      reject(index >= 0, 'active missile has no original roster index');
      return {
        ownerId: actor.id,
        floor: frame.floor,
        index,
        remaining: own(missile, '生命周期'),
        phase: 'active',
      };
    },
    commit(remaining = null) {
      reject(
        !done &&
          !committed &&
          !busy &&
          !relocation.active &&
          current() &&
          (!birth || birth.committing) &&
          windValues(missile) &&
          rememberCell() &&
          Array.prototype.filter.call(world.所有怪物, (value) => value === missile).length === 1 &&
          getWorldActorProjectileContext(runtime, missile) === null,
        'inert missile birth changed before commitment',
      );
      if (remaining !== null) {
        reject(
          Number.isSafeInteger(remaining) && remaining >= 1 && remaining <= 25,
          'remaining lifetime is invalid',
        );
        missile.生命周期 = remaining;
      }
      reject(current() && windValues(missile), 'remaining lifetime hydration changed the native source');
      lifetime.bind(missile);
      reject(
        current() && getWorldActorProjectileContext(runtime, missile) === lifetime,
        'missile source binding did not retain its fresh context',
      );
      committed = true;
      return true;
    },
    closeBirth() {
      reject(
        !done && committed && birth && !birth.open,
        'the complete cold birth must close before activation',
      );
      birth = null;
    },
  };
  state.records.set(missile, record);
  state.active.add(control);
  return control;
}

/** Start with a weapon binding; launched heads deliberately outlive that inventory instance. */
export function useWorldTrackingWind(runtime, execution, user) {
  const { item } = execution;
  if (launches.has(item)) return false;
  launches.add(item);
  const state = stateFor(runtime);
  state.busy++;
  try {
    return launchWorldTrackingWind(runtime, execution, user);
  } finally {
    state.busy--;
    launches.delete(item);
  }
}

function launchWorldTrackingWind(runtime, execution, user) {
  const { actor, item } = execution;
  const workflow = createWorldActorWeaponWorkflow(runtime, execution);
  const { scope, lifetime, data, inventory, id } = workflow;
  scope.requireAvailable();
  if (user !== undefined && user !== actor.position)
    throw new TypeError('Tracking missile origin belongs to another actor');
  const size = runtime.state.world.地牢大小;
  const point = (x, y) =>
    Number.isSafeInteger(size) &&
    size > 0 &&
    Number.isSafeInteger(x) &&
    Number.isSafeInteger(y) &&
    x >= 0 &&
    y >= 0 &&
    x < size &&
    y < size &&
    Boolean(lifetime.dungeon[y]?.[x]);
  if (
    stateFor(runtime).disposed ||
    !(actor.attributes.当前生命值 > 0) ||
    !point(actor.position.x, actor.position.y) ||
    !Number.isSafeInteger(item.堆叠数量) ||
    item.堆叠数量 <= 0 ||
    data.get('冷却剩余') !== 0 ||
    (data.has('静默回合') && (!Number.isFinite(data.get('静默回合')) || data.get('静默回合') > 0))
  )
    return false;
  const cooldown = callWeaponPort(scope, scope.ports, 'getFinalWeaponCooldown', [item]);
  if (!Number.isFinite(cooldown) || cooldown < 0) return false;
  const call = (name, ...args) => invokeWeaponEffect(scope, callWeaponPort(scope, scope.ports, name), args);
  const available = (x, y, ignoreOwner) => {
    scope.requireAvailable();
    if (
      !point(x, y) ||
      runtime.players
        .list()
        .some(
          (body) =>
            !(ignoreOwner === false && body === actor) && body.position.x === x && body.position.y === y,
        )
    )
      return false;
    const result = runtime.rules.placement.位置是否可用(x, y, false);
    scope.requireAvailable();
    return result;
  };
  let record,
    committed = false;
  const release = trackWorldActorWeaponWork(item);
  try {
    const ports = {
      assertActor(selected) {
        if (selected !== actor) throw new TypeError('Tracking missile requires its weapon actor');
        scope.check();
      },
      generation: {
        findPosition: () =>
          findNearbyPlacement({
            getOrigin: () => actor.position,
            getSize: () => size,
            isAvailable: available,
          }),
      },
      equipment: { getCooldown: () => cooldown, refresh: () => call('getRefreshEquipment') },
      inventory: {
        destroy: (_actor, target, direct) => {
          if (target !== item) throw new TypeError('Tracking missile can only consume its own stack');
          return call('getDestroyItem', id, direct);
        },
        refresh: () => call('getRefreshInventory'),
      },
      projectiles: {
        create: () => {
          scope.requireAvailable();
          const projectile = new runtime.types.追踪风弹弹头({ 强化: item.强化 });
          scope.requireAvailable();
          record = bindProjectile(runtime, projectile, lifetime);
          return projectile;
        },
      },
      placement: {
        place: (_actor, projectile, spawn) => {
          if (!available(spawn.x, spawn.y, false)) return false;
          const placed = runtime.rules.placement.放置怪物到单元格(projectile, spawn.x, spawn.y);
          return (
            placed === true &&
            workflow.current() &&
            inventory.get(id) === item &&
            actor.attributes.当前生命值 > 0 &&
            lifetime.dungeon[spawn.y]?.[spawn.x]?.关联怪物 === projectile
          );
        },
      },
    };
    committed =
      useTrackingWindMissile(actor, item, actor.position, ports) === true && record?.commit() === true;
    return committed;
  } finally {
    if (!committed) record?.finish();
    release();
  }
}

function windLike(runtime, value) {
  if (!value || typeof value !== 'object') return false;
  const Type = runtime.types[kind];
  return (
    own(value, '类型') === kind ||
    own(value, '类名') === kind ||
    (typeof Type === 'function' && Object.prototype.isPrototypeOf.call(Type.prototype, value))
  );
}

function floorGraphs(runtime) {
  const world = runtime.state.world;
  reject(nativeMap(world.所有地牢层), 'the original native floor directory is missing');
  const views = [
    {
      floor: world.当前层数,
      dungeon: world.地牢,
      roster: world.所有怪物,
      timers: world.所有计时器,
      statuses: world.怪物状态表,
      current: true,
    },
  ];
  // A same-floor cache is an obsolete serialization mirror, not a second live roster.
  for (const [floor, cached] of Map.prototype.entries.call(world.所有地牢层))
    if (floor !== world.当前层数)
      views.push({
        floor,
        dungeon: own(cached, '地牢数组'),
        roster: own(cached, '所有怪物'),
        timers: own(cached, '所有计时器'),
        statuses: own(cached, '怪物状态表'),
        current: false,
      });
  for (const view of views)
    reject(
      Number.isSafeInteger(view.floor) &&
        nativeArray(view.dungeon) &&
        view.dungeon.length > 0 &&
        view.dungeon.length <= 512 &&
        view.dungeon.every((row) => nativeArray(row) && row.length === view.dungeon.length) &&
        nativeArray(view.roster) &&
        nativeArray(view.timers),
      'a complete original floor graph is required',
    );
  return views;
}

/** Inspect persisted native item/data aliases, never actor contexts or executable callbacks. */
function rejectWindAliases(runtime, roots) {
  const visited = new Set(),
    queue = roots.map((value) => [value, 0]);
  let scheduled = queue.length;
  const add = (value, depth) => {
    reject(++scheduled <= 4000000 && depth <= 64, 'native alias graph exceeds its inert data limit');
    queue.push([value, depth]);
  };
  while (queue.length) {
    const [value, depth] = queue.pop();
    if (!value || typeof value !== 'object') continue;
    reject(
      !windLike(runtime, value),
      'a wind missile cannot be a timer, private, summon, source or drop alias',
    );
    if (visited.has(value)) continue;
    visited.add(value);
    const prototype = Object.getPrototypeOf(value);
    if (prototype === Map.prototype || prototype === Set.prototype) {
      reject(Reflect.ownKeys(value).length === 0, 'data collections cannot override native methods');
      const iterator = prototype === Map.prototype ? Map.prototype.values : Set.prototype.values;
      for (const entry of Reflect.apply(iterator, value, [])) add(entry, depth + 1);
    } else if (nativeArray(value) || prototype === Object.prototype || prototype === null) {
      for (const [key, field] of Object.entries(Object.getOwnPropertyDescriptors(value))) {
        if (key === 'length' && nativeArray(value)) continue;
        reject(Object.hasOwn(field, 'value'), 'an alias data accessor cannot acquire source authority');
        add(field.value, depth + 1);
      }
    } else {
      // Real items carry data, not arbitrary getters, DOM state, or their execution context.
      const Item = runtime.types.物品;
      if (typeof Item === 'function' && Object.prototype.isPrototypeOf.call(Item.prototype, value))
        add(own(value, '自定义数据'), depth + 1);
    }
  }
}

/** One current/cached grid walk proves every actual source and refuses hidden aliases. */
function validateWindClaims(runtime, claims, hydrated = false) {
  const world = runtime.state.world,
    views = floorGraphs(runtime),
    rosterCounts = new Map(),
    gridCounts = new Map(),
    roots = [],
    Cell = runtime.types.单元格;
  reject(
    runtime.players instanceof ActorDirectory && typeof Cell === 'function',
    'native players and cells are missing',
  );
  for (const [missile, claim] of claims) {
    const { row, control } = claim;
    reject(
      row.phase === 'active' &&
        row.floor === world.当前层数 &&
        control.missile === missile &&
        control.actor.id === row.ownerId &&
        runtime.players.has(row.ownerId) &&
        runtime.players.require(row.ownerId) === control.actor &&
        isWorldActor(runtime, control.actor) &&
        control.frame.world === world &&
        control.current() &&
        windValues(missile) &&
        (!hydrated || own(missile, '生命周期') === row.remaining),
      'active receipt does not name its actual current caster/source frame',
    );
  }
  for (const view of views) {
    const statusOps = keyMap(view.statuses);
    for (let index = 0; index < view.roster.length; index++) {
      const monster = own(view.roster, index);
      reject(monster && typeof monster === 'object', 'a native roster entry is missing');
      if (windLike(runtime, monster)) {
        const claim = claims.get(monster);
        reject(
          view.current &&
            claim &&
            claim.row.index === index &&
            claim.row.floor === view.floor &&
            nativeWind(runtime, monster),
          'a wind missile has no single original current-floor roster root',
        );
        rosterCounts.set(monster, (rosterCounts.get(monster) ?? 0) + 1);
      }
      // The wind's own original coin loot is legitimate. Only a wind embedded
      // as someone else's loot/source/summon is refused; no coin is rewritten.
      roots.push(
        own(monster, '掉落物'),
        own(monster, '偷到的武器列表'),
        own(monster, '携带药水'),
        own(monster, '永久增益'),
      );
      if (statusOps) {
        const status = Reflect.apply(statusOps.get, view.statuses, [monster]);
        roots.push(own(status, '来源'));
      }
    }
    for (let y = 0; y < view.dungeon.length; y++)
      for (let x = 0; x < view.dungeon.length; x++) {
        const cell = own(view.dungeon[y], x);
        reject(
          Object.getPrototypeOf(cell ?? {}) === Cell.prototype &&
            own(cell, 'x') === x &&
            own(cell, 'y') === y,
          'a floor cell is not its exact native position',
        );
        const missile = own(cell, '关联怪物');
        if (windLike(runtime, missile)) {
          const claim = claims.get(missile);
          reject(
            view.current &&
              claim &&
              own(missile, 'x') === x &&
              own(missile, 'y') === y &&
              claim.control.frame.dungeon === view.dungeon &&
              own(cell, '类型') === claim.control.frame.monsterCell,
            'a wind missile has a duplicate, cached, or foreign grid footprint',
          );
          gridCounts.set(missile, (gridCounts.get(missile) ?? 0) + 1);
        }
        roots.push(own(cell, '关联物品'));
      }
    roots.push(...view.timers);
  }
  for (const backup of [
    ...(runtime.state.game.生存挑战备份单元格 ?? []),
    ...getWorldSurvivalCompoundBackups(runtime.state.game),
  ])
    roots.push(own(backup, '关联怪物'), own(backup, '关联物品'));
  const local = getLocalActor(runtime);
  for (const actor of runtime.players.list()) {
    // The browser's local pet registry is weak. Check the same reachable pet roots as
    // the host checkpoint, including recalled pets and items held in the fusion UI.
    const weakPets = actor === local && keyMap(actor.petStatuses)?.prototype === WeakMap.prototype;
    reject(
      nativeMap(actor.inventory) && nativeMap(actor.equipment) && (weakPets || nativeMap(actor.petStatuses)),
      'private native item/status registries are missing',
    );
    const owned = [
      ...Map.prototype.values.call(actor.inventory),
      ...Map.prototype.values.call(actor.equipment),
      ...actor.activePets,
    ];
    roots.push(...owned, ...actor.activeScrolls, ...actor.summons);
    const petStatuses = weakPets
      ? [...owned, ...(runtime.state.game.融合区物品 ?? []), runtime.state.game.融合结果].map((item) =>
          WeakMap.prototype.get.call(actor.petStatuses, item),
        )
      : Map.prototype.values.call(actor.petStatuses);
    for (const status of [...actor.statuses, ...petStatuses]) roots.push(own(status, '来源'));
    const fusion = actor === local ? null : peekWorldActorFusion(runtime, actor);
    roots.push(...(fusion?.items ?? []), fusion?.result);
  }
  roots.push(
    ...(runtime.state.game.融合区物品 ?? []),
    runtime.state.game.融合结果,
    ...(world.所有传送门 ?? []),
  );
  rejectWindAliases(runtime, roots);
  for (const [missile, claim] of claims)
    reject(
      rosterCounts.get(missile) === 1 &&
        gridCounts.get(missile) === 1 &&
        world.所有怪物[claim.row.index] === missile &&
        claim.control.current() &&
        (!hydrated || own(missile, '生命周期') === claim.row.remaining),
      'an active wind source lost its unique roster/grid root during capture',
    );
}

export function snapshotWorldTrackingWind(runtime) {
  const state = states.get(runtime);
  reject(
    !runtime.disposed &&
      !runtime.state.network?.联机模式 &&
      !state?.disposed &&
      !state?.busy &&
      !state?.births.size,
    'busy, pending, uncommitted or retired work cannot be captured',
  );
  const claims = new Map(),
    missiles = [],
    sources = [];
  for (const control of state?.active ?? []) {
    reject(
      runtime.nativeHost && !runtime.nativeHost.closed,
      'an active source requires its current rules host',
    );
    const row = control.snapshot();
    claims.set(control.missile, { row, control });
    missiles.push(row);
    sources.push(control.missile);
  }
  validateWindClaims(runtime, claims, true);
  reject(validateHostTrackingWindShape({ version: 1, missiles }), 'active receipt shape is invalid');
  return { version: 1, missiles, sources };
}

/** Explicit inert birth on fresh decoded missiles. It never replays a weapon cast. */
export function prepareRestoredWorldTrackingWind(runtime, data, { actors, monster } = {}) {
  reject(
    validateHostTrackingWindShape(data) &&
      nativeMap(actors) &&
      typeof monster === 'function' &&
      !runtime.disposed &&
      !runtime.state.network?.联机模式,
    'validated receipts and real actor/monster selectors are required',
  );
  const state = stateFor(runtime);
  reject(!state.disposed && !state.busy && !state.births.size, 'another wind birth or execution is pending');
  cancelWorldTrackingWind(runtime);
  const stateRoot = runtime.state,
    world = stateRoot.world,
    directory = runtime.players,
    entries = [],
    claims = new Map(),
    birth = { open: true, committing: false, controls: [], discard: null };
  let phase = 'prepared';
  const discard = () => {
    if (phase === 'discarded') return false;
    phase = 'discarded';
    birth.open = false;
    state.births.delete(birth);
    const errors = [];
    for (const control of birth.controls)
      try {
        control.finish();
      } catch (error) {
        errors.push(error);
      }
    entries.length = 0;
    if (errors.length) throw errors[0];
    return true;
  };
  birth.discard = discard;
  state.births.add(birth);
  try {
    for (const input of data.missiles) {
      const row = { ...input },
        actor = Map.prototype.get.call(actors, row.ownerId);
      reject(
        runtime.state === stateRoot && runtime.state.world === world && runtime.players === directory,
        'candidate roots changed before source selection',
      );
      const missile = monster(row.floor, row.index);
      reject(
        runtime.state === stateRoot &&
          runtime.state.world === world &&
          runtime.players === directory &&
          !claims.has(missile) &&
          !state.records.has(missile),
        'monster selection changed or reused a source generation',
      );
      const lifetime = createWorldActorProjectileContext(runtime, actor),
        control = bindProjectile(runtime, missile, lifetime, birth);
      birth.controls.push(control);
      entries.push({ row, control });
      claims.set(missile, { row, control });
    }
    validateWindClaims(runtime, claims);
  } catch (error) {
    try {
      discard();
    } catch {
      /* Retain the failed candidate's original error. */
    }
    throw error;
  }
  return Object.freeze({
    commit() {
      reject(
        phase === 'prepared' &&
          birth.open &&
          state.births.has(birth) &&
          !state.disposed &&
          !state.busy &&
          runtime.state === stateRoot &&
          runtime.state.world === world &&
          runtime.players === directory,
        'the inert birth has already closed or changed',
      );
      state.busy++;
      birth.committing = true;
      try {
        validateWindClaims(runtime, claims);
        for (const entry of entries) entry.control.commit(entry.row.remaining);
        validateWindClaims(runtime, claims, true);
        phase = 'committed';
        birth.open = false;
        state.births.delete(birth);
        for (const entry of entries) entry.control.closeBirth();
        return true;
      } catch (error) {
        try {
          discard();
        } catch {
          /* Retain the failed candidate's original error. */
        }
        throw error;
      } finally {
        birth.committing = false;
        state.busy--;
      }
    },
    discard,
  });
}
