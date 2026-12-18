import { ActorDirectory } from '../core/player-directory.js';
import { getItemOwner } from '../features/items/ownership.js';
import { cloneHostData, hostStateKey } from '../features/network/host-state-data.js';
import {
  startSurvivalStoneChallenge,
  advanceSurvivalStoneWave,
  awardSurvivalStoneRewards,
  restoreSurvivalChallengeArea,
} from '../features/challenges/survival-stone.js';
import { interactWithSurvivalStone } from '../ui/items/challenge-stone.js';
import { getLocalActor } from './actor-directory.js';
import { flushWorldActorRoomChallengeDepartures } from './room-challenges.js';
import { isWorldActor, itemDomainsFor } from './actor-rules.js';
import { getWorldFloorEpoch } from './world-floor-lifetime.js';
import { invalidateMonsterWork, isRetiredMonsterWork } from './monster-work-lifetime.js';
import { getSkeletonMinion } from './world-actor-minions.js';
import { getNativeSeedPlant } from './world-actor-seed-plants.js';
import { getChargedWandPlant } from './world-actor-charged-plants.js';
import { cloneNativeDialogueItemConfiguration } from './world-actor-dialogue-actions.js';
import { validateHostSurvivalShape } from '../persistence/host-survival.js';
import { classifyStairPlaceholderIdentity } from '../features/world/stair-placeholder-identity.js';
import {
  collectSurvivalCompound,
  survivalCompoundCurrent,
  snapshotSurvivalCompound,
  survivalCompoundMemberRef,
  isLivingSurvivalCompoundMember,
} from './world-survival-compounds.js';

// A monument is a shared-world source. Consent, notifications and its execution
// lease belong to one real body; neither an observer nor an arbitrary method call
// may supply that lease. The disk representation contains no executable lease.
const authorities = new WeakMap(),
  sequences = new WeakMap(),
  scopes = new WeakMap();
const prepared = new WeakMap(),
  restored = new WeakSet(),
  restoredStashes = new WeakMap(),
  compoundJournals = new WeakMap();
const nativeRuntimes = new WeakSet();
const TTL = 60000,
  radius = 25;
const limits = Object.freeze({ maxNodes: 4000000, maxDepth: 64, maxBytes: 64 * 1024 * 1024 });
const counter = (v) => Number.isSafeInteger(v) && v >= 0;
const own = (v, key) => {
  const field = v && Object.getOwnPropertyDescriptor(v, key);
  return field && Object.hasOwn(field, 'value') ? field.value : undefined;
};
const writable = (v, key) => {
  const field = v && Object.getOwnPropertyDescriptor(v, key);
  return field ? Object.hasOwn(field, 'value') && field.writable : Object.isExtensible(v);
};
const nativeMethods = Object.freeze(
  Object.fromEntries(['get', 'set', 'has', 'entries', 'values'].map((key) => [key, Map.prototype[key]])),
);
const mapSize = Object.getOwnPropertyDescriptor(Map.prototype, 'size').get;
const nativeMap = (value) => {
  try {
    return (
      value != null &&
      Object.getPrototypeOf(value) === Map.prototype &&
      Reflect.ownKeys(value).length === 0 &&
      Object.entries(nativeMethods).every(
        ([key, method]) => Map.prototype[key] === method && value[key] === method,
      ) &&
      Object.getOwnPropertyDescriptor(Map.prototype, 'size').get === mapSize &&
      typeof Reflect.apply(mapSize, value, []) === 'number'
    );
  } catch {
    return false;
  }
};
const symbolId = (v) => (typeof v === 'symbol' ? String(v) : null);
const noop = () => undefined;
const fail = (message, code = 'SURVIVAL_SOURCE_EXPIRED') => {
  throw Object.assign(new TypeError('Native survival challenge: ' + message), { code });
};
const requireValue = (v, message, code) => {
  if (!v) fail(message, code);
  return v;
};

function member(runtime, actor) {
  return (
    runtime.players instanceof ActorDirectory &&
    actor != null &&
    isWorldActor(runtime, actor) &&
    runtime.players.has(actor.id) &&
    runtime.players.require(actor.id) === actor
  );
}
function live(binding) {
  return (
    binding?.active === true &&
    !binding.runtime.disposed &&
    binding.runtime.nativeHost === binding.host &&
    !binding.host.closed &&
    !binding.runtime.state.network?.联机模式 &&
    authorities.get(binding.runtime) === binding
  );
}
function task(binding, actor) {
  return live(binding) && binding.depth > 0 && member(binding.runtime, actor);
}
function method(object, key, prototype) {
  const field = Object.getOwnPropertyDescriptor(object, key);
  return field ? (Object.hasOwn(field, 'value') ? field.value : undefined) : own(prototype, key);
}
function nativeTypes(runtime) {
  const types = runtime.types,
    Item = own(types, '物品'),
    Monster = own(types, '怪物');
  requireValue(typeof Item === 'function' && typeof Monster === 'function', 'native types are missing');
  const entries = new Map();
  for (const [name, field] of Object.entries(Object.getOwnPropertyDescriptors(types))) {
    const Type = field.value,
      prototype = own(Type, 'prototype');
    if (typeof Type !== 'function' || !prototype) continue;
    const item =
      prototype === Item.prototype || Object.prototype.isPrototypeOf.call(Item.prototype, prototype);
    const monster =
      prototype === Monster.prototype || Object.prototype.isPrototypeOf.call(Monster.prototype, prototype);
    if ((item || monster) && !entries.has(Type))
      entries.set(Type, { name, Type, prototype, parent: Object.getPrototypeOf(prototype), item, monster });
  }
  const Stone = own(types, '挑战石碑'),
    prototype = own(Stone, 'prototype');
  requireValue(entries.get(Stone)?.item, 'native monument is missing');
  const methods = Object.fromEntries(
    ['尝试互动', '开始生存挑战', '刷新生存挑战下一波', '发放奖励'].map((key) => [key, own(prototype, key)]),
  );
  requireValue(
    Object.values(methods).every((v) => typeof v === 'function'),
    'native monument methods are missing',
  );
  const prototypes = new Map([...entries.values()].map((entry) => [entry.prototype, entry]));
  return {
    types,
    Item,
    Monster,
    Stone,
    prototype,
    methods,
    entries,
    prototypes,
    Cell: own(types, '单元格'),
    Door: own(types, '门'),
  };
}
function typeCurrent(runtime, table, Type) {
  const entry = table.entries.get(Type);
  return (
    !!entry &&
    runtime.types === table.types &&
    own(table.types, '物品') === table.Item &&
    own(table.types, '怪物') === table.Monster &&
    own(table.types, entry.name) === Type &&
    own(Type, 'prototype') === entry.prototype &&
    Object.getPrototypeOf(entry.prototype) === entry.parent
  );
}
function entityType(runtime, table, entity, kind) {
  const prototype = entity && Object.getPrototypeOf(entity);
  const entry = table.prototypes.get(prototype);
  return entry?.[kind] && typeCurrent(runtime, table, entry.Type) ? entry : null;
}
export function isNativeSurvivalStone(runtime, stone) {
  try {
    const table = authorities.get(runtime)?.table;
    return (
      !!table &&
      typeCurrent(runtime, table, table.Stone) &&
      Object.getPrototypeOf(stone) === table.prototype &&
      nativeMap(own(stone, '自定义数据')) &&
      Object.entries(table.methods).every(
        ([key, value]) =>
          own(table.prototype, key) === value && method(stone, key, table.prototype) === value,
      )
    );
  } catch {
    return false;
  }
}
/** A retired native runtime/source cannot silently become a local UI/RNG path. */
export function isNativeSurvivalRuntime(runtime) {
  if (
    runtime.nativeHost ||
    runtime.state.network?.联机模式 === true ||
    runtime.session?.protocol?.enabled ||
    runtime.players?.localIsObserver === true
  )
    nativeRuntimes.add(runtime);
  return nativeRuntimes.has(runtime);
}

// Fingerprints traverse descriptors and native Map/Set data, never getters or
// constructors. Custom reward configuration can contain the original data Map.
function dataFingerprint(value) {
  let nodes = 0;
  const seen = new Set();
  const encode = (v, depth = 0) => {
    requireValue(++nodes <= 20000 && depth <= 32, 'source configuration is oversized');
    if (v === null || ['string', 'boolean'].includes(typeof v)) return v;
    if (typeof v === 'number') return requireValue(Number.isFinite(v), 'source number is invalid') && v;
    requireValue(
      v && typeof v === 'object' && !seen.has(v),
      'source configuration contains a capability or cycle',
    );
    seen.add(v);
    try {
      if (nativeMap(v))
        return {
          map: [...Map.prototype.entries.call(v)].map(([k, entry]) => [
            encode(k, depth + 1),
            encode(entry, depth + 1),
          ]),
        };
      if (Object.getPrototypeOf(v) === Set.prototype && Reflect.ownKeys(v).length === 0)
        return { set: [...Set.prototype.values.call(v)].map((entry) => encode(entry, depth + 1)) };
      const array = Array.isArray(v),
        prototype = Object.getPrototypeOf(v);
      requireValue(
        array ? prototype === Array.prototype : prototype === Object.prototype || prototype === null,
        'source configuration has an unsupported prototype',
      );
      const output = array ? [] : Object.create(null);
      for (const key of Reflect.ownKeys(v)) {
        if (array && key === 'length') continue;
        const field = Object.getOwnPropertyDescriptor(v, key);
        requireValue(
          typeof key === 'string' &&
            !['__proto__', 'prototype', 'constructor'].includes(key) &&
            Object.hasOwn(field, 'value') &&
            field.enumerable,
          'source configuration has an accessor',
        );
        output[key] = encode(field.value, depth + 1);
      }
      return output;
    } finally {
      seen.delete(v);
    }
  };
  return hostStateKey(encode(value));
}
function configuration(stone) {
  const data = own(stone, '自定义数据');
  requireValue(nativeMap(data), 'monument data is not native');
  return dataFingerprint(
    [...Map.prototype.entries.call(data)].filter(([key]) => !['已激活', '当前波数'].includes(key)),
  );
}
function flags(stone) {
  return ['名称', '类型', '能否拾起', '是否正常物品', '是否隐藏', '阻碍怪物', '强化'].map((key) => {
    const field = Object.getOwnPropertyDescriptor(stone, key);
    requireValue(field && Object.hasOwn(field, 'value'), 'monument flags are not native data');
    return [key, field.value];
  });
}
function notice(record, message, level = '信息', sticky = false) {
  try {
    record.runtime.events?.emit?.('actor:notification', { id: record.actorId, message, level, sticky });
  } catch (error) {
    record.runtime.platform?.console?.warn?.('Survival notification failed', error);
  }
}
function publish(record, data = view(record)) {
  try {
    record.runtime.events?.emit?.('actor:interaction', { id: record.actorId, data });
  } catch (error) {
    record.runtime.platform?.console?.warn?.('Survival presentation failed', error);
  }
}
function view(record) {
  const message =
    record.phase === 'confirm'
      ? '你确定要激活石碑，开始无尽的生存挑战吗？挑战将在你倒下时结束。'
      : record.phase === 'active'
        ? `第 ${record.wave} 波正在进行。挑战将在你倒下时结束。`
        : record.reason === 'failed'
          ? `挑战结束（第 ${record.wave} 波）。执行已停止，不会重复发放奖励。`
          : `挑战结束！你坚持了 ${record.wave} 波，奖励已放置在原房间。`;
  return Object.freeze({
    type: 'challengeStone',
    sessionId: record.sessionId,
    id: record.stoneId,
    floor: record.floor,
    x: record.x,
    y: record.y,
    title: record.title,
    message,
    phase: record.phase,
    stepRevision: record.stepRevision,
    wave: record.wave,
  });
}
function release(record) {
  if (!record.locked) return;
  record.locked = false;
  const field = Object.getOwnPropertyDescriptor(record.attributes, '允许移动');
  if (field && Object.hasOwn(field, 'value') && field.writable && counter(field.value) && field.value > 0)
    record.attributes.允许移动 = field.value - 1;
}
function archive(record, reason = record.reason) {
  const binding = record.binding;
  if (binding.records.get(record.actorId) !== record) return;
  binding.records.delete(record.actorId);
  release(record);
  record.callback = null;
  let history = binding.closed.get(record.actorId);
  if (!history) binding.closed.set(record.actorId, (history = new Map()));
  history.set(record.sessionId, {
    sessionId: record.sessionId,
    stepRevision: record.stepRevision,
    accepted: record.accepted,
    wave: record.wave,
    reason,
    rewardSettled: record.rewardSettled,
  });
  while (history.size > 16) history.delete(history.keys().next().value);
  while (binding.closed.size > 65) binding.closed.delete(binding.closed.keys().next().value);
  publish(record, {
    type: 'challengeStone',
    sessionId: record.sessionId,
    stepRevision: record.stepRevision,
    closed: true,
  });
}

