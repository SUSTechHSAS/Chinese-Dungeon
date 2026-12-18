import { ActorDirectory } from '../core/player-directory.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor, itemDomainsFor } from './actor-rules.js';
import { assertItemOwner, getItemOwner } from '../features/items/ownership.js';
import {
  createWorldActorProjectileContext,
  getWorldActorProjectileContext,
} from './world-actor-projectiles.js';
import { invokeGuardedMonsterDamage, invokeWorldActorMonsterDamage } from './monster-damage-credit.js';
import { createChargedWandMonsterEffects } from './charged-wand-monsters.js';
import { getPlantWorldPorts } from './plants.js';
import { getWorldActorNavigation } from './world-actor-targeting.js';
import { getLocalStatusEffectPorts } from './player-status-effect.js';
import { updateMagicRangedPlant, updateRangedPlant } from '../features/plants/lifecycle.js';
import { createWorldEntityRelocation } from './world-entity-relocation.js';
import { shouldTickWorldSurvivalSource, getWorldSurvivalCompoundBackups } from './world-survival-stone.js';
import { getWorldFloorEpoch } from './world-floor-lifetime.js';
import {
  retireActorStatusEffect,
  detachRetiredActorBodyStatus,
  getStatusContext,
} from '../features/player/actor-status-effect.js';

// A source is a native instance and a private execution generation, not an owner field.
const states = new WeakMap();
const plants = new WeakMap();
const lifetimes = new WeakMap();
const births = new WeakMap();
const localDomains = new WeakMap();
const kind = '魔力远射植物';
const mapGet = Map.prototype.get;
const mapSet = Map.prototype.set;
const mapHas = Map.prototype.has;
const mapIterator = Map.prototype[Symbol.iterator];
const arrayFilter = Array.prototype.filter;
const arraySplice = Array.prototype.splice;

function stateFor(runtime) {
  let state = states.get(runtime);
  if (!state) {
    state = {
      records: new WeakMap(),
      active: new Set(),
      births: new Set(),
      generation: Symbol('charged-world'),
      actorGenerations: new WeakMap(),
      busy: 0,
      advancing: 0,
      disposed: false,
    };
    states.set(runtime, state);
    const off = runtime.events?.on?.('team:arrived', () => cancelChargedWandPlants(runtime));
    runtime.onDispose?.(() => {
      state.disposed = true;
      try {
        cancelChargedWandPlants(runtime);
      } finally {
        off?.();
        for (const birth of [...state.births]) closeBirth(birth.token, birth);
      }
    });
  }
  return state;
}

function actorGeneration(state, actor) {
  let generation = state.actorGenerations.get(actor);
  if (!generation) {
    generation = Symbol('charged-actor');
    state.actorGenerations.set(actor, generation);
  }
  return generation;
}

function nativeMap(value) {
  return (
    value instanceof Map &&
    Object.getPrototypeOf(value) === Map.prototype &&
    value.get === mapGet &&
    value.set === mapSet &&
    value.has === mapHas &&
    value[Symbol.iterator] === mapIterator &&
    !Object.hasOwn(value, 'size')
  );
}

function occurrences(list, plant) {
  if (!Array.isArray(list) || Object.getPrototypeOf(list) !== Array.prototype) return -1;
  let count = 0;
  for (let index = 0; index < list.length; index++) if (list[index] === plant) count++;
  return count;
}

function nativeSource(runtime, plant) {
  const prototype = runtime.types[kind]?.prototype;
  if (!prototype || Object.getPrototypeOf(plant) !== prototype) return null;
  const methods = new Map();
  for (let cursor = prototype; cursor && cursor !== Object.prototype; cursor = Object.getPrototypeOf(cursor))
    for (const key of Reflect.ownKeys(cursor)) {
      const descriptor = Object.getOwnPropertyDescriptor(cursor, key);
      if (key !== 'constructor' && typeof descriptor.value === 'function' && !methods.has(key))
        methods.set(key, descriptor.value);
    }
  for (const [key, method] of methods) if (plant[key] !== method) return null;
  return { prototype, methods };
}

function validData(plant, data) {
  if (!nativeMap(data) || typeof plant.强化 !== 'boolean') return false;
  const integer = (key) => Number.isSafeInteger(mapGet.call(data, key)) && mapGet.call(data, key) >= 0;
  const ttl = mapGet.call(data, '倒计时');
  return (
    Number.isSafeInteger(ttl) &&
    ttl > 0 &&
    ttl <= (plant.强化 ? 35 : 25) &&
    mapGet.call(data, '爆炸时间') === -1 &&
    mapGet.call(data, '攻击力') === (plant.强化 ? 14 : 7) &&
    Number.isFinite(mapGet.call(data, '耐久')) &&
    Number.isFinite(mapGet.call(data, '原耐久')) &&
    mapGet.call(data, '原耐久') >= 0 &&
    integer('攻击范围') &&
    integer('冷却') &&
    integer('冷却剩余') &&
    [...data].every(([, value]) => typeof value !== 'number' || Number.isFinite(value))
  );
}