export function registerWorldSurvivalStoneHost(runtime, host, { ready } = {}) {
  requireValue(!authorities.has(runtime) && typeof ready === 'function', 'host registration is not fresh');
  const binding = {
    runtime,
    host,
    ready,
    table: nativeTypes(runtime),
    active: true,
    depth: 0,
    busy: 0,
    sequence: sequences.get(runtime) ?? 0,
    records: new Map(),
    closed: new Map(),
    arena: null,
  };
  authorities.set(runtime, binding);
  nativeRuntimes.add(runtime);
  const remove = runtime.players.onRemove((actor) => {
    const arena = binding.arena;
    if (
      arena &&
      arena.record.actor !== actor &&
      arena.roots.some((root) => root.owner === actor || root.actor === actor)
    )
      retireActive(arena.record, 'removed');
    retireWorldSurvivalStoneForActor(runtime, actor, 'removed');
  });
  const floor = runtime.events?.on?.('team:arrived', () => {
    for (const record of [...binding.records.values()]) retireRecord(record, 'floor');
  });
  const down = runtime.events?.on?.('actor:down', ({ id }) => {
    const record = binding.records.get(id);
    if (record?.phase === 'confirm') archive(record, 'removed');
  });
  runtime.onDispose?.(() => {
    binding.active = false;
    for (const record of [...binding.records.values()]) {
      release(record);
      record.callback = null;
    }
    binding.records.clear();
    compoundJournals.delete(binding.arena?.record.game ?? runtime.state.game);
    binding.arena = null;
    authorities.delete(runtime);
    scopes.delete(runtime);
    restoredStashes.delete(runtime);
    remove();
    floor?.();
    down?.();
  });
  return binding;
}
export function runWorldSurvivalStoneHostTask(runtime, host, action) {
  const binding = authorities.get(runtime);
  if (!live(binding) || binding.host !== host) return action();
  binding.depth++;
  try {
    const result = action();
    if (result && typeof result.then === 'function')
      return Promise.resolve(result).finally(() => {
        binding.depth--;
      });
    binding.depth--;
    return result;
  } catch (error) {
    binding.depth--;
    throw error;
  }
}
export function cancelWorldSurvivalStoneHost(runtime, host) {
  const binding = authorities.get(runtime);
  if (!binding || binding.host !== host) return false;
  const game = binding.arena?.record.game ?? runtime.state.game;
  for (const record of [...binding.records.values()]) retireRecord(record, 'host');
  binding.active = false;
  binding.arena = null;
  authorities.delete(runtime);
  scopes.delete(runtime);
  restoredStashes.delete(runtime);
  compoundJournals.delete(game);
  return true;
}
export const isWorldSurvivalStoneBusy = (runtime) => (authorities.get(runtime)?.busy ?? 0) > 0;

function worldCurrent(record) {
  const { runtime, binding, world } = record;
  return (
    authorities.get(runtime) === binding &&
    runtime.state === record.state &&
    runtime.state.game === record.game &&
    runtime.state.world === world &&
    runtime.players === record.directory &&
    runtime.data === record.runtimeData &&
    runtime.types === record.types &&
    runtime.rules === record.rules &&
    world.地牢 === record.dungeon &&
    world.地牢大小 === record.size &&
    world.当前层数 === record.floor &&
    own(world, '地牢生成方式') === record.generationMode &&
    world.房间地图 === record.roomMap &&
    world.房间列表 === record.rooms &&
    world.门实例列表 === record.doors &&
    getWorldFloorEpoch(runtime) === record.floorEpoch
  );
}
function rulesCurrent(record) {
  return (
    record.game.prng === record.random &&
    record.rules.rooms.生成墙壁 === record.generateWalls &&
    record.rules.placement.放置怪物到房间 === record.placeMonster &&
    record.rules.placement.放置物品到房间 === record.placeItem &&
    record.world.怪物引入计划 === record.monsterPlan &&
    record.world.物品池 === record.itemPool &&
    record.runtimeData.单元格类型 === record.cellTypes
  );
}
function sourceCurrent(record) {
  const { stone, runtime, world } = record;
  return (
    isNativeSurvivalStone(runtime, stone) &&
    own(stone, '唯一标识') === record.id &&
    own(stone, '自定义数据') === record.data &&
    own(stone, 'x') === record.x &&
    own(stone, 'y') === record.y &&
    getItemOwner(stone) == null &&
    record.dungeon[record.y] === record.row &&
    record.row[record.x] === record.cell &&
    record.cell.关联物品 === stone &&
    world.房间地图[record.y]?.[record.x] === record.room.id &&
    world.房间列表.includes(record.room) &&
    record.flags.every(([key, value]) => Object.is(own(stone, key), value)) &&
    configuration(stone) === record.configuration
  );
}
function graphCurrent(record, transient = false) {
  try {
    if (
      !live(record.binding) ||
      record.binding.records.get(record.actorId) !== record ||
      !member(record.runtime, record.actor)
    )
      return false;
    if (record.phase === 'result') return record.actor.id === record.actorId;
    if (
      !worldCurrent(record) ||
      !rulesCurrent(record) ||
      !sourceCurrent(record) ||
      record.actor.id !== record.actorId ||
      record.actor.attributes !== record.attributes ||
      record.actor.position !== record.position ||
      itemDomainsFor(record.runtime, record.actor) !== record.domains ||
      !nativeMap(record.actor.inventory) ||
      !nativeMap(record.actor.equipment) ||
      !Array.isArray(record.actor.activePets) ||
      !Array.isArray(record.actor.summons)
    )
      return false;
    if (
      record.phase === 'confirm' &&
      (record.actor.inventory !== record.inventory ||
        record.actor.equipment !== record.equipment ||
        record.actor.activePets !== record.pets ||
        record.actor.summons !== record.summons)
    )
      return false;
    if (transient && record.busy) return true;
    if (record.phase === 'confirm')
      return (
        record.actor.attributes.当前生命值 > 0 &&
        record.attributes.允许移动 === 1 &&
        record.locked &&
        Date.now() < record.expiresAt &&
        record.position.x === record.origin.x &&
        record.position.y === record.origin.y &&
        record.game.生存挑战激活 === false &&
        Map.prototype.get.call(record.data, '已激活') === false &&
        Map.prototype.get.call(record.data, '当前波数') === record.sourceWave
      );
    return (
      record.phase === 'active' &&
      record.binding.arena?.record === record &&
      record.game.生存挑战激活 === true &&
      Map.prototype.get.call(record.data, '已激活') === true &&
      Map.prototype.get.call(record.data, '当前波数') === record.wave &&
      record.room.isSurvivalChallenge === true &&
      record.room.survivalWave === record.wave &&
      arenaCurrent(record.binding.arena)
    );
  } catch {
    return false;
  }
}
function check(record, transient = false) {
  requireValue(graphCurrent(record, transient), 'captured owner/source graph expired');
}
function effect(record, stages) {
  const scope = scopes.get(record.runtime);
  requireValue(
    scope?.record === record &&
      stages.includes(scope.stage) &&
      record.busy &&
      task(record.binding, record.actor),
    'effect has no consumed owner task',
    'NO_AUTHORITY',
  );
  requireValue(
    worldCurrent(record) &&
      rulesCurrent(record) &&
      sourceCurrent(record) &&
      record.frame &&
      ['attributes', 'position', 'inventory', 'equipment', 'activePets', 'summons'].every(
        (key) => record.actor[key] === record.frame[key],
      ),
    'native effect frame changed',
  );
  check(record, true);
}
function withScope(record, stage, action) {
  const previous = scopes.get(record.runtime);
  requireValue(!previous || previous.record === record, 'another monument is executing');
  if (!previous)
    record.frame = Object.fromEntries(
      ['attributes', 'position', 'inventory', 'equipment', 'activePets', 'summons'].map((key) => [
        key,
        record.actor[key],
      ]),
    );
  scopes.set(record.runtime, { record, stage });
  try {
    return action();
  } finally {
    if (previous) scopes.set(record.runtime, previous);
    else {
      scopes.delete(record.runtime);
      record.frame = null;
    }
  }
}

function createRecord(runtime, binding, actor, stone, saved = {}) {
  const world = runtime.state.world,
    x = saved.x ?? own(stone, 'x'),
    y = saved.y ?? own(stone, 'y');
  const roomId = saved.roomId ?? world.房间地图[y]?.[x],
    room = world.房间列表.find((v) => v.id === roomId);
  const record = {
    runtime,
    binding,
    actor,
    actorId: actor.id,
    stone,
    id: own(stone, '唯一标识'),
    stoneId: saved.stoneId ?? String(own(stone, '唯一标识')),
    x,
    y,
    room,
    roomId,
    state: runtime.state,
    game: runtime.state.game,
    world,
    rules: runtime.rules,
    directory: runtime.players,
    types: runtime.types,
    runtimeData: runtime.data,
    dungeon: world.地牢,
    size: world.地牢大小,
    floor: saved.floor ?? world.当前层数,
    generationMode: own(world, '地牢生成方式'),
    floorEpoch: getWorldFloorEpoch(runtime),
    roomMap: world.房间地图,
    rooms: world.房间列表,
    doors: world.门实例列表,
    row: world.地牢[y],
    cell: world.地牢[y]?.[x],
    data: own(stone, '自定义数据'),
    flags: flags(stone),
    configuration: configuration(stone),
    sourceWave: Map.prototype.get.call(own(stone, '自定义数据'), '当前波数'),
    title: '挑战石碑',
    attributes: actor.attributes,
    position: actor.position,
    inventory: actor.inventory,
    equipment: actor.equipment,
    pets: actor.activePets,
    summons: actor.summons,
    domains: itemDomainsFor(runtime, actor),
    origin: saved.origin ?? { x: actor.position.x, y: actor.position.y },
    random: runtime.state.game.prng,
    generateWalls: runtime.rules.rooms.生成墙壁,
    placeMonster: runtime.rules.placement.放置怪物到房间,
    placeItem: runtime.rules.placement.放置物品到房间,
    monsterPlan: world.怪物引入计划,
    itemPool: world.物品池,
    cellTypes: runtime.data.单元格类型,
    sessionId: saved.sessionId ?? 'survival:' + binding.sequence,
    stepRevision: saved.stepRevision ?? 1,
    phase: saved.phase ?? 'confirm',
    wave: saved.wave ?? 0,
    accepted: saved.accepted ?? null,
    reason: saved.reason ?? null,
    rewardSettled: saved.rewardSettled ?? false,
    locked: saved.locked ?? false,
    expiresAt: Date.now() + (saved.remainingMs ?? TTL),
    busy: false,
    callback: null,
    backups: null,
    ports: null,
    frame: null,
    minted: new WeakSet(),
  };
  record.ports = createPorts(record);
  return record;
}

function walls(value) {
  const names = ['上', '右', '下', '左'];
  return (
    value &&
    [Object.prototype, null].includes(Object.getPrototypeOf(value)) &&
    Reflect.ownKeys(value).length === names.length &&
    names.every((key) => typeof own(value, key) === 'boolean')
  );
}
function originalCell(record, cell, x, y) {
  requireValue(
    cell &&
      Object.getPrototypeOf(cell) === record.binding.table.Cell?.prototype &&
      own(cell, 'x') === x &&
      own(cell, 'y') === y &&
      walls(own(cell, '墙壁')) &&
      ['类型', '背景类型', '墙壁', '关联物品', '关联怪物', '颜色索引', '标识'].every((key) =>
        writable(cell, key),
      ),
    'arena cell is not writable native geometry',
    'SURVIVAL_INVALID_ARENA',
  );
  const types = Object.values(record.cellTypes);
  requireValue(
    (cell.类型 == null || types.includes(cell.类型)) &&
      types.includes(cell.背景类型) &&
      counter(own(cell, '颜色索引')) &&
      (own(cell, '标识') == null || symbolId(own(cell, '标识')) !== null),
    'arena cell has unsupported native data',
    'SURVIVAL_INVALID_ARENA',
  );
}
function ringPoints(record) {
  const points = [];
  for (let y = Math.max(0, record.y - radius); y <= Math.min(record.size - 1, record.y + radius); y++)
    for (let x = Math.max(0, record.x - radius); x <= Math.min(record.size - 1, record.x + radius); x++)
      if (Math.abs(Math.sqrt((x - record.x) ** 2 + (y - record.y) ** 2) - radius) < 1) points.push({ x, y });
  return points;
}
function stairValue(record, item, cell, x, y, coveredType = cell.类型) {
  const kind = coveredType,
    id = symbolId(own(item, '唯一标识'));
  if (!item || Object.getPrototypeOf(item) !== Object.prototype || own(item, '类型') !== '楼梯') return null;
  requireValue(
    classifyStairPlaceholderIdentity(
      id,
      kind,
      record.floor,
      record.generationMode,
      record.cellTypes.楼梯上楼,
      record.cellTypes.楼梯下楼,
    ) !== null &&
      (own(item, 'x') == null || own(item, 'x') === x) &&
      (own(item, 'y') == null || own(item, 'y') === y) &&
      typeof own(item, '图标') === 'string' &&
      typeof own(item, '显示图标') === 'string' &&
      own(item, '能否拾起') === false &&
      own(item, '是否正常物品') === false &&
      own(item, '已装备') === false &&
      nativeMap(own(item, '自定义数据')) &&
      Reflect.apply(mapSize, item.自定义数据, []) === 0 &&
      typeof own(item, '使用') === 'function' &&
      typeof own(item, '获取名称') === 'function' &&
      getItemOwner(item) == null,
    'plain stair is not a known native per-cell source',
    'SURVIVAL_UNSUPPORTED_STAIR',
  );
  return { 类型: '楼梯', id, x, y, kind, 图标: own(item, '图标'), 显示图标: own(item, '显示图标') };
}
function captureNamedStairPins(record, entries) {
  const pins = new Map();
  for (const entry of entries) {
    const value = entry.itemValue;
    if (!value) continue;
    const mode = classifyStairPlaceholderIdentity(
      value.id,
      value.kind,
      record.floor,
      record.generationMode,
      record.cellTypes.楼梯上楼,
      record.cellTypes.楼梯下楼,
    );
    if (mode !== 'cave' && mode !== 'maze') continue;
    const item = own(entry.backup, '关联物品'),
      uid = own(item, '唯一标识');
    requireValue(
      !pins.has(value.id) && typeof uid === 'symbol' && Symbol.keyFor(uid) === value.id.slice(7, -1),
      'named arena stair has a duplicate or non-native identity',
      'SURVIVAL_INVALID_ARENA_SOURCE',
    );
    pins.set(value.id, {
      id: value.id,
      mode,
      item,
      uid,
      entry,
      cell: entry.cell,
      x: entry.x,
      y: entry.y,
      fields: [
        '唯一标识',
        'x',
        'y',
        '图标',
        '显示图标',
        '类型',
        '能否拾起',
        '是否正常物品',
        '已装备',
        '自定义数据',
        '使用',
        '获取名称',
      ].map((key) => [key, own(item, key)]),
    });
  }
  return pins;
}
function namedStairPinsCurrent(record, entries, pins) {
  if (pins.size === 0) return true;
  const originals = new Map(entries.map((entry) => [entry.cell, entry])),
    counts = new Map();
  for (const pin of pins.values()) {
    const entry = originals.get(pin.cell);
    requireValue(
      entry === pin.entry &&
        entry.x === pin.x &&
        entry.y === pin.y &&
        own(entry.backup, '关联物品') === pin.item &&
        own(pin.item, '唯一标识') === pin.uid &&
        pin.fields.every(([key, value]) => Object.is(own(pin.item, key), value)) &&
        classifyStairPlaceholderIdentity(
          pin.id,
          entry.itemValue?.kind,
          record.floor,
          record.generationMode,
          record.cellTypes.楼梯上楼,
          record.cellTypes.楼梯下楼,
        ) === pin.mode &&
        dataFingerprint(stairValue(record, pin.item, entry.backup, pin.x, pin.y, entry.coveredType)) ===
          dataFingerprint(entry.itemValue) &&
        (entry.backup === entry.cell || own(entry.cell, '关联物品') === null),
      'named arena stair lost its exact original cell or canonical backup',
      'SURVIVAL_INVALID_ARENA_SOURCE',
    );
  }
  for (let y = 0; y < record.size; y++)
    for (let x = 0; x < record.size; x++) {
      const cell = record.dungeon[y]?.[x],
        entry = originals.get(cell),
        live = own(cell, '关联物品'),
        hidden = entry && own(entry.backup, '关联物品');
      // A warm cell and its not-yet-copied backup are one actual source. A
      // canonical sealed backup never authorizes a new live-cell attachment.
      for (const item of live === hidden ? [live] : [live, hidden]) {
        const pin = pins.get(symbolId(own(item, '唯一标识')));
        if (!pin) continue;
        requireValue(
          cell === pin.cell && entry === pin.entry && x === pin.x && y === pin.y && item === pin.item,
          'named arena stair identity belongs to another actual floor source',
          'SURVIVAL_INVALID_ARENA_SOURCE',
        );
        counts.set(pin.id, (counts.get(pin.id) ?? 0) + 1);
      }
    }
  const rejectAlias = (item) =>
    requireValue(
      !pins.has(symbolId(own(item, '唯一标识'))),
      'named arena stair aliases a timer or private item root',
      'SURVIVAL_PRIVATE_ARENA_ALIAS',
    );
  for (const item of [...record.world.所有计时器, ...(record.world.所有传送门 ?? [])]) rejectAlias(item);
  for (const actor of record.directory.list()) {
    requireValue(
      nativeMap(actor.inventory) && nativeMap(actor.equipment) && nativeMap(actor.petStatuses),
      'named arena stair private registries are not native',
      'SURVIVAL_PRIVATE_ARENA_ALIAS',
    );
    for (const item of [
      ...Map.prototype.values.call(actor.inventory),
      ...Map.prototype.values.call(actor.equipment),
      ...actor.activePets,
      ...actor.activeScrolls,
    ])
      rejectAlias(item);
    for (const status of [...actor.statuses, ...Map.prototype.values.call(actor.petStatuses)])
      rejectAlias(own(status, '来源'));
  }
  for (const item of [...(record.game.融合区物品 ?? []), record.game.融合结果]) rejectAlias(item);
  for (const monster of record.world.所有怪物)
    for (const item of [own(monster, '掉落物'), ...(own(monster, '偷到的武器列表') ?? [])]) rejectAlias(item);
  requireValue(
    [...pins.keys()].every((id) => counts.get(id) === 1),
    'named arena stair is not one independent original source',
    'SURVIVAL_INVALID_ARENA_SOURCE',
  );
  return true;
}
function doorFor(record, marker, index = null) {
  if (marker == null) return null;
  if (index) return index.doors.get(marker) ?? null;
  return (
    [...Map.prototype.values.call(record.doors)].find((door) => own(door, '唯一标识') === marker) ?? null
  );
}
function doorPin(record, cell, doors, cells, original, index) {
  const marker = own(cell, '标识'),
    door = doorFor(record, marker, index),
    background = originalAt(original, cell).背景类型;
  const doorTypes = [record.cellTypes.门, record.cellTypes.上锁的门];
  requireValue(
    !doorTypes.includes(background) || door,
    'arena door has no registered native source',
    'SURVIVAL_INVALID_DOOR',
  );
  if (!door) return null;
  const position = own(door, '所在位置'),
    id = symbolId(own(door, '唯一标识'));
  requireValue(
    Object.getPrototypeOf(door) === record.binding.table.Door?.prototype &&
      id &&
      ['门', '上锁的门'].includes(own(door, '类型')) &&
      typeof own(door, '是否上锁') === 'boolean' &&
      own(door, '是否上锁') === (own(door, '类型') === '上锁的门') &&
      counter(own(door, '房间ID')) &&
      position &&
      counter(own(position, 'x')) &&
      counter(own(position, 'y')),
    'arena door native record changed',
    'SURVIVAL_INVALID_DOOR',
  );
  const aliases = index.aliases.get(marker) ?? [];
  const room = record.rooms.find((value) => value.id === door.房间ID);
  requireValue(
    aliases.length > 0 &&
      aliases.length <= 2 &&
      aliases.some((value) => value.x === position.x && value.y === position.y) &&
      room &&
      Array.isArray(room.门),
    'arena door has no canonical geometry',
    'SURVIVAL_INVALID_DOOR',
  );
  if (!doors.has(door))
    doors.set(door, {
      door,
      id: marker,
      position,
      x: position.x,
      y: position.y,
      type: own(door, '类型'),
      locked: own(door, '是否上锁'),
      roomId: own(door, '房间ID'),
    });
  for (const other of aliases) {
    const restored = originalAt(original, other),
      pair = own(other, '配对单元格位置');
    requireValue(
      restored.背景类型 === (door.是否上锁 ? record.cellTypes.上锁的门 : record.cellTypes.门) &&
        room.门.filter((value) => value.x === other.x && value.y === other.y).length === 1,
      'arena door aliases do not match their native room',
      'SURVIVAL_INVALID_DOOR',
    );
    if (!cells.has(other))
      cells.set(other, { cell: other, marker, pair, pairX: pair?.x ?? null, pairY: pair?.y ?? null });
    if (pair != null) {
      const paired = record.dungeon[own(pair, 'y')]?.[own(pair, 'x')],
        reciprocal = own(paired, '配对单元格位置');
      requireValue(
        counter(own(pair, 'x')) &&
          counter(own(pair, 'y')) &&
          Math.abs(pair.x - other.x) + Math.abs(pair.y - other.y) === 1 &&
          paired &&
          reciprocal &&
          own(reciprocal, 'x') === other.x &&
          own(reciprocal, 'y') === other.y &&
          doorFor(record, own(paired, '标识'), index)?.房间ID === door.房间ID,
        'arena door lost its reciprocal registered pair',
        'SURVIVAL_INVALID_DOOR',
      );
      if (!cells.has(paired))
        cells.set(paired, {
          cell: paired,
          marker: own(paired, '标识'),
          pair: reciprocal,
          pairX: reciprocal.x,
          pairY: reciprocal.y,
        });
      const pairedDoor = doorFor(record, own(paired, '标识'), index);
      if (pairedDoor && !doors.has(pairedDoor)) doorPin(record, paired, doors, cells, original, index);
    }
  }
  return id;
}
function originalAt(original, cell) {
  return original.get(cell) ?? cell;
}
function arenaRoot(record, entity, cell, x, y, item, compound = null) {
  const entry = entityType(record.runtime, record.binding.table, entity, item ? 'item' : 'monster');
  requireValue(entry, 'arena occupant is not a registered native entity', 'SURVIVAL_INVALID_ARENA_SOURCE');
  requireValue(
    own(entity, 'x') === x && own(entity, 'y') === y && (!item || nativeMap(own(entity, '自定义数据'))),
    'arena occupant has a foreign position or data Map',
    'SURVIVAL_INVALID_ARENA_SOURCE',
  );
  const owner = getItemOwner(entity),
    id = item ? own(entity, '唯一标识') : null;
  if (item) {
    requireValue(
      symbolId(id) &&
        own(entity, '已装备') === false &&
        (own(entity, '层数') == null || own(entity, '层数') === record.floor),
      'arena item has a foreign identity or floor',
      'SURVIVAL_INVALID_ARENA_SOURCE',
    );
    if (owner != null)
      requireValue(
        record.directory.list().includes(owner) &&
          (owner === getLocalActor(record.runtime) || member(record.runtime, owner)),
        'arena item has an unknown execution owner',
        'SURVIVAL_INVALID_ARENA_SOURCE',
      );
    for (const actor of record.directory.list()) {
      requireValue(
        nativeMap(actor.inventory) &&
          nativeMap(actor.equipment) &&
          ![
            ...Map.prototype.values.call(actor.inventory),
            ...Map.prototype.values.call(actor.equipment),
          ].includes(entity),
        'arena item aliases a private inventory or equipment root',
        'SURVIVAL_PRIVATE_ARENA_ALIAS',
      );
      if (actor.activePets.includes(entity))
        requireValue(
          owner === actor && own(entity, '是否已放置') === true && own(entity, '层数') === record.floor,
          'arena pet has another deployed owner',
          'SURVIVAL_PRIVATE_ARENA_ALIAS',
        );
    }
  } else if (compound)
    requireValue(
      compound.entities.has(entity) &&
        isLivingSurvivalCompoundMember(record.runtime, record.binding.table, entity, compound) &&
        (own(entity, '层数') == null || own(entity, '层数') === record.floor),
      'arena compound member is not its exact living native component',
      'SURVIVAL_INVALID_ARENA_SOURCE',
    );
  else
    requireValue(
      record.world.所有怪物.filter((value) => value === entity).length === 1 &&
        own(entity, '当前生命值') > 0 &&
        (own(entity, '层数') == null || own(entity, '层数') === record.floor),
      'arena monster has no unique living current-floor list root',
      'SURVIVAL_INVALID_ARENA_SOURCE',
    );
  const proof = item
    ? (getNativeSeedPlant(record.runtime, entity) ?? getChargedWandPlant(record.runtime, entity))
    : getSkeletonMinion(record.runtime, entity);
  const summonOwners = item ? [] : record.directory.list().filter((actor) => actor.summons.includes(entity));
  requireValue(
    summonOwners.length <= 1 &&
      (!proof?.actor || record.directory.list().includes(proof.actor)) &&
      (!proof?.actor || item || (summonOwners.length === 1 && summonOwners[0] === proof.actor)),
    'arena native source has a conflicting summon/plant owner',
    'SURVIVAL_PRIVATE_ARENA_ALIAS',
  );
  const actor = proof?.actor ?? (item ? owner : summonOwners[0]) ?? null;
  return {
    entity,
    entry,
    x,
    y,
    item,
    id,
    data: own(entity, '自定义数据'),
    owner,
    actor,
    proof,
    timer: item && record.world.所有计时器.includes(entity),
    floor: own(entity, '层数'),
    compound,
  };
}
function preflightArena(record, restoredBackups = null, restoredExtraBackups = null) {
  requireValue(
    nativeMap(record.doors) &&
      nativeMap(record.world.所有地牢层) &&
      Array.isArray(record.world.所有怪物) &&
      Array.isArray(record.world.所有计时器),
    'arena registries are not native',
  );
  const points = ringPoints(record),
    roots = [],
    entries = [],
    extraEntries = [],
    original = new Map(),
    rootEntities = new Set(),
    compounds = [],
    compoundMembers = new Map(),
    compoundHeads = new Map(),
    footprint = new Map();
  requireValue(
    restoredBackups === null || restoredBackups.length === points.length,
    'restored ring is incomplete',
  );
  for (let index = 0; index < points.length; index++) {
    const { x, y } = points[index],
      cell = record.dungeon[y]?.[x],
      backup = restoredBackups?.[index] ?? cell;
    originalCell(record, cell, x, y);
    requireValue(
      backup && (restoredBackups === null || (backup.x === x && backup.y === y)) && walls(backup.墙壁),
      'restored ring coordinates or native walls differ',
    );
    original.set(cell, backup);
    entries.push({
      cell,
      row: record.dungeon[y],
      x,
      y,
      backup,
      itemValue: null,
      doorId: null,
      coveredType: backup.类型,
    });
  }
  // The original row-major radius25 ring is unchanged. An intersecting member
  // reserves its whole native component, including the footprint beyond the ring.
  for (const entry of entries) {
    const entity = entry.backup.关联怪物;
    if (!entity || compoundMembers.has(entity)) continue;
    const group = collectSurvivalCompound(record.runtime, record.binding.table, entity);
    if (!group) continue;
    requireValue(
      !compoundHeads.has(group.head),
      'compound head has conflicting native closures',
      'SURVIVAL_INVALID_ARENA_SOURCE',
    );
    compoundHeads.set(group.head, group);
    compounds.push(group);
    for (const member of group.members) {
      const { x, y, entity: unit } = member,
        key = x + ',' + y;
      requireValue(
        counter(x) &&
          counter(y) &&
          x < record.size &&
          y < record.size &&
          !compoundMembers.has(unit) &&
          !footprint.has(key),
        'compound footprint is outside the floor, repeated or overlapping',
        'SURVIVAL_INVALID_ARENA_SOURCE',
      );
      compoundMembers.set(unit, group);
      footprint.set(key, member);
    }
  }
  const ringKeys = new Set(points.map(({ x, y }) => x + ',' + y));
  const extraPoints = [...footprint.values()]
    .filter(({ x, y }) => !ringKeys.has(x + ',' + y))
    .sort((a, b) => a.y - b.y || a.x - b.x);
  requireValue(
    restoredBackups === null ||
      (Array.isArray(restoredExtraBackups) && restoredExtraBackups.length === extraPoints.length),
    'restored compound reservation is incomplete',
  );
  for (const [index, point] of extraPoints.entries()) {
    const { x, y, entity } = point,
      cell = record.dungeon[y]?.[x],
      backup = restoredExtraBackups?.[index] ?? cell;
    originalCell(record, cell, x, y);
    requireValue(
      backup &&
        backup.关联怪物 === entity &&
        (restoredBackups === null || (backup.x === x && backup.y === y)) &&
        walls(backup.墙壁),
      'compound reservation lost its exact native member/cell',
      'SURVIVAL_INVALID_ARENA_SOURCE',
    );
    original.set(cell, backup);
    extraEntries.push({
      cell,
      row: record.dungeon[y],
      x,
      y,
      backup,
      itemValue: null,
      doorId: null,
      coveredType: backup.类型,
    });
  }
  const allEntries = [...entries, ...extraEntries],
    doors = new Map(),
    doorCells = new Map(),
    doorIndex = { doors: new Map(), aliases: new Map() };
  for (const door of Map.prototype.values.call(record.doors)) {
    const id = own(door, '唯一标识');
    requireValue(!doorIndex.doors.has(id), 'door registry has a duplicate UID', 'SURVIVAL_INVALID_DOOR');
    doorIndex.doors.set(id, door);
  }
  for (const row of record.dungeon)
    for (const cell of row) {
      const marker = own(cell, '标识');
      if (!doorIndex.doors.has(marker)) continue;
      const aliases = doorIndex.aliases.get(marker) ?? [];
      aliases.push(cell);
      doorIndex.aliases.set(marker, aliases);
    }
  const covered = new Map(
    compounds
      .filter((group) => group.kind === 'giant')
      .map((group) => [group, snapshotSurvivalCompound(record.runtime, group).coveredTypes]),
  );
  for (const entry of allEntries) {
    const { backup, cell, x, y } = entry,
      item = backup.关联物品,
      monster = backup.关联怪物,
      group = compoundMembers.get(monster) ?? null;
    entry.compound = group;
    if (group?.kind === 'giant') {
      const ordinal = group.members.findIndex((member) => member.entity === monster);
      requireValue(ordinal >= 0, 'giant footprint member is missing');
      entry.coveredType = covered.get(group)[ordinal];
    }
    if (item != null) {
      entry.itemValue = stairValue(record, item, backup, x, y, entry.coveredType);
      if (entry.itemValue === null) {
        requireValue(
          !rootEntities.has(item),
          'arena item is claimed by more than one cell',
          'SURVIVAL_INVALID_ARENA_SOURCE',
        );
        roots.push(arenaRoot(record, item, cell, x, y, true));
        rootEntities.add(item);
      }
    }
    if (monster != null) {
      requireValue(
        !rootEntities.has(monster),
        'arena monster has a repeated native cell',
        'SURVIVAL_INVALID_ARENA_SOURCE',
      );
      roots.push(arenaRoot(record, monster, cell, x, y, false, group));
      rootEntities.add(monster);
    }
    entry.doorId = doorPin(record, cell, doors, doorCells, original, doorIndex);
  }
  const journalMembers = new Map(allEntries.map((entry) => [entry.backup.关联怪物, entry]));
  for (const group of compounds)
    requireValue(
      group.members.every(({ entity, x, y }) => {
        const entry = journalMembers.get(entity);
        return entry?.x === x && entry.y === y;
      }),
      'compound journal omitted a native member',
      'SURVIVAL_INVALID_ARENA_SOURCE',
    );
  // Current timer/list aliases are intentional; another floor/cell/private root is not.
  const floorGraphs = [{ floor: record.floor, dungeon: record.dungeon }];
  for (const [floor, data] of Map.prototype.entries.call(record.world.所有地牢层))
    if (floor !== record.floor) floorGraphs.push({ floor, dungeon: data?.地牢数组 ?? [] });
  const byEntity = new Map(roots.map((root) => [root.entity, root])),
    byId = new Map(),
    counts = new Map();
  for (const root of roots)
    if (root.item) {
      requireValue(
        !byId.has(root.id),
        'arena item UID has a second native root',
        'SURVIVAL_INVALID_ARENA_SOURCE',
      );
      byId.set(root.id, root);
    }
  for (const graph of floorGraphs)
    for (const row of graph.dungeon)
      for (const cell of row)
        for (const key of ['关联物品', '关联怪物']) {
          const entity = own(cell, key),
            root = byEntity.get(entity);
          if (root) {
            requireValue(
              graph.floor === record.floor &&
                own(cell, 'x') === root.x &&
                own(cell, 'y') === root.y &&
                restoredBackups === null,
              'hidden arena entity also has a live or cross-floor cell',
              'SURVIVAL_INVALID_ARENA_SOURCE',
            );
            counts.set(root, (counts.get(root) ?? 0) + 1);
          } else if (key === '关联物品' && entity && byId.has(own(entity, '唯一标识')))
            fail('arena item UID belongs to another native object', 'SURVIVAL_INVALID_ARENA_SOURCE');
        }
  requireValue(
    compounds.every((group) => survivalCompoundCurrent(record.runtime, record.binding.table, group)),
    'compound closure changed during reservation preflight',
    'SURVIVAL_INVALID_ARENA_SOURCE',
  );
  for (const root of roots)
    requireValue(
      (counts.get(root) ?? 0) === (restoredBackups !== null ? 0 : 1) && rootCurrent(record, root),
      'arena source lost its exact grid or live native lifetime root',
      'SURVIVAL_INVALID_ARENA_SOURCE',
    );
  const namedStairPins = captureNamedStairPins(record, allEntries);
  namedStairPinsCurrent(record, allEntries, namedStairPins);
  return {
    record,
    entries,
    extraEntries,
    allEntries,
    namedStairPins,
    roots,
    compounds,
    compoundMembers,
    doors,
    doorCells,
    backups: restoredBackups,
    extraBackups: restoredExtraBackups,
    stashed: new Set([
      ...roots.map((root) => root.entity),
      ...allEntries.map((entry) => entry.cell),
      ...doors.keys(),
      ...doorCells.keys(),
    ]),
  };
}
function arenaCurrent(arena) {
  try {
    const record = arena.record;
    return (
      worldCurrent(record) &&
      record.game.生存挑战备份单元格 === arena.backups &&
      arena.backups?.length === arena.entries.length &&
      compoundJournals.get(record.game) === arena.extraBackups &&
      arena.extraBackups?.length === arena.extraEntries.length &&
      arena.allEntries.every((entry, index) => {
        const cell = entry.cell,
          backup =
            index < arena.entries.length
              ? arena.backups[index]
              : arena.extraBackups[index - arena.entries.length];
        return (
          record.dungeon[entry.y] === entry.row &&
          entry.row[entry.x] === cell &&
          backup === entry.backup &&
          backup.x === entry.x &&
          backup.y === entry.y &&
          cell.类型 === record.cellTypes.墙壁 &&
          cell.背景类型 === record.cellTypes.墙壁 &&
          cell.关联物品 === null &&
          cell.关联怪物 === null &&
          cell.标识 === backup.标识 &&
          walls(backup.墙壁) &&
          entry.expected &&
          ['类型', '背景类型', '关联物品', '关联怪物', '颜色索引', '标识'].every((key) =>
            Object.is(own(backup, key), entry.expected[key]),
          ) &&
          ['上', '右', '下', '左'].every((key) => own(backup.墙壁, key) === entry.expected.墙壁[key])
        );
      }) &&
      namedStairPinsCurrent(record, arena.allEntries, arena.namedStairPins) &&
      arena.compounds.every((group) =>
        survivalCompoundCurrent(record.runtime, record.binding.table, group),
      ) &&
      arena.roots.every((root) => rootCurrent(record, root)) &&
      [...arena.doors.values()].every(
        (pin) =>
          doorFor(record, pin.id) === pin.door &&
          own(pin.door, '唯一标识') === pin.id &&
          own(pin.door, '类型') === pin.type &&
          own(pin.door, '是否上锁') === pin.locked &&
          own(pin.door, '房间ID') === pin.roomId &&
          own(pin.door, '所在位置') === pin.position &&
          pin.position.x === pin.x &&
          pin.position.y === pin.y,
      ) &&
      [...arena.doorCells.values()].every(
        (pin) =>
          pin.cell.标识 === pin.marker &&
          own(pin.cell, '配对单元格位置') === pin.pair &&
          (pin.pair == null || (pin.pair.x === pin.pairX && pin.pair.y === pin.pairY)),
      )
    );
  } catch {
    return false;
  }
}
function rootCurrent(record, root) {
  const entity = root.entity;
  if (
    !typeCurrent(record.runtime, record.binding.table, root.entry.Type) ||
    Object.getPrototypeOf(entity) !== root.entry.prototype ||
    own(entity, 'x') !== root.x ||
    own(entity, 'y') !== root.y ||
    own(entity, '层数') !== root.floor ||
    getItemOwner(entity) !== root.owner
  )
    return false;
  if (
    root.actor &&
    (!record.directory.has(root.actor.id) || record.directory.require(root.actor.id) !== root.actor)
  )
    return false;
  if (root.proof) {
    const currentProof = root.item
      ? (getNativeSeedPlant(record.runtime, entity) ?? getChargedWandPlant(record.runtime, entity))
      : getSkeletonMinion(record.runtime, entity);
    if (currentProof !== root.proof || root.proof.actor !== root.actor || root.proof.retired === true)
      return false;
  }
  if (!root.item && root.compound)
    return (
      !isRetiredMonsterWork(record.runtime, entity) &&
      isLivingSurvivalCompoundMember(record.runtime, record.binding.table, entity, root.compound) &&
      (!root.actor || root.actor.summons.filter((value) => value === entity).length === 1)
    );
  if (!root.item)
    return (
      !isRetiredMonsterWork(record.runtime, entity) &&
      own(entity, '当前生命值') > 0 &&
      record.world.所有怪物.filter((value) => value === entity).length === 1 &&
      (!root.actor || root.actor.summons.filter((value) => value === entity).length === 1)
    );
  if (
    own(entity, '唯一标识') !== root.id ||
    own(entity, '自定义数据') !== root.data ||
    (root.timer && !record.world.所有计时器.includes(entity))
  )
    return false;
  if (root.actor?.activePets.includes(entity)) {
    const health = Map.prototype.get.call(root.data, '当前生命值');
    return own(entity, '是否已放置') === true && Number.isFinite(health) && health > 0;
  }
  return true;
}
function installStash(record, arena) {
  record.binding.arena = arena;
  for (const root of arena.roots) if (!root.item) invalidateMonsterWork(record.runtime, root.entity);
}