function fieldPins(plant) {
  const keys = [
    '强化',
    '颜色索引',
    '能否拾起',
    '是否正常物品',
    '是否隐藏',
    '是否为隐藏物品',
    '阻碍怪物',
    '类型',
    '名称',
    '图标',
    '材质',
    '品质',
    '堆叠数量',
    '最大堆叠数量',
    '已装备',
    '装备槽位',
    '是否被丢弃',
  ];
  for (const key of keys) {
    const descriptor = Object.getOwnPropertyDescriptor(plant, key);
    if (descriptor && !Object.hasOwn(descriptor, 'value')) return null;
  }
  return new Map(keys.map((key) => [key, plant[key]]));
}

function tombstone(plant, actor = null) {
  const noOperation = () => false;
  return Object.freeze({
    actor,
    plant,
    context: null,
    current: noOperation,
    update: noOperation,
    finish: noOperation,
    relocate: noOperation,
    commit: noOperation,
    check() {
      throw new TypeError('Charged plant has been retired');
    },
    retired: true,
    committed: false,
  });
}

function entryFor(runtime, plant) {
  const entry = plants.get(plant);
  if (entry && entry.runtime !== runtime) throw new TypeError('Charged plant belongs to another runtime');
  return entry ?? null;
}

/** Retired records deliberately keep the native leaf from taking a local fallback. */
export function getChargedWandPlant(runtime, plant) {
  return entryFor(runtime, plant)?.record ?? null;
}

/** A cast's private lease is independent of the consumed/transferred wand and of sibling plants. */
export function createChargedWandLifetime(runtime, actor) {
  const state = stateFor(runtime),
    directory = runtime.players;
  const remote = isWorldActor(runtime, actor);
  if (
    !(directory instanceof ActorDirectory) ||
    !directory.has(actor?.id) ||
    directory.require(actor.id) !== actor ||
    (!remote && actor !== getLocalActor(runtime))
  )
    throw new TypeError('Charged wand requires its actual registered actor');
  const stateRoot = runtime.state,
    game = stateRoot.game,
    world = stateRoot.world;
  const dataRoot = runtime.data,
    typesRoot = runtime.types;
  const cellTypes = dataRoot.单元格类型;
  const itemCell = cellTypes.物品,
    monsterCell = cellTypes.怪物,
    wallCell = cellTypes.墙壁;
  const dungeon = world.地牢,
    statuses = world.怪物状态表,
    animations = world.怪物动画状态;
  const roomMap = world.房间地图,
    size = world.地牢大小,
    floor = world.当前层数;
  const floors = world.所有地牢层,
    attributes = actor.attributes;
  const generation = state.generation,
    ownerGeneration = actorGeneration(state, actor);
  const domains = remote ? itemDomainsFor(runtime, actor) : null,
    weapon = domains?.weapon;
  const epoch = getWorldFloorEpoch(runtime);
  let live = true,
    projectile = null;
  const rootsCurrent = () => {
    if (!live) return false;
    const current =
      !state.disposed &&
      !runtime.disposed &&
      runtime.state === stateRoot &&
      stateRoot.game === game &&
      runtime.data === dataRoot &&
      runtime.types === typesRoot &&
      dataRoot.单元格类型 === cellTypes &&
      cellTypes.物品 === itemCell &&
      cellTypes.怪物 === monsterCell &&
      cellTypes.墙壁 === wallCell &&
      runtime.players === directory &&
      directory.has(actor.id) &&
      directory.require(actor.id) === actor &&
      state.generation === generation &&
      actorGeneration(state, actor) === ownerGeneration &&
      (remote
        ? isWorldActor(runtime, actor) &&
          itemDomainsFor(runtime, actor) === domains &&
          domains.weapon === weapon
        : getLocalActor(runtime) === actor) &&
      actor.attributes === attributes &&
      stateRoot.world === world &&
      world.所有地牢层 === floors &&
      world.地牢 === dungeon &&
      world.怪物状态表 === statuses &&
      world.怪物动画状态 === animations &&
      world.房间地图 === roomMap &&
      world.地牢大小 === size &&
      world.当前层数 === floor &&
      getWorldFloorEpoch(runtime) === epoch;
    if (!current) live = false;
    return current;
  };
  if (remote) projectile = createWorldActorProjectileContext(runtime, actor, { current: rootsCurrent });
  const current = () => rootsCurrent() && (!projectile || projectile.current());
  const expired = new TypeError('Charged wand actor or world lifetime changed');
  const check = () => {
    if (!current()) throw expired;
  };
  const info = {
    runtime,
    state,
    actor,
    directory,
    generation,
    ownerGeneration,
    remote,
    world,
    dungeon,
    statuses,
    animations,
    roomMap,
    size,
    floor,
    floors,
    game,
    stateRoot,
    dataRoot,
    typesRoot,
    cellTypes,
    itemCell,
    monsterCell,
    wallCell,
    current,
    check,
    expired,
  };
  const lifetime = Object.freeze({
    actor,
    world,
    dungeon,
    statuses,
    animations,
    roomMap,
    size,
    current,
    check,
    expired,
    bind(source) {
      check();
      const entry = entryFor(runtime, source);
      if (!entry?.control || entry.control.actor !== actor || entry.control.lifetime !== lifetime)
        throw new TypeError('Charged binding requires its own native plant manager');
      entry.control.bindSource();
      return source;
    },
    damage(target, amount, source, guard = check) {
      guard();
      const method = target.受伤;
      guard();
      return remote
        ? invokeWorldActorMonsterDamage(runtime, actor, target, method, [amount, source], guard)
        : invokeGuardedMonsterDamage(runtime, target, method, [amount, source], guard);
    },
  });
  lifetimes.set(lifetime, info);
  return lifetime;
}

export function cancelChargedWandPlants(runtime, actor) {
  const state = states.get(runtime);
  if (!state) return;
  if (actor) state.actorGenerations.set(actor, Symbol('retired-charged-actor'));
  else state.generation = Symbol('retired-charged-world');
  const errors = [];
  for (const control of [...state.active])
    if (!actor || actor === control.actor)
      try {
        control.finish(true);
      } catch (error) {
        errors.push(error);
      }
  if (errors.length) throw errors[0];
}

export function prepareChargedWandPlants(runtime) {
  for (const control of [...(states.get(runtime)?.active ?? [])]) control.prepare();
}

function stashReceipt(runtime, info, plant, x, y, cell) {
  const { world, game, dungeon, floor, cellTypes, wallCell } = info;
  if (
    runtime.state.world !== world ||
    runtime.state.game !== game ||
    world.当前层数 !== floor ||
    world.地牢 !== dungeon ||
    game.生存挑战激活 !== true ||
    runtime.data.单元格类型 !== cellTypes ||
    cellTypes.墙壁 !== wallCell ||
    shouldTickWorldSurvivalSource(runtime, plant) !== false ||
    dungeon[y]?.[x] !== cell ||
    cell?.关联物品 !== null ||
    cell.关联怪物 !== null ||
    cell.类型 !== wallCell ||
    cell.背景类型 !== wallCell ||
    occurrences(world.所有计时器, plant) !== 1
  )
    return null;
  const ring = game.生存挑战备份单元格,
    extra = getWorldSurvivalCompoundBackups(game);
  if (!Array.isArray(ring) || !Array.isArray(extra)) return null;
  let receipt = null;
  for (const list of [ring, extra])
    for (const backup of list)
      if (backup?.关联物品 === plant) {
        if (receipt || backup.x !== x || backup.y !== y || backup.标识 !== cell.标识) return null;
        receipt = { backup, list };
      }
  return receipt;
}

/** Bind before native placement; cold birth instead adopts its already-decoded graph. */
export function bindChargedWandPlant(runtime, plant, lifetime) {
  return createPlantRecord(runtime, plant, lifetime);
}