// The runtime's original ring array stays unchanged. Only the owner-scoped
// coordinator and a detached checkpoint candidate retain the extra footprint.
export function stageRestoredWorldSurvivalCompoundBackups(game, backups) {
  requireValue(
    game && typeof game === 'object' && Array.isArray(backups),
    'compound journal requires a detached native game and ordered backups',
    'CHECKPOINT_SURVIVAL_STATE',
  );
  compoundJournals.set(game, backups);
}
export function getWorldSurvivalCompoundBackups(game) {
  return compoundJournals.get(game) ?? [];
}
function reserveCompoundFootprints(record) {
  const arena = record.binding.arena;
  requireValue(
    arena?.record === record && arena.extraBackups === null,
    'compound reservation was already consumed',
  );
  arena.extraBackups = arena.extraEntries.map((entry) => ({
    x: entry.x,
    y: entry.y,
    类型: entry.cell.类型,
    背景类型: entry.cell.背景类型,
    墙壁: { ...entry.cell.墙壁 },
    关联物品: entry.cell.关联物品,
    关联怪物: entry.cell.关联怪物,
    颜色索引: entry.cell.颜色索引,
    标识: entry.cell.标识,
  }));
  compoundJournals.set(record.game, arena.extraBackups);
  for (const [index, entry] of arena.extraEntries.entries()) {
    entry.backup = arena.extraBackups[index];
    pinBackup(entry);
    entry.cell.类型 = record.cellTypes.墙壁;
    entry.cell.背景类型 = record.cellTypes.墙壁;
    entry.cell.关联物品 = null;
    entry.cell.关联怪物 = null;
  }
}
function restoreCompoundFootprints(record) {
  const arena = record.binding.arena;
  requireValue(
    arena?.record === record &&
      compoundJournals.get(record.game) === arena.extraBackups &&
      arena.extraBackups.length === arena.extraEntries.length &&
      arena.extraEntries.every(
        (entry, index) =>
          entry.row[entry.x] === entry.cell &&
          record.dungeon[entry.y] === entry.row &&
          entry.backup === arena.extraBackups[index] &&
          entry.cell.类型 === record.cellTypes.墙壁 &&
          entry.cell.背景类型 === record.cellTypes.墙壁 &&
          entry.cell.关联物品 === null &&
          entry.cell.关联怪物 === null &&
          entry.cell.标识 === entry.backup.标识,
      ),
    'compound reservation changed before restoration',
  );
  for (const entry of arena.extraEntries)
    for (const key of ['类型', '背景类型', '墙壁', '关联物品', '关联怪物', '颜色索引', '标识'])
      entry.cell[key] = entry.backup[key];
  compoundJournals.delete(record.game);
}
function pinBackup(entry) {
  const backup = entry.backup;
  entry.expected = Object.fromEntries(
    ['类型', '背景类型', '关联物品', '关联怪物', '颜色索引', '标识'].map((key) => [key, own(backup, key)]),
  );
  entry.expected.墙壁 = { ...backup.墙壁 };
}
export function shouldTickWorldSurvivalSource(runtime, entity) {
  if (runtime.disposed) return false;
  const arena = authorities.get(runtime)?.arena;
  if (arena && worldCurrent(arena.record)) return !arena.stashed.has(entity);
  const staged = restoredStashes.get(runtime);
  return !staged || !staged.current() || !staged.stashed.has(entity);
}
export function shouldTickWorldSurvivalMonster(runtime, entity) {
  return shouldTickWorldSurvivalSource(runtime, entity);
}

function validateCatalogs(record) {
  requireValue(
    nativeMap(record.monsterPlan) &&
      record.itemPool &&
      [Object.prototype, null].includes(Object.getPrototypeOf(record.itemPool)),
    'native wave/reward catalogs are missing',
  );
  const definitions = [];
  for (const [floor, values] of Map.prototype.entries.call(record.monsterPlan)) {
    requireValue(counter(floor) && Array.isArray(values), 'native monster plan is malformed');
    for (const definition of values) {
      const Type = own(definition, '类');
      requireValue(
        typeCurrent(record.runtime, record.binding.table, Type) &&
          record.binding.table.entries.get(Type).monster,
        'monster plan contains an unregistered constructor',
      );
      definitions.push([definition, Type]);
    }
  }
  for (const field of Object.values(Object.getOwnPropertyDescriptors(record.itemPool))) {
    requireValue(
      Object.hasOwn(field, 'value') && Array.isArray(field.value),
      'reward catalog has an accessor',
    );
    for (const definition of field.value) {
      const Type = own(definition, '类');
      requireValue(
        typeCurrent(record.runtime, record.binding.table, Type) &&
          record.binding.table.entries.get(Type).item &&
          counter(own(definition, '品质')),
        'reward catalog contains an unregistered constructor',
      );
      definitions.push([definition, Type]);
    }
  }
  const rewards = Map.prototype.get.call(record.data, '自定义奖励');
  requireValue(Array.isArray(rewards) && rewards.length <= 256, 'custom reward list is invalid');
  for (const reward of rewards) {
    const name = own(reward, '类名');
    requireValue(
      typeof name === 'string' && name.length > 0 && name.length <= 256,
      'custom reward class label is invalid',
    );
    const Type = own(record.types, name);
    // The original custom path skips unknown classes and does not fall back to
    // random rewards. Known classes must be actual native items, without preview.
    if (Type != null)
      requireValue(
        typeCurrent(record.runtime, record.binding.table, Type) &&
          record.binding.table.entries.get(Type).item,
        'custom reward class is not a native item',
      );
    dataFingerprint(own(reward, '配置') ?? {});
  }
  record.catalogDefinitions = definitions;
}
function createPorts(record) {
  const mutate =
    (stages, operation) =>
    (...args) => {
      effect(record, stages);
      const result = operation(...args);
      requireValue(!result || typeof result.then !== 'function', 'native challenge leaf became asynchronous');
      check(record, true);
      return result;
    };
  const construct = (kind) =>
    mutate([kind === 'monster' ? 'wave' : 'reward'], (Type, config) => {
      requireValue(
        typeCurrent(record.runtime, record.binding.table, Type) &&
          record.binding.table.entries.get(Type)[kind],
        'selected constructor is no longer native',
      );
      const entity = Reflect.construct(Type, [cloneNativeDialogueItemConfiguration(config)]);
      requireValue(
        Object.getPrototypeOf(entity) === record.binding.table.entries.get(Type).prototype,
        'native constructor returned a foreign instance',
      );
      record.minted.add(entity);
      return entity;
    });
  return {
    game: {
      get survivalActive() {
        effect(record, ['opening', 'start', 'wave', 'restore', 'reward']);
        return record.game.生存挑战激活;
      },
      set survivalActive(value) {
        effect(record, ['start', 'restore']);
        record.game.生存挑战激活 = value;
      },
      get survivalBackups() {
        effect(record, ['start', 'restore']);
        return record.game.生存挑战备份单元格;
      },
      set survivalBackups(value) {
        effect(record, ['start', 'restore']);
        record.game.生存挑战备份单元格 = value;
        record.backups = value;
      },
    },
    world: {
      dungeon: record.dungeon,
      dungeonSize: record.size,
      roomMap: record.roomMap,
      rooms: record.rooms,
      currentFloor: record.floor,
      monsterPlan: record.monsterPlan,
      itemPool: record.itemPool,
    },
    data: { cellTypes: record.cellTypes, activeMonsterState: record.runtimeData.怪物状态.活跃 },
    globalObjects: record.types,
    effects: {
      getNotify: () =>
        mutate(['opening', 'start', 'wave', 'restore', 'reward'], (message, level, sticky) =>
          notice(record, message, level, sticky),
        ),
      getConfirm: () =>
        mutate(['opening'], (_message, callback) => {
          requireValue(
            !record.callback && typeof callback === 'function' && record.phase === 'confirm',
            'native confirmation was not created once',
          );
          record.callback = callback;
        }),
      getGenerateWalls: () =>
        mutate(['start', 'restore'], () => Reflect.apply(record.generateWalls, undefined, [])),
      getReserveCompoundFootprints: () => mutate(['start'], () => reserveCompoundFootprints(record)),
      getRestoreCompoundFootprints: () => mutate(['restore'], () => restoreCompoundFootprints(record)),
      getRender: () => mutate(['start', 'restore'], noop),
      getRandom: () =>
        mutate(['wave', 'reward'], () => {
          requireValue(
            record.catalogDefinitions.every(
              ([definition, Type]) =>
                own(definition, '类') === Type && typeCurrent(record.runtime, record.binding.table, Type),
            ),
            'native catalog definition changed',
          );
          return Reflect.apply(record.random, undefined, []);
        }),
      getPlaceMonsterInRoom: () =>
        mutate(['wave'], (monster, room) => {
          requireValue(
            room === record.room &&
              record.minted.has(monster) &&
              entityType(record.runtime, record.binding.table, monster, 'monster') &&
              !record.world.所有怪物.includes(monster),
            "wave placement is not this run's new native monster",
          );
          return Reflect.apply(record.placeMonster, undefined, [monster, room]);
        }),
      getPlaceItemInRoom: () =>
        mutate(['reward'], (item, room, type, disableGlow, effectFlag) => {
          requireValue(
            room === record.room &&
              record.minted.has(item) &&
              entityType(record.runtime, record.binding.table, item, 'item') &&
              getItemOwner(item) == null,
            'reward placement is not a new unowned native world item',
          );
          return Reflect.apply(record.placeItem, undefined, [item, room, type, disableGlow, effectFlag]);
        }),
      getConstructMonster: () => construct('monster'),
      getConstructItem: () => construct('item'),
      getAdvanceSurvivalStone: () =>
        mutate(['start'], (stone, room) => {
          requireValue(
            stone === record.stone && room === record.room,
            'first wave belongs to another source',
          );
          return withScope(record, 'wave', () =>
            Reflect.apply(record.binding.table.methods.刷新生存挑战下一波, stone, [room]),
          );
        }),
    },
  };
}