function createPlantRecord(runtime, plant, lifetime, restored = null, birth = null) {
  if (!plant || typeof plant !== 'object') throw new TypeError('Charged plant must be a native object');
  if (plants.has(plant)) {
    entryFor(runtime, plant);
    throw new TypeError('Charged plant is already registered');
  }
  const info = lifetimes.get(lifetime);
  if (!info || info.runtime !== runtime)
    throw new TypeError('Charged plant requires its original private lifetime');
  const {
    state,
    actor,
    world,
    dungeon,
    statuses,
    animations,
    roomMap,
    size,
    floor,
    floors,
    itemCell,
    monsterCell,
  } = info;
  const dead = tombstone(plant, actor);
  plants.set(plant, { runtime, record: dead, control: null });
  state.records.set(plant, dead);
  const source = nativeSource(runtime, plant),
    data = plant.自定义数据,
    id = plant.唯一标识;
  const fields = fieldPins(plant),
    owner = getItemOwner(plant),
    originalTimers = world.所有计时器;
  if (
    !source ||
    !fields ||
    id == null ||
    !['symbol', 'string', 'number'].includes(typeof id) ||
    !validData(plant, data) ||
    plant.能否拾起 !== false ||
    plant.是否正常物品 !== false ||
    !Number.isSafeInteger(size) ||
    size <= 0 ||
    !Array.isArray(dungeon) ||
    dungeon.length !== size ||
    !nativeMap(floors) ||
    occurrences(originalTimers, plant) !== (restored ? 1 : 0) ||
    getWorldActorProjectileContext(runtime, plant)
  )
    throw new TypeError('Charged plant has no authentic native draft/birth');
  assertItemOwner(actor, plant);
  info.check();
  const configuration = new Map(data),
    mutable = new Set(['倒计时', '耐久', '冷却剩余']);
  const knownTimers = new Set([originalTimers]),
    knownCells = new Set(),
    statusCleaners = new Map();
  let x = restored?.x ?? null,
    y = restored?.y ?? null;
  let row = x === null ? null : dungeon[y],
    cell = x === null ? null : row?.[x];
  if (cell) knownCells.add(cell);
  let committed = Boolean(restored),
    done = false,
    busy = false,
    moving = false,
    binding = false;
  let relocationTimers = null,
    relocationCell = null,
    control,
    context;
  const expired = new TypeError('Charged plant is no longer deployed in its original world');
  const point = (px, py) =>
    Number.isSafeInteger(px) &&
    Number.isSafeInteger(py) &&
    px >= 0 &&
    py >= 0 &&
    px < size &&
    py < size &&
    Boolean(dungeon[py]?.[px]);
  const configurationCurrent = (ignorePosition = false) => {
    if (
      runtime.types[kind]?.prototype !== source.prototype ||
      Object.getPrototypeOf(plant) !== source.prototype ||
      plant.自定义数据 !== data ||
      plant.唯一标识 !== id ||
      getItemOwner(plant) !== owner ||
      !validData(plant, data) ||
      data.size !== configuration.size
    )
      return false;
    for (const [key, method] of source.methods) if (plant[key] !== method) return false;
    for (const [key, value] of fields) if (!Object.is(plant[key], value)) return false;
    for (const [key, value] of configuration)
      if (!mutable.has(key) && (!mapHas.call(data, key) || !Object.is(mapGet.call(data, key), value)))
        return false;
    return ignorePosition || !committed || (plant.x === x && plant.y === y);
  };
  const cellCurrent = () => point(x, y) && dungeon[y] === row && row[x] === cell;
  const phase = () => {
    if (done || !info.current() || !configurationCurrent()) return 'expired';
    if (!committed) {
      const count = occurrences(world.所有计时器, plant);
      return world.所有计时器 === originalTimers && count >= 0 && count <= 1 ? 'draft' : 'expired';
    }
    if (!cellCurrent() || occurrences(world.所有计时器, plant) !== 1) return 'expired';
    if (cell.关联物品 === plant && shouldTickWorldSurvivalSource(runtime, plant) !== false) {
      knownTimers.add(world.所有计时器);
      return 'active';
    }
    if (stashReceipt(runtime, info, plant, x, y, cell)) {
      knownTimers.add(world.所有计时器);
      return 'stashed';
    }
    return 'expired';
  };
  const sourceCurrent = () =>
    !done &&
    !moving &&
    configurationCurrent() &&
    info.current() &&
    (binding ? ['draft', 'active', 'stashed'].includes(phase()) : !birth?.open && phase() === 'active');
  const check = () => {
    if (moving || birth?.open || phase() !== 'active') throw expired;
    context.check();
  };
  let domains = null;
  if (!info.remote) {
    domains = localDomains.get(runtime);
    if (!domains) {
      domains = { weapon: { status: getLocalStatusEffectPorts(runtime) } };
      localDomains.set(runtime, domains);
    }
  }
  context = createWorldActorProjectileContext(runtime, actor, {
    ...(domains ? { localDomains: domains } : {}),
    current: sourceCurrent,
    shouldTickStatus: () => sourceCurrent() && !binding && phase() === 'active',
    status(scope, status, dispose) {
      if (done || !scope.current()) dispose();
      else {
        const target = status.关联怪物,
          recipient = getStatusContext(status)?.actor;
        const Pet = runtime.types.宠物;
        const map = target
          ? typeof Pet === 'function' && target instanceof Pet
            ? recipient?.petStatuses
            : statuses
          : null;
        const weak = map && Object.getPrototypeOf(map) === WeakMap.prototype;
        statusCleaners.set(status, {
          dispose,
          target,
          recipient,
          map,
          get: weak ? WeakMap.prototype.get : mapGet,
          delete: weak ? WeakMap.prototype.delete : Map.prototype.delete,
        });
      }
    },
  });
  const cachedOwned = () => {
    if (runtime.state.world !== world || world.所有地牢层 !== floors || !nativeMap(floors)) return null;
    const cached = mapGet.call(floors, floor);
    return cached &&
      cached.地牢数组 === dungeon &&
      cached.房间地图 === roomMap &&
      (!Object.hasOwn(cached, '怪物状态表') || cached.怪物状态表 === statuses) &&
      (!Object.hasOwn(cached, '怪物动画状态') || cached.怪物动画状态 === animations)
      ? cached
      : null;
  };
  const cleanAliases = () => {
    const cached = cachedOwned();
    if (cached && occurrences(cached.所有计时器, plant) >= 0) knownTimers.add(cached.所有计时器);
    const ownsCurrent =
      runtime.state.world === world &&
      world.地牢 === dungeon &&
      world.当前层数 === floor &&
      world.房间地图 === roomMap &&
      world.怪物状态表 === statuses &&
      world.怪物动画状态 === animations;
    if (ownsCurrent && occurrences(world.所有计时器, plant) >= 0) knownTimers.add(world.所有计时器);
    const advancing = state.advancing > 0;
    for (const target of knownCells) {
      if (target.关联物品 !== plant) continue;
      target.关联物品 = null;
      if (target.类型 === itemCell) target.类型 = target.关联怪物 ? monsterCell : null;
    }
    const replacements = new Map();
    for (const list of knownTimers) {
      if (occurrences(list, plant) <= 0) continue;
      const next = arrayFilter.call(list, (entry) => entry != null && entry !== plant);
      replacements.set(list, next);
      if (advancing) {
        for (let index = 0; index < list.length; index++) if (list[index] === plant) list[index] = null;
      } else {
        for (let index = list.length - 1; index >= 0; index--)
          if (list[index] === plant) arraySplice.call(list, index, 1);
      }
    }
    if (ownsCurrent && replacements.has(world.所有计时器)) {
      const previous = world.所有计时器;
      world.所有计时器 = replacements.get(previous);
      if (cached?.所有计时器 === previous) cached.所有计时器 = world.所有计时器;
    }
    if (cached && replacements.has(cached.所有计时器))
      cached.所有计时器 = replacements.get(cached.所有计时器);
  };
  const finish = (quiet = false) => {
    const first = !done;
    done = true;
    state.active.delete(control);
    const errors = [];
    const clean = (operation) => {
      try {
        operation();
      } catch (error) {
        errors.push(error);
      }
    };
    clean(cleanAliases);
    const cleaners = [...statusCleaners];
    statusCleaners.clear();
    for (const [status, entry] of cleaners)
      clean(() => {
        if (!quiet) return entry.dispose();
        try {
          retireActorStatusEffect(status);
        } finally {
          if (entry.map && Reflect.apply(entry.get, entry.map, [entry.target]) === status)
            Reflect.apply(entry.delete, entry.map, [entry.target]);
          else if (!entry.target && entry.recipient) detachRetiredActorBodyStatus(entry.recipient, status);
        }
      });
    if (errors.length) throw errors[0];
    return first;
  };
  const base = getPlantWorldPorts(runtime);
  const guarded = (method, receiver, args = []) => {
    check();
    const result = Reflect.apply(method, receiver, args);
    check();
    return result;
  };
  const plantLifetime = {
    actor,
    world,
    dungeon,
    statuses,
    animations,
    roomMap,
    size,
    check,
    expired,
    current: () => sourceCurrent() && phase() === 'active',
    damage(target, amount, sourceItem, guard = check) {
      guard();
      const result = context.damage(target, amount, sourceItem);
      guard();
      return result;
    },
  };
  const monsters = createChargedWandMonsterEffects(runtime, plantLifetime, check);
  const navigation = info.remote ? getWorldActorNavigation(runtime, actor) : null;
  const ports = {
    ...base,
    check,
    canTarget: monsters.canTarget,
    world: {
      dungeon,
      dungeonSize: size,
      monsterAnimations: animations,
      get monsters() {
        check();
        return world.所有怪物;
      },
    },
    effects: {
      ...base.effects,
      getNotify: () => () => {},
      getCheckLineOfSight:
        () =>
        (...args) =>
          guarded(navigation?.lineOfSight ?? base.effects.getCheckLineOfSight(), undefined, args),
      getStraightPath:
        () =>
        (...args) =>
          guarded(navigation?.straightPath ?? base.effects.getStraightPath(), undefined, args),
      getPlanCellEffects:
        () =>
        (...args) =>
          guarded(base.effects.getPlanCellEffects(), undefined, args),
    },
    monster: {
      ...base.monster,
      getDamage: (target) => (amount, sourceItem) => monsters.damage(target, amount, sourceItem),
      moveTarget: (target, dx, dy) => monsters.knockback(monsters.resolveTarget(target), dx, dy),
    },
  };
  const movingCurrent = () =>
    !done &&
    moving &&
    committed &&
    info.current() &&
    configurationCurrent(true) &&
    cellCurrent() &&
    world.所有计时器 === relocationTimers &&
    occurrences(relocationTimers, plant) === 1 &&
    (!relocationCell ||
      (dungeon[relocationCell.y] === relocationCell.row &&
        relocationCell.row[relocationCell.x] === relocationCell.cell));
  const relocation = createWorldEntityRelocation(runtime, plant, {
    kind: 'item',
    current: movingCurrent,
    present: () => movingCurrent() && point(plant.x, plant.y) && dungeon[plant.y][plant.x].关联物品 === plant,
    busy: () => busy,
    retire: finish,
  });
  const heldCurrent = () => {
    const generation = state.generation,
      ownerGeneration = actorGeneration(state, actor);
    const bornClosed = Boolean(birth?.open);
    return () =>
      !bornClosed &&
      !done &&
      state.generation === generation &&
      actorGeneration(state, actor) === ownerGeneration &&
      !birth?.open;
  };
  const bindSource = () => {
    if (done || !info.current() || !configurationCurrent()) throw expired;
    const existing = getWorldActorProjectileContext(runtime, plant);
    if (existing && existing !== context) throw new TypeError('Charged source context cannot be overwritten');
    binding = true;
    try {
      context.bind(plant);
      if (getWorldActorProjectileContext(runtime, plant) !== context) throw expired;
    } finally {
      binding = false;
    }
  };
  const record = Object.freeze({
    actor,
    plant,
    context,
    finish,
    get current() {
      const held = heldCurrent();
      return () => held() && !moving && committed && phase() === 'active' && context.current();
    },
    get check() {
      const held = heldCurrent();
      return () => {
        if (!held()) throw expired;
        return check();
      };
    },
    commit() {
      if (done || committed || moving || birth?.open) return false;
      info.check();
      if (
        !point(plant.x, plant.y) ||
        dungeon[plant.y][plant.x].关联物品 !== plant ||
        occurrences(world.所有计时器, plant) !== 1
      ) {
        finish();
        return false;
      }
      x = plant.x;
      y = plant.y;
      row = dungeon[y];
      cell = row[x];
      knownCells.add(cell);
      committed = true;
      check();
      return true;
    },
    get update() {
      const held = heldCurrent();
      return () => {
        if (!held() || moving || relocation.active || busy) return false;
        const before = phase();
        if (before === 'stashed') return false;
        if (before !== 'active') {
          finish();
          return false;
        }
        busy = true;
        state.busy++;
        state.advancing++;
        try {
          check();
          return updateMagicRangedPlant(plant, () => updateRangedPlant(plant, ports, finish), finish);
        } catch (error) {
          if (error !== expired && info.current()) throw error;
          finish();
          return false;
        } finally {
          busy = false;
          state.busy--;
          state.advancing--;
          if (!done && !info.current()) finish();
        }
      };
    },
    get relocate() {
      const held = heldCurrent();
      return (nextX, nextY, externalCheck = () => {}) => {
        if (!held() || busy || moving || relocation.active || phase() !== 'active') return false;
        moving = true;
        state.busy++;
        relocationTimers = world.所有计时器;
        relocationCell = point(nextX, nextY)
          ? { x: nextX, y: nextY, row: dungeon[nextY], cell: dungeon[nextY][nextX] }
          : null;
        if (relocationCell) knownCells.add(relocationCell.cell);
        try {
          const result = relocation.move(nextX, nextY, externalCheck);
          if (
            result &&
            movingCurrent() &&
            relocationCell &&
            relocationCell.cell.关联物品 === plant &&
            plant.x === nextX &&
            plant.y === nextY
          ) {
            x = nextX;
            y = nextY;
            row = relocationCell.row;
            cell = relocationCell.cell;
            return true;
          }
          return false;
        } finally {
          moving = false;
          state.busy--;
          relocationTimers = null;
          relocationCell = null;
          if (!done && phase() === 'expired') finish();
        }
      };
    },
    get committed() {
      return committed;
    },
    get retired() {
      return done;
    },
    get phase() {
      return phase();
    },
  });
  control = {
    actor,
    plant,
    lifetime,
    record,
    info,
    finish,
    bindSource,
    prepare() {
      if (done || birth?.open || busy || moving || relocation.active) return;
      const currentPhase = phase();
      if (currentPhase === 'expired') finish();
    },
    cleanRetiredAliases: cleanAliases,
    snapshot() {
      if (
        done ||
        birth?.open ||
        !committed ||
        busy ||
        moving ||
        relocation.active ||
        !configurationCurrent() ||
        !['active', 'stashed'].includes(phase()) ||
        getWorldActorProjectileContext(runtime, plant) !== context
      )
        throw new TypeError('Checkpoint charged plant has no stable original execution graph');
      return {
        id: String(id),
        kind,
        actorId: actor.id,
        itemOwnerId: owner?.id ?? null,
        floor,
        x,
        y,
        phase: phase(),
      };
    },
    validateBirth(expected) {
      if (
        !birth?.open ||
        done ||
        busy ||
        moving ||
        !committed ||
        !configurationCurrent() ||
        phase() !== expected.phase ||
        x !== expected.x ||
        y !== expected.y ||
        floor !== expected.floor ||
        String(id) !== expected.id ||
        actor.id !== expected.actorId ||
        (owner?.id ?? null) !== expected.itemOwnerId
      )
        throw new TypeError('Charged plant birth graph changed before publication');
    },
  };
  plants.set(plant, { runtime, record, control });
  state.records.set(plant, record);
  state.active.add(control);
  try {
    if (!birth) bindSource();
    else if (phase() !== restored.phase) throw expired;
  } catch (error) {
    finish(true);
    throw error;
  }
  return record;
}