// Called only by the original source wrappers while this exact actor task owns a
// private scope. They cannot open local UI, grant a caller-selected owner or run RNG.
export function tryWorldSurvivalStoneFromSource(runtime, stone) {
  const scope = scopes.get(runtime);
  if (!scope || scope.stage !== 'opening' || scope.record.stone !== stone) return false;
  effect(scope.record, ['opening']);
  return interactWithSurvivalStone(stone, scope.record.ports);
}
export function startWorldSurvivalStoneFromSource(runtime, stone) {
  const scope = scopes.get(runtime);
  if (!scope || scope.stage !== 'start' || scope.record.stone !== stone || scope.record.accepted !== true)
    return false;
  effect(scope.record, ['start']);
  return startSurvivalStoneChallenge(stone, scope.record.ports);
}
export function advanceWorldSurvivalStoneFromSource(runtime, stone, room) {
  const scope = scopes.get(runtime);
  if (!scope || scope.stage !== 'wave' || scope.record.stone !== stone || scope.record.room !== room)
    return false;
  effect(scope.record, ['wave']);
  return advanceSurvivalStoneWave(stone, room, scope.record.ports);
}
export function rewardWorldSurvivalStoneFromSource(runtime, stone, wave) {
  const scope = scopes.get(runtime);
  if (
    !scope ||
    scope.stage !== 'reward' ||
    scope.record.stone !== stone ||
    scope.record.wave !== wave ||
    !scope.record.rewardSettled
  )
    return false;
  effect(scope.record, ['reward']);
  return awardSurvivalStoneRewards(stone, wave, scope.record.ports);
}
export function restoreWorldSurvivalStoneAreaFromSource(runtime) {
  const scope = scopes.get(runtime);
  if (!scope || scope.stage !== 'restore') return false;
  effect(scope.record, ['restore']);
  return restoreSurvivalChallengeArea(scope.record.ports);
}

function admitted(record) {
  const { actor, stone, world } = record;
  return (
    task(record.binding, actor) &&
    !record.binding.arena &&
    !record.game.生存挑战激活 &&
    Array.isArray(record.game.生存挑战备份单元格) &&
    record.game.生存挑战备份单元格.length === 0 &&
    isNativeSurvivalStone(record.runtime, stone) &&
    symbolId(record.id) &&
    getItemOwner(stone) == null &&
    own(stone, '类型') === '地形' &&
    own(stone, '能否拾起') === false &&
    own(stone, '是否正常物品') === false &&
    own(stone, '已装备') === false &&
    own(stone, '阻碍怪物') === true &&
    typeof own(stone, '名称') === 'string' &&
    typeof own(stone, '强化') === 'boolean' &&
    Map.prototype.get.call(record.data, '已激活') === false &&
    counter(record.sourceWave) &&
    Number.isSafeInteger(record.floor) &&
    counter(record.size) &&
    record.size > 0 &&
    record.size <= 512 &&
    Array.isArray(record.dungeon) &&
    record.dungeon.length === record.size &&
    counter(record.x) &&
    counter(record.y) &&
    record.x < record.size &&
    record.y < record.size &&
    counter(actor.position.x) &&
    counter(actor.position.y) &&
    actor.position.x < record.size &&
    actor.position.y < record.size &&
    Math.abs(actor.position.x - record.x) + Math.abs(actor.position.y - record.y) <= 1 &&
    actor.attributes.当前生命值 > 0 &&
    actor.attributes.允许移动 === 0 &&
    writable(actor.attributes, '允许移动') &&
    nativeMap(actor.inventory) &&
    nativeMap(actor.equipment) &&
    Array.isArray(actor.activePets) &&
    Array.isArray(actor.summons) &&
    record.domains != null &&
    record.cell?.关联物品 === stone &&
    record.cell.类型 === record.cellTypes.物品 &&
    record.room &&
    counter(record.room.id) &&
    counter(record.room.x) &&
    counter(record.room.y) &&
    counter(record.room.w) &&
    record.room.w > 0 &&
    counter(record.room.h) &&
    record.room.h > 0 &&
    record.x >= record.room.x &&
    record.x < record.room.x + record.room.w &&
    record.y >= record.room.y &&
    record.y < record.room.y + record.room.h &&
    world.房间列表.filter((room) => room.id === record.room.id).length === 1 &&
    !world.房间列表.some((room) => room.isSurvivalChallenge) &&
    writable(record.room, 'isSurvivalChallenge') &&
    writable(record.room, 'survivalWave') &&
    ['random', 'generateWalls', 'placeMonster', 'placeItem'].every(
      (key) => typeof record[key] === 'function',
    ) &&
    !actor.isGrappling &&
    !actor.isTeleporting &&
    !actor.isPlacingObstacle &&
    !actor.itemTargetHandler &&
    !actor.playerAnimation?.正在动画
  );
}

/** Admission does not run a constructor, advance RNG or alter a single arena cell. */
export function beginWorldSurvivalStone(runtime, actor, stone) {
  const binding = authorities.get(runtime);
  if (
    !task(binding, actor) ||
    binding.ready(actor.id) !== true ||
    binding.busy ||
    !isNativeSurvivalStone(runtime, stone)
  )
    return false;
  const previous = binding.records.get(actor.id);
  if (previous) {
    if (previous.phase === 'result') archive(previous);
    else if (!graphCurrent(previous)) retireRecord(previous, 'source');
    else if (previous.phase === 'confirm' && previous.stone === stone) {
      publish(previous);
      return true;
    } else return false;
  }
  if (binding.records.size >= 64 || binding.arena) return false;
  let record;
  try {
    record = createRecord(runtime, binding, actor, stone);
    if (!admitted(record)) return false;
    validateCatalogs(record);
    preflightArena(record);
    originalCell(record, record.cell, record.x, record.y);
  } catch (error) {
    if (['SURVIVAL_COMPOUND_ARENA', 'SURVIVAL_UNSUPPORTED_STAIR'].includes(error.code))
      return { used: false, code: error.code };
    return false;
  }
  requireValue(counter(binding.sequence + 1), 'session allocator overflow');
  binding.sequence++;
  sequences.set(runtime, binding.sequence);
  record.sessionId = 'survival:' + binding.sequence;
  binding.records.set(record.actorId, record);
  record.busy = true;
  binding.busy++;
  let opened = false;
  try {
    record.attributes.允许移动++;
    record.locked = true;
    withScope(record, 'opening', () => Reflect.apply(binding.table.methods.尝试互动, stone, []));
    requireValue(
      typeof record.callback === 'function' && graphCurrent(record, true),
      'native source did not open exactly one confirmation',
    );
    opened = true;
    publish(record);
    return true;
  } catch (error) {
    runtime.platform?.console?.warn?.('Survival confirmation refused', error);
    return false;
  } finally {
    record.busy = false;
    binding.busy--;
    if (!opened) archive(record, 'source');
  }
}
function requestShape(request) {
  if (!request || Object.getPrototypeOf(request) !== Object.prototype) return false;
  const keys = Reflect.ownKeys(request);
  return (
    keys.length === 3 &&
    ['sessionId', 'stepRevision', 'accept'].every(
      (key) => keys.includes(key) && Object.hasOwn(Object.getOwnPropertyDescriptor(request, key), 'value'),
    ) &&
    typeof request.sessionId === 'string' &&
    counter(request.stepRevision) &&
    request.stepRevision > 0 &&
    typeof request.accept === 'boolean'
  );
}
function cleanupArea(record, arena) {
  if (!arena || !worldCurrent(record)) return false;
  // Only restore cells of this captured floor. Invalidation/removal cleanup does
  // not invoke an old source callback, spend RNG, or touch a replacement world.
  for (const entry of arena.allEntries) {
    if (record.dungeon[entry.y]?.[entry.x] !== entry.cell) continue;
    const backup = entry.backup,
      cell = entry.cell;
    const itemRoot = arena.roots.find((root) => root.item && root.entity === backup.关联物品);
    const monsterRoot = arena.roots.find((root) => !root.item && root.entity === backup.关联怪物);
    const item = !itemRoot || rootCurrent(record, itemRoot) ? backup.关联物品 : null;
    const monster = !monsterRoot || rootCurrent(record, monsterRoot) ? backup.关联怪物 : null;
    for (const key of ['类型', '背景类型', '墙壁', '关联物品', '关联怪物', '颜色索引', '标识']) {
      if (!writable(cell, key)) continue;
      cell[key] =
        key === '墙壁'
          ? { ...backup.墙壁 }
          : key === '关联物品'
            ? item
            : key === '关联怪物'
              ? monster
              : key === '类型' && ((backup.关联物品 && !item) || (backup.关联怪物 && !monster))
                ? backup.背景类型
                : backup[key];
    }
  }
  if (record.game.生存挑战备份单元格 === arena.backups) record.game.生存挑战备份单元格 = [];
  if (compoundJournals.get(record.game) === arena.extraBackups) compoundJournals.delete(record.game);
  record.game.生存挑战激活 = false;
  if (record.data === own(record.stone, '自定义数据') && nativeMap(record.data))
    Map.prototype.set.call(record.data, '已激活', false);
  if (record.rooms.includes(record.room) && writable(record.room, 'isSurvivalChallenge'))
    record.room.isSurvivalChallenge = false;
  if (record.binding.arena === arena) record.binding.arena = null;
  for (const root of arena.roots) if (!root.item) invalidateMonsterWork(record.runtime, root.entity);
  if (rulesCurrent(record)) Reflect.apply(record.generateWalls, undefined, []);
  return true;
}
function retireActive(record, reason) {
  if (record.busy || record.binding.arena?.record !== record) return false;
  const arena = record.binding.arena;
  record.busy = true;
  record.binding.busy++;
  try {
    cleanupArea(record, arena);
  } catch (error) {
    record.runtime.platform?.console?.warn?.('Survival retirement cleanup failed', error);
  } finally {
    if (record.binding.arena === arena) record.binding.arena = null;
    record.busy = false;
    record.binding.busy--;
    archive(record, reason);
  }
  return true;
}
function retireRecord(record, reason) {
  if (record.phase === 'active') return retireActive(record, reason);
  if (!record.busy) {
    archive(record, record.phase === 'result' ? record.reason : reason);
    return true;
  }
  return false;
}
export function retireWorldSurvivalStoneForActor(runtime, actor, reason = 'removed') {
  const binding = authorities.get(runtime),
    record = binding?.records.get(actor?.id);
  let used = false;
  const arena = binding?.arena;
  if (
    arena &&
    arena.record.actor !== actor &&
    arena.roots.some((root) => root.owner === actor || root.actor === actor)
  )
    used = retireActive(arena.record, reason);
  if (record?.actor === actor) used = retireRecord(record, reason) || used;
  return used;
}

function failureResult(record, error, arena = record.binding.arena) {
  try {
    if (arena?.record === record) cleanupArea(record, arena);
  } catch (cleanupError) {
    record.runtime.platform?.console?.warn?.('Survival failure cleanup failed', cleanupError);
  }
  record.phase = 'result';
  record.reason = 'failed';
  record.stepRevision = record.wave + 2;
  record.callback = null;
  record.expiresAt = 0;
  release(record);
  record.runtime.platform?.console?.warn?.('Survival native execution stopped', error);
  publish(record);
}

export function settleWorldSurvivalStone(runtime, actor, request) {
  const binding = authorities.get(runtime);
  if (!task(binding, actor) || binding.ready(actor.id) !== true || !requestShape(request) || binding.busy)
    return { used: false, code: 'INVALID_SURVIVAL_ACTION' };
  const record = binding.records.get(actor.id);
  if (!record || record.sessionId !== request.sessionId) {
    const receipt = binding.closed.get(actor.id)?.get(request.sessionId);
    const duplicate =
      receipt &&
      ((request.stepRevision === 1 && receipt.accepted === request.accept) ||
        (request.stepRevision === receipt.stepRevision &&
          request.accept === true &&
          receipt.accepted === true));
    return duplicate ? { used: true, repeated: true } : { used: false, code: 'NO_SURVIVAL_SESSION' };
  }
  if (record.actor !== actor) return { used: false, code: 'NO_SURVIVAL_SESSION' };
  if (record.phase !== 'confirm' && request.stepRevision === 1 && request.accept === record.accepted)
    return { used: true, repeated: true, interaction: view(record) };
  if (record.phase === 'result') {
    if (request.stepRevision !== record.stepRevision || request.accept !== true)
      return { used: false, code: 'STALE_SURVIVAL_ACTION' };
    archive(record);
    return { used: true, dismissed: true };
  }
  if (record.phase !== 'confirm' || request.stepRevision !== 1)
    return { used: false, code: 'STALE_SURVIVAL_ACTION' };
  if (!graphCurrent(record)) {
    retireRecord(record, Date.now() >= record.expiresAt ? 'expired' : 'source');
    return { used: false, code: 'SURVIVAL_SOURCE_EXPIRED' };
  }
  if (!request.accept) {
    record.accepted = false;
    archive(record, 'refused');
    return { used: true, accepted: false };
  }
  let arena;
  try {
    validateCatalogs(record);
    arena = preflightArena(record);
  } catch (error) {
    archive(record, 'source');
    return { used: false, code: error.code ?? 'SURVIVAL_INVALID_ARENA' };
  }
  // Consume before invoking the original confirmation callback. Its synchronous
  // first-wave constructor/placement order is unchanged; retries cannot start it.
  record.accepted = true;
  release(record);
  for (const other of [...binding.records.values()])
    if (other !== record && other.phase === 'confirm') archive(other, 'superseded');
  record.phase = 'active';
  record.busy = true;
  binding.busy++;
  installStash(record, arena);
  let started = false;
  try {
    withScope(record, 'start', () => Reflect.apply(record.callback, undefined, []));
    arena.backups = record.game.生存挑战备份单元格;
    requireValue(arena.backups.length === arena.entries.length, 'native start omitted ring backups');
    arena.entries.forEach((entry, index) => {
      entry.backup = arena.backups[index];
      pinBackup(entry);
    });
    record.backups = arena.backups;
    const wave = Map.prototype.get.call(record.data, '当前波数');
    requireValue(wave === 1, 'first wave did not advance monotonically');
    record.wave = wave;
    record.stepRevision = wave + 1;
    requireValue(
      record.wave > 0 && record.wave < Number.MAX_SAFE_INTEGER - 1 && graphCurrent(record),
      'native start did not commit one real first wave',
    );
    record.callback = null;
    record.expiresAt = 0;
    started = true;
    publish(record);
    return { used: true, accepted: true, started: true, interaction: view(record) };
  } catch (error) {
    const wave = Map.prototype.get.call(record.data, '当前波数');
    if (counter(wave) && wave >= record.wave && wave <= Number.MAX_SAFE_INTEGER - 2) record.wave = wave;
    arena.backups = record.game.生存挑战备份单元格;
    for (let i = 0; i < arena.entries.length; i++)
      if (arena.backups?.[i]) arena.entries[i].backup = arena.backups[i];
    failureResult(record, error, arena);
    return { used: true, code: error.code ?? 'SURVIVAL_EXECUTION_FAILED', interaction: view(record) };
  } finally {
    record.busy = false;
    binding.busy--;
    if (!started && binding.arena === arena) binding.arena = null;
  }
}

export function advanceWorldSurvivalStoneWave(runtime, stone, room) {
  const binding = authorities.get(runtime),
    record = binding?.arena?.record;
  if (
    !record ||
    record.stone !== stone ||
    record.room !== room ||
    binding.busy ||
    !task(binding, record.actor)
  )
    return false;
  if (!graphCurrent(record)) {
    retireActive(record, 'source');
    return false;
  }
  if (record.attributes.当前生命值 <= 0)
    return finishWorldSurvivalStoneForActor(runtime, record.actor, 'down');
  if (record.game.自定义游戏设置?.极限模式 && record.attributes.当前生命值 <= 50)
    return finishWorldSurvivalStoneForActor(runtime, record.actor, 'critical');
  if (
    record.world.所有怪物.some(
      (monster) => monster.房间ID === room.id && shouldTickWorldSurvivalMonster(runtime, monster),
    )
  )
    return false;
  if (record.wave >= Number.MAX_SAFE_INTEGER - 2) {
    retireActive(record, 'source');
    return false;
  }
  record.busy = true;
  binding.busy++;
  try {
    withScope(record, 'wave', () => Reflect.apply(binding.table.methods.刷新生存挑战下一波, stone, [room]));
    const wave = Map.prototype.get.call(record.data, '当前波数');
    requireValue(wave === record.wave + 1, 'wave did not advance monotonically');
    record.wave = wave;
    record.stepRevision = wave + 1;
    check(record);
    publish(record);
    return true;
  } catch (error) {
    const wave = Map.prototype.get.call(record.data, '当前波数');
    if (counter(wave) && wave >= record.wave && wave <= Number.MAX_SAFE_INTEGER - 2) record.wave = wave;
    failureResult(record, error);
    return false;
  } finally {
    record.busy = false;
    binding.busy--;
  }
}

/** An indexed native host room is never authorized by scanning an unknown stone. */
export function advanceWorldSurvivalStoneRoom(runtime, room) {
  const binding = authorities.get(runtime);
  if (!binding) return false;
  const record = binding.arena?.record;
  if (record && record.room === room) advanceWorldSurvivalStoneWave(runtime, record.stone, room);
  return true;
}

export function finishWorldSurvivalStoneForActor(runtime, actor, reason = 'down') {
  const binding = authorities.get(runtime),
    record = binding?.arena?.record;
  if (
    !record ||
    record.actor !== actor ||
    record.phase !== 'active' ||
    record.busy ||
    binding.busy ||
    !task(binding, actor) ||
    !['down', 'critical', 'respawn'].includes(reason)
  )
    return false;
  if (reason === 'down' && !(record.attributes.当前生命值 <= 0)) return false;
  if (reason === 'critical' && !(record.game.自定义游戏设置?.极限模式 && record.attributes.当前生命值 <= 50))
    return false;
  if (!graphCurrent(record)) {
    retireActive(record, 'source');
    return false;
  }
  const arena = binding.arena;
  record.busy = true;
  binding.busy++;
  try {
    withScope(record, 'restore', () => restoreSurvivalChallengeArea(record.ports));
    record.game.生存挑战激活 = false;
    record.room.isSurvivalChallenge = false;
    Map.prototype.set.call(record.data, '已激活', false);
    binding.arena = null;
    for (const root of arena.roots) if (!root.item) invalidateMonsterWork(runtime, root.entity);
    record.rewardSettled = true; // A consumed reward attempt, including partial failure, is never replayed.
    withScope(record, 'reward', () =>
      Reflect.apply(binding.table.methods.发放奖励, record.stone, [record.wave]),
    );
    record.phase = 'result';
    record.reason = reason;
    record.stepRevision = record.wave + 2;
    record.expiresAt = 0;
    record.callback = null;
    publish(record);
    return true;
  } catch (error) {
    // If rewards already began, the arena is already gone. Never restore over
    // newly placed rewards or retry any constructor after a partial failure.
    failureResult(record, error, binding.arena === arena ? arena : null);
    return true;
  } finally {
    record.busy = false;
    binding.busy--;
  }
}

export function sweepWorldSurvivalStones(runtime) {
  const binding = authorities.get(runtime);
  if (!binding || binding.busy) return;
  for (const record of [...binding.records.values()]) {
    if (record.phase === 'result') {
      if (!graphCurrent(record)) archive(record);
      continue;
    }
    if (!graphCurrent(record)) {
      retireRecord(
        record,
        record.phase === 'confirm' && Date.now() >= record.expiresAt ? 'expired' : 'source',
      );
      continue;
    }
    if (record.phase === 'active' && task(binding, record.actor)) {
      if (record.attributes.当前生命值 <= 0) finishWorldSurvivalStoneForActor(runtime, record.actor, 'down');
      else if (record.game.自定义游戏设置?.极限模式 && record.attributes.当前生命值 <= 50)
        finishWorldSurvivalStoneForActor(runtime, record.actor, 'critical');
    }
  }
  flushWorldActorRoomChallengeDepartures(runtime);
}
export function peekWorldSurvivalStoneInteraction(runtime, actor) {
  const record = authorities.get(runtime)?.records.get(actor?.id);
  return record?.actor === actor && !record.busy && graphCurrent(record) ? view(record) : null;
}
export function getWorldSurvivalStoneInteraction(runtime, actor) {
  const record = authorities.get(runtime)?.records.get(actor?.id);
  if (record?.actor === actor && !record.busy && !graphCurrent(record))
    retireRecord(record, record.phase === 'confirm' && Date.now() >= record.expiresAt ? 'expired' : 'source');
  return peekWorldSurvivalStoneInteraction(runtime, actor);
}
export function hasWorldSurvivalStonePending(runtime, actor) {
  const dto = peekWorldSurvivalStoneInteraction(runtime, actor);
  return dto?.phase === 'confirm' || dto?.phase === 'result';
}
export function hasWorldSurvivalStoneConfirm(runtime, actor) {
  return peekWorldSurvivalStoneInteraction(runtime, actor)?.phase === 'confirm';
}

/** Hydration preparation needs a stash gate before host/actor domains exist.
 * This inert proof cannot advance a wave or grant an execution capability. */
export function prepareRestoredWorldSurvivalStoneStash(runtime, data) {
  requireValue(
    validateHostSurvivalShape(data) && !runtime.disposed && !runtime.state.network?.联机模式,
    'restored stash data is invalid',
    'CHECKPOINT_SURVIVAL_STATE',
  );
  if (!data.arena) {
    restoredStashes.delete(runtime);
    compoundJournals.delete(runtime.state.game);
    return false;
  }
  const state = runtime.state,
    world = state.world,
    game = state.game,
    dungeon = world.地牢,
    backups = game.生存挑战备份单元格,
    extraBackups = getWorldSurvivalCompoundBackups(game),
    arena = data.arena,
    savedExtraBackups = arena.extraBackups ?? [],
    stashed = new Set();
  requireValue(
    game.生存挑战激活 === true &&
      world.当前层数 === arena.floor &&
      Array.isArray(backups) &&
      backups.length === arena.backups.length &&
      extraBackups.length === savedExtraBackups.length,
    'hydrated stash has no complete backup graph',
  );
  const allBackups = [...backups, ...extraBackups],
    allSavedBackups = [...arena.backups, ...savedExtraBackups];
  for (let index = 0; index < allBackups.length; index++) {
    const backup = allBackups[index],
      saved = allSavedBackups[index],
      cell = dungeon[saved.y]?.[saved.x];
    requireValue(
      backup?.x === saved.x &&
        backup.y === saved.y &&
        cell &&
        cell.关联物品 === null &&
        cell.关联怪物 === null &&
        cell.类型 === runtime.data.单元格类型.墙壁,
      'hydrated stash was incorrectly reattached to the sealed grid',
    );
    stashed.add(cell);
    if (backup.关联物品) stashed.add(backup.关联物品);
    if (backup.关联怪物) stashed.add(backup.关联怪物);
    if (saved.doorId !== null) {
      const door = [...world.门实例列表.values()].find((value) => String(value.唯一标识) === saved.doorId);
      requireValue(door, 'hydrated stash door source is missing');
      stashed.add(door);
      for (const row of dungeon)
        for (const doorCell of row)
          if (doorCell.标识 === door.唯一标识) {
            stashed.add(doorCell);
            const pair = doorCell.配对单元格位置;
            if (pair) stashed.add(dungeon[pair.y]?.[pair.x]);
          }
    }
  }
  const current = () =>
    !runtime.disposed &&
    runtime.state === state &&
    state.world === world &&
    state.game === game &&
    world.地牢 === dungeon &&
    world.当前层数 === arena.floor &&
    game.生存挑战激活 === true &&
    game.生存挑战备份单元格 === backups &&
    compoundJournals.get(game) === extraBackups;
  restoredStashes.set(runtime, { current, stashed });
  return true;
}