function plainRecord(value, keys) {
  if (!value || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) return false;
  const fields = Object.getOwnPropertyDescriptors(value);
  return (
    Reflect.ownKeys(fields).length === keys.length &&
    keys.every((key) => Object.hasOwn(fields[key] ?? {}, 'value'))
  );
}

function isMagic(runtime, value) {
  const Type = runtime.types[kind];
  return typeof Type === 'function' && value instanceof Type;
}

/** Logical current/cached roots only. An obsolete current-floor cache is not its live timer. */
function magicGraph(runtime) {
  const world = runtime.state.world,
    floors = world.所有地牢层;
  if (!nativeMap(floors)) throw new TypeError('Charged graph needs the native floor directory');
  const graphs = [
    {
      floor: world.当前层数,
      dungeon: world.地牢,
      timers: world.所有计时器,
      monsters: world.所有怪物,
      roomMap: world.房间地图,
    },
  ];
  for (const [floor, value] of floors)
    if (floor !== world.当前层数)
      graphs.push({
        floor,
        dungeon: value?.地牢数组,
        timers: value?.所有计时器,
        monsters: value?.所有怪物,
        roomMap: value?.房间地图,
      });
  const found = new Map();
  const add = (plant, category, ref) => {
    if (!isMagic(runtime, plant)) return;
    let entry = found.get(plant);
    if (!entry) found.set(plant, (entry = { cells: [], timers: [], backups: [], monsters: [] }));
    entry[category].push(ref);
  };
  for (const graph of graphs) {
    if (!Array.isArray(graph.dungeon) || !Array.isArray(graph.timers) || !Array.isArray(graph.monsters))
      throw new TypeError('Charged graph has an incomplete native floor');
    for (const [y, row] of graph.dungeon.entries()) {
      if (!Array.isArray(row)) throw new TypeError('Charged graph has a replaced native row');
      for (const [x, cell] of row.entries()) {
        if (!cell) throw new TypeError('Charged graph has a missing native cell');
        add(cell.关联物品, 'cells', { ...graph, x, y, cell });
        add(cell.关联怪物, 'monsters', { ...graph, x, y, cell });
      }
    }
    for (const [index, plant] of graph.timers.entries()) add(plant, 'timers', { ...graph, index });
    for (const [index, plant] of graph.monsters.entries()) add(plant, 'monsters', { ...graph, index });
  }
  for (const list of [
    runtime.state.game.生存挑战备份单元格,
    getWorldSurvivalCompoundBackups(runtime.state.game),
  ]) {
    if (!Array.isArray(list)) throw new TypeError('Charged graph has an invalid native backup journal');
    for (const backup of list) {
      const ref = {
        floor: world.当前层数,
        dungeon: world.地牢,
        roomMap: world.房间地图,
        x: backup?.x,
        y: backup?.y,
        backup,
        list,
      };
      add(backup?.关联物品, 'backups', ref);
      add(backup?.关联怪物, 'monsters', ref);
    }
  }
  return found;
}

function validateMagicClaims(runtime, claims, graph = magicGraph(runtime)) {
  const world = runtime.state.world,
    seenIds = new Set();
  for (const [plant, refs] of graph) {
    const row = claims.get(plant),
      id = plant.唯一标识;
    if (
      !row ||
      !nativeSource(runtime, plant) ||
      id == null ||
      String(id) !== row.id ||
      seenIds.has(row.id) ||
      row.kind !== kind ||
      row.floor !== world.当前层数 ||
      plant.x !== row.x ||
      plant.y !== row.y ||
      !validData(plant, plant.自定义数据) ||
      refs.monsters.length ||
      refs.timers.length !== 1 ||
      refs.timers[0].floor !== row.floor ||
      refs.timers[0].dungeon !== world.地牢 ||
      refs.timers[0].timers !== world.所有计时器
    )
      throw new TypeError('Charged checkpoint does not claim every exact live native source');
    seenIds.add(row.id);
    const cell = world.地牢[row.y]?.[row.x];
    if (row.phase === 'active') {
      if (
        refs.cells.length !== 1 ||
        refs.backups.length ||
        refs.cells[0].floor !== row.floor ||
        refs.cells[0].x !== row.x ||
        refs.cells[0].y !== row.y ||
        cell?.关联物品 !== plant ||
        shouldTickWorldSurvivalSource(runtime, plant) === false
      )
        throw new TypeError('Charged active source has an aliased or absent native cell');
    } else if (row.phase === 'stashed') {
      const info = {
        world,
        game: runtime.state.game,
        dungeon: world.地牢,
        floor: row.floor,
        cellTypes: runtime.data.单元格类型,
        wallCell: runtime.data.单元格类型.墙壁,
      };
      if (
        refs.cells.length ||
        refs.backups.length !== 1 ||
        refs.backups[0].x !== row.x ||
        refs.backups[0].y !== row.y ||
        !stashReceipt(runtime, info, plant, row.x, row.y, cell)
      )
        throw new TypeError('Charged stash source lacks its original sealed backup graph');
    } else throw new TypeError('Charged plants have no resumable cached-floor phase');
  }
  if (graph.size !== claims.size)
    throw new TypeError('Charged checkpoint source is absent from its real graph');
}