function checkpointRecord(record) {
  const remainingMs = record.phase === 'confirm' ? record.expiresAt - Date.now() : 0;
  return {
    actorId: record.actorId,
    sessionId: record.sessionId,
    stepRevision: record.stepRevision,
    phase: record.phase,
    stoneId: record.stoneId,
    floor: record.floor,
    x: record.x,
    y: record.y,
    roomId: record.roomId,
    origin: { ...record.origin },
    locked: record.locked,
    wave: record.wave,
    accepted: record.accepted,
    reason: record.reason,
    rewardSettled: record.rewardSettled,
    remainingMs,
  };
}
function checkpointBackup(record, entry, version = 2) {
  const backup = entry.backup,
    item = backup.关联物品,
    monster = backup.关联怪物;
  const itemId = item && entry.itemValue === null ? symbolId(own(item, '唯一标识')) : null;
  const group = entry.compound ?? record.binding.arena?.compoundMembers.get(monster),
    ref =
      monster == null
        ? { monsterIndex: null, giantPart: null }
        : group
          ? survivalCompoundMemberRef(record.runtime, group, monster)
          : { monsterIndex: record.world.所有怪物.indexOf(monster), giantPart: null },
    monsterIndex = ref.monsterIndex;
  requireValue(
    (item == null || entry.itemValue !== null || itemId) &&
      (monster == null || ref.giantPart !== null || (monsterIndex !== null && monsterIndex >= 0)),
    'snapshot lost an actual hidden native root',
    'CHECKPOINT_SURVIVAL_STATE',
  );
  if (entry.itemValue)
    requireValue(
      dataFingerprint(stairValue(record, item, backup, entry.x, entry.y, entry.coveredType)) ===
        dataFingerprint(entry.itemValue),
      'hidden stair data changed',
      'CHECKPOINT_SURVIVAL_STATE',
    );
  return {
    x: entry.x,
    y: entry.y,
    类型: backup.类型 ?? null,
    背景类型: backup.背景类型,
    墙壁: { ...backup.墙壁 },
    itemId,
    itemValue: entry.itemValue ? { ...entry.itemValue } : null,
    monsterIndex,
    ...(version === 2 ? { giantPart: ref.giantPart } : {}),
    颜色索引: backup.颜色索引,
    标识: backup.标识 == null ? null : symbolId(backup.标识),
    doorId: entry.doorId,
  };
}

/** A failed snapshot does not sweep, finish, unlock, settle rewards or draw RNG. */
export function snapshotWorldSurvivalStone(runtime) {
  const binding = authorities.get(runtime),
    sources = new Set(),
    locks = new Map();
  if (
    !binding &&
    !nativeRuntimes.has(runtime) &&
    !runtime.nativeHost &&
    !runtime.disposed &&
    !scopes.has(runtime)
  ) {
    const game = runtime.state.game,
      world = runtime.state.world;
    requireValue(
      game.生存挑战激活 === false &&
        Array.isArray(game.生存挑战备份单元格) &&
        game.生存挑战备份单元格.length === 0 &&
        Array.isArray(world.房间列表) &&
        world.房间列表.every((room) => !room.isSurvivalChallenge),
      'unregistered legacy host has active or busy survival state',
      'CHECKPOINT_SURVIVAL_STATE',
    );
    return {
      data: { version: 2, sequence: sequences.get(runtime) ?? 0, records: [], closed: [], arena: null },
      sources: Object.freeze([]),
      locks,
      backupItems: Object.freeze([]),
      backupMonsters: Object.freeze([]),
    };
  }
  requireValue(
    live(binding) && !binding.busy && !scopes.has(runtime),
    'snapshot requires a stable native host',
    'CHECKPOINT_SURVIVAL_STATE',
  );
  const records = [];
  for (const record of binding.records.values()) {
    requireValue(
      !record.busy && graphCurrent(record),
      'snapshot cursor has an expired graph',
      'CHECKPOINT_SURVIVAL_STATE',
    );
    if (record.phase !== 'result') {
      requireValue(
        record.attributes.当前生命值 > 0,
        'unsettled owner death cannot be checkpointed',
        'CHECKPOINT_SURVIVAL_STATE',
      );
      sources.add(record.stone);
    }
    if (record.phase === 'confirm') locks.set(record.actorId, 'survival');
    records.push(checkpointRecord(record));
  }
  const arena = binding.arena,
    backupItems = [],
    backupMonsters = [];
  let arenaData = null;
  if (arena) {
    requireValue(
      arenaCurrent(arena),
      'snapshot arena is not its original sealed graph',
      'CHECKPOINT_SURVIVAL_STATE',
    );
    const record = arena.record;
    for (const root of arena.roots) {
      if (root.item) {
        backupItems.push(root.entity);
        sources.add(root.entity);
      } else if (record.world.所有怪物.includes(root.entity)) backupMonsters.push(root.entity);
    }
    arenaData = {
      actorId: record.actorId,
      sessionId: record.sessionId,
      stoneId: record.stoneId,
      floor: record.floor,
      x: record.x,
      y: record.y,
      roomId: record.roomId,
      wave: record.wave,
      backups: arena.entries.map((entry) => checkpointBackup(record, entry)),
      compounds: arena.compounds.map((group) => snapshotSurvivalCompound(runtime, group)),
      extraBackups: arena.extraEntries.map((entry) => checkpointBackup(record, entry)),
    };
  }
  requireValue(
    runtime.state.game.生存挑战激活 === !!arena &&
      (arena || runtime.state.game.生存挑战备份单元格.length === 0) &&
      runtime.state.world.房间列表.every(
        (room) => (room.isSurvivalChallenge === true) === (arena?.record.room === room),
      ),
    'shared active/room/backup flags have no unique owner',
    'CHECKPOINT_SURVIVAL_STATE',
  );
  const data = cloneHostData(
    {
      version: 2,
      sequence: binding.sequence,
      records,
      closed: [...binding.closed].map(([actorId, history]) => ({
        actorId,
        records: [...history.values()].map((entry) => ({ ...entry })),
      })),
      arena: arenaData,
    },
    limits,
  );
  requireValue(
    validateHostSurvivalShape(data),
    'snapshot did not produce the strict survival2 graph',
    'CHECKPOINT_SURVIVAL_STATE',
  );
  return {
    data,
    sources: Object.freeze([...sources]),
    locks,
    backupItems: Object.freeze(backupItems),
    backupMonsters: Object.freeze(backupMonsters),
  };
}

function resultRecord(runtime, binding, actor, saved) {
  return {
    ...saved,
    runtime,
    binding,
    actor,
    actorId: actor.id,
    title: '挑战石碑',
    attributes: actor.attributes,
    busy: false,
    callback: null,
    expiresAt: 0,
    origin: { ...saved.origin },
    locked: false,
  };
}
function restoreRecordCurrent(record) {
  const { runtime, actor } = record;
  if (!live(record.binding) || !member(runtime, actor) || actor.id !== record.actorId) return false;
  if (record.phase === 'result') return true;
  if (
    !worldCurrent(record) ||
    !rulesCurrent(record) ||
    !sourceCurrent(record) ||
    actor.attributes !== record.attributes ||
    actor.position !== record.position ||
    !nativeMap(actor.inventory) ||
    !nativeMap(actor.equipment) ||
    itemDomainsFor(runtime, actor) !== record.domains ||
    !(actor.attributes.当前生命值 > 0)
  )
    return false;
  if (record.phase === 'confirm')
    return (
      actor.position.x === record.origin.x &&
      actor.position.y === record.origin.y &&
      actor.attributes.允许移动 === 1 &&
      record.locked &&
      record.game.生存挑战激活 === false &&
      Map.prototype.get.call(record.data, '已激活') === false &&
      Date.now() < record.expiresAt
    );
  return (
    Map.prototype.get.call(record.data, '已激活') === true &&
    Map.prototype.get.call(record.data, '当前波数') === record.wave &&
    record.room.isSurvivalChallenge === true &&
    record.room.survivalWave === record.wave &&
    record.game.生存挑战激活 === true
  );
}

/** Prepare only references/metadata in an unpublished candidate. No original
 * source method, confirmation, constructor, RNG, start, wave or reward runs. */
export function prepareWorldSurvivalStoneRestore(runtime, host, input, { actors, items } = {}) {
  const binding = authorities.get(runtime);
  requireValue(
    live(binding) &&
      binding.host === host &&
      !restored.has(host) &&
      binding.records.size === 0 &&
      binding.arena === null &&
      binding.busy === 0 &&
      actors instanceof Map &&
      items instanceof Map &&
      validateHostSurvivalShape(input),
    'restore requires a fresh validated native host',
    'CHECKPOINT_SURVIVAL_STATE',
  );
  const data = cloneHostData(input, limits),
    records = [],
    current = runtime.state,
    directory = runtime.players;
  let arena = null;
  for (const saved of data.records) {
    const actor = requireValue(actors.get(saved.actorId), 'restored owner body is missing');
    requireValue(member(runtime, actor), 'restored owner is not a registered native body');
    let record;
    if (saved.phase === 'result') record = resultRecord(runtime, binding, actor, saved);
    else {
      const stone = requireValue(items.get(saved.stoneId), 'restored native source is missing');
      requireValue(
        isNativeSurvivalStone(runtime, stone) && symbolId(own(stone, '唯一标识')) === saved.stoneId,
        'restored source is not the exact native monument',
      );
      record = createRecord(runtime, binding, actor, stone, saved);
      validateCatalogs(record);
      requireValue(restoreRecordCurrent(record), 'restored source/owner graph changed');
      if (saved.phase === 'confirm')
        record.callback = () => Reflect.apply(binding.table.methods.开始生存挑战, stone, []);
      if (saved.phase === 'active') {
        record.backups = runtime.state.game.生存挑战备份单元格;
        arena = preflightArena(record, record.backups, getWorldSurvivalCompoundBackups(record.game));
        arena.allEntries.forEach(pinBackup);
        requireValue(
          arenaCurrent(arena),
          'restored native arena graph differs from its sealed ring',
          'CHECKPOINT_SURVIVAL_ARENA',
        );
        requireValue(data.arena, 'restored arena metadata is missing', 'CHECKPOINT_SURVIVAL_ARENA');
        for (const [index, entry] of arena.entries.entries()) {
          const actual = checkpointBackup(record, entry, data.version),
            expected = data.arena.backups[index];
          const changed = Object.keys(actual).filter(
            (key) => hostStateKey(actual[key]) !== hostStateKey(expected?.[key]),
          );
          requireValue(
            changed.length === 0,
            `restored ring backup (${entry.x},${entry.y}) differs in ${changed.join(',')}`,
            'CHECKPOINT_SURVIVAL_BACKUP',
          );
        }
        if (data.version === 2) {
          requireValue(
            hostStateKey(arena.compounds.map((group) => snapshotSurvivalCompound(runtime, group))) ===
              hostStateKey(data.arena.compounds),
            'restored compound closure/state differs',
            'CHECKPOINT_SURVIVAL_COMPOUNDS',
          );
          requireValue(
            hostStateKey(arena.extraEntries.map((entry) => checkpointBackup(record, entry))) ===
              hostStateKey(data.arena.extraBackups),
            'restored compound reservation differs',
            'CHECKPOINT_SURVIVAL_COMPOUNDS',
          );
        }
      }
    }
    records.push(record);
  }
  requireValue(
    runtime.state.game.生存挑战激活 === !!arena &&
      (arena || runtime.state.game.生存挑战备份单元格.length === 0),
    'restore lost its active arena root',
  );
  const token = Object.freeze({ version: 1 });
  prepared.set(token, {
    runtime,
    host,
    binding,
    state: current,
    world: current.world,
    dungeon: current.world.地牢,
    directory,
    records,
    arena,
    data,
  });
  return token;
}

/** Install the saved cursor and the saved arena once. This never replays any
 * consent, constructor/preview, start, wave, RNG, restore-area or reward leaf. */
export function restoreWorldSurvivalStone(runtime, host, token) {
  const plan = prepared.get(token),
    binding = authorities.get(runtime);
  requireValue(
    plan &&
      plan.runtime === runtime &&
      plan.host === host &&
      plan.binding === binding &&
      live(binding) &&
      !restored.has(host) &&
      runtime.state === plan.state &&
      runtime.state.world === plan.world &&
      plan.world.地牢 === plan.dungeon &&
      runtime.players === plan.directory &&
      binding.records.size === 0 &&
      binding.arena === null &&
      binding.busy === 0 &&
      plan.records.every(restoreRecordCurrent) &&
      (!plan.arena || arenaCurrent(plan.arena)),
    'prepared survival restore graph changed',
    'CHECKPOINT_SURVIVAL_STATE',
  );
  const closed = new Map(
    plan.data.closed.map((owner) => [
      owner.actorId,
      new Map(owner.records.map((receipt) => [receipt.sessionId, { ...receipt }])),
    ]),
  );
  for (const record of plan.records) binding.records.set(record.actorId, record);
  binding.closed = closed;
  binding.sequence = plan.data.sequence;
  sequences.set(runtime, binding.sequence);
  if (plan.arena) installStash(plan.arena.record, plan.arena);
  restoredStashes.delete(runtime);
  prepared.delete(token);
  restored.add(host);
  return true;
}