/** Off-floor cancellation must clear the actual cached timer, not just an old filtered array. */
export function snapshotChargedWandPlants(runtime) {
  const state = states.get(runtime);
  if (runtime.disposed || state?.disposed || state?.busy || state?.advancing || state?.births.size)
    throw new TypeError('Charged checkpoint cannot capture a busy or retired runtime');
  const world = runtime.state.world,
    graph = magicGraph(runtime),
    cachedControls = new Set();
  for (const [plant, refs] of graph) {
    const locations = [...refs.cells, ...refs.timers, ...refs.backups, ...refs.monsters];
    const entry = entryFor(runtime, plant),
      control = entry?.control,
      info = control?.info;
    if (
      control &&
      locations.some((ref) => ref.floor === world.当前层数) &&
      (info.floor !== world.当前层数 || info.dungeon !== world.地牢 || info.roomMap !== world.房间地图)
    )
      throw new TypeError('Old charged controller cannot silently remove a current-floor source');
    if (!locations.some((ref) => ref.floor !== world.当前层数)) continue;
    if (
      !control ||
      locations.some(
        (ref) => ref.floor !== info.floor || ref.dungeon !== info.dungeon || ref.roomMap !== info.roomMap,
      ) ||
      refs.backups.length ||
      refs.monsters.length
    )
      throw new TypeError('Unknown cached charged source cannot acquire cancellation authority');
    cachedControls.add(control);
  }
  for (const control of cachedControls) control.finish(true);
  const claims = new Map(),
    rows = [],
    sources = [];
  for (const control of state?.active ?? []) {
    if (control.info.floor !== world.当前层数) {
      control.finish(true);
      continue;
    }
    const row = control.snapshot();
    claims.set(control.plant, row);
    rows.push(row);
    sources.push(control.plant);
  }
  validateMagicClaims(runtime, claims);
  return { data: { version: 1, plants: rows }, sources };
}

/** Explicit host birth on fresh decoded native instances; never replay the cast or placement. */
export function prepareRestoredChargedWandPlants(runtime, input, { actors, items } = {}) {
  if (
    !plainRecord(input, ['version', 'plants']) ||
    input.version !== 1 ||
    !Array.isArray(input.plants) ||
    !(actors instanceof Map) ||
    !(items instanceof Map) ||
    runtime.disposed ||
    runtime.state.network?.联机模式 ||
    !(runtime.players instanceof ActorDirectory)
  )
    throw new TypeError('Charged birth requires its validated host data and actual actor/item graph');
  const state = stateFor(runtime);
  if (state.disposed || state.busy || state.advancing || state.births.size)
    throw new TypeError('Charged source birth is already in progress');
  const entries = new Map(),
    claims = new Map();
  for (let index = 0; index < input.plants.length; index++) {
    const row = input.plants[index];
    if (
      !plainRecord(row, ['id', 'kind', 'actorId', 'itemOwnerId', 'floor', 'x', 'y', 'phase']) ||
      row.kind !== kind ||
      !['id', 'actorId'].every((key) => typeof row[key] === 'string' && row[key].length) ||
      ![row.floor, row.x, row.y].every(Number.isSafeInteger) ||
      !['active', 'stashed'].includes(row.phase) ||
      !(row.itemOwnerId === null || row.itemOwnerId === row.actorId) ||
      entries.has(row.id)
    )
      throw new TypeError('Charged source has an invalid checkpoint receipt');
    const plant = items.get(row.id),
      actor = actors.get(row.actorId),
      owner = getItemOwner(plant);
    if (
      !plant ||
      plants.has(plant) ||
      !actor ||
      !runtime.players.has(actor.id) ||
      runtime.players.require(actor.id) !== actor ||
      (owner?.id ?? null) !== row.itemOwnerId ||
      (owner != null && owner !== actor)
    )
      throw new TypeError('Charged source execution/item owners do not match its actual native objects');
    const saved = { ...row };
    entries.set(row.id, { row: saved, plant, actor, control: null });
    claims.set(plant, saved);
  }
  validateMagicClaims(runtime, claims);
  cancelChargedWandPlants(runtime);
  const token = Object.freeze({}),
    birth = {
      token,
      runtime,
      state,
      stateRoot: runtime.state,
      world: runtime.state.world,
      game: runtime.state.game,
      entries,
      open: true,
    };
  births.set(token, birth);
  state.births.add(birth);
  try {
    for (const entry of entries.values()) {
      const lifetime = createChargedWandLifetime(runtime, entry.actor);
      createPlantRecord(runtime, entry.plant, lifetime, entry.row, birth);
      entry.control = entryFor(runtime, entry.plant).control;
    }
  } catch (error) {
    birth.open = false;
    for (const entry of entries.values()) {
      try {
        entry.control?.finish(true);
      } catch {
        /* Preserve the failed birth error. */
      }
    }
    closeBirth(token, birth);
    throw error;
  }
  return token;
}

function closeBirth(token, birth) {
  birth.open = false;
  birth.state.births.delete(birth);
  birth.entries.clear();
  birth.token = null;
  births.delete(token);
}

export function commitRestoredChargedWandPlants(runtime, token) {
  const birth = births.get(token);
  if (
    !birth ||
    birth.runtime !== runtime ||
    !birth.open ||
    !birth.state.births.has(birth) ||
    runtime.disposed ||
    runtime.state !== birth.stateRoot ||
    runtime.state.world !== birth.world ||
    runtime.state.game !== birth.game
  )
    throw new TypeError('Charged checkpoint birth has already closed or changed');
  try {
    const claims = new Map();
    for (const entry of birth.entries.values()) {
      entry.control.validateBirth(entry.row);
      claims.set(entry.plant, entry.row);
    }
    validateMagicClaims(runtime, claims);
    for (const entry of birth.entries.values()) entry.control.bindSource();
    closeBirth(token, birth);
    return true;
  } catch (error) {
    birth.open = false;
    for (const entry of birth.entries.values()) {
      try {
        entry.control?.finish(true);
      } catch {
        /* Preserve the failed birth error. */
      }
    }
    closeBirth(token, birth);
    throw error;
  }
}
