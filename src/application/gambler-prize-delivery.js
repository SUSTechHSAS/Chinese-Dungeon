import { cloneHostData, hostStateKey } from '../features/network/host-state-data.js';
import { getItemOwner } from '../features/items/ownership.js';
import { canStep } from '../core/floor-model.js';
import { buildLocalFloorModel } from './floor-model.js';
import { playerBodies } from './actor-rules.js';
import { isWorldActorPresent, isWorldActorPetPresent } from './world-actor-presence.js';
import { serializeItemForRuntime } from './item-serialization.js';
import { createNetworkStateCodec } from './network-state-codec.js';
import { withNetworkConstructionState } from './network-construction.js';
import { restorePetEquipmentReferences } from '../persistence/pets.js';
import { initializeSeededRandom } from '../features/game/seeded-random-rule.js';
import { TypeRegistry } from '../core/type-registry.js';

// This is ordinary, persisted native NPC data, not a client-supplied giveItem
// command. Only an already-paid native draw writes the envelope below. Its
// original item codec preserves identity, generated material/data and remainder.
export const PAID_GAMBLER_PRIZE_KEY = '待领奖品';
const limits = Object.freeze({ maxNodes: 4096, maxDepth: 16, maxBytes: 65536 });
const nativeTables = new WeakMap(),
  cachedPrizes = new WeakMap();
const own = (object, key) => {
  const field = object && Object.getOwnPropertyDescriptor(object, key);
  return field && Object.hasOwn(field, 'value') ? field.value : undefined;
};
const registryEntries = own(TypeRegistry.prototype, 'entries'),
  registryResolve = own(TypeRegistry.prototype, 'resolve');
const identifier = (value) => typeof value === 'string' && value.length > 0 && value.length <= 256;
const itemId = (value) => identifier(value) && value.startsWith('Symbol(') && value.endsWith(')');
const shape = (value, keys) =>
  value !== null &&
  typeof value === 'object' &&
  !Array.isArray(value) &&
  Object.keys(value).length === keys.length &&
  keys.every((key) => Object.hasOwn(value, key));
function refuse(reason) {
  throw Object.assign(new TypeError('Paid gambler prize refused: ' + reason), {
    code: 'PAID_PRIZE_UNPROVEN',
  });
}
function nativeRegistry(runtime) {
  const registry = own(runtime, 'registry'),
    constructors = own(registry, 'constructors');
  const unchanged = (key, method) => {
    const field = registry && Object.getOwnPropertyDescriptor(registry, key);
    return (
      own(TypeRegistry.prototype, key) === method &&
      (!field || (Object.hasOwn(field, 'value') && field.value === method))
    );
  };
  if (
    !registry ||
    Object.getPrototypeOf(registry) !== TypeRegistry.prototype ||
    !constructors ||
    !unchanged('entries', registryEntries) ||
    !unchanged('resolve', registryResolve)
  )
    refuse('native type registry changed');
  // constructors is the original get-only Proxy facade and has no own class
  // properties. The intrinsic private-Map reader supplies registered IDs only,
  // never TypeRegistry.resolve's window fallback or a caller-provided lookup.
  const entries = Reflect.apply(registryEntries, registry, []);
  if (entries.length > 2048) refuse('native registry capacity');
  return { registry, constructors, entries: new Map(entries) };
}
function tableFor(runtime) {
  let table = nativeTables.get(runtime);
  if (table) return table;
  const registered = nativeRegistry(runtime),
    types = runtime.types,
    Item = own(types, '物品'),
    prototype = own(Item, 'prototype'),
    entries = new Map();
  if (typeof Item !== 'function' || !prototype) refuse('native item registry');
  for (const [name, field] of Object.entries(Object.getOwnPropertyDescriptors(types))) {
    const Type = field.value,
      candidate = own(Type, 'prototype');
    if (
      typeof Type === 'function' &&
      candidate &&
      (candidate === prototype || Object.prototype.isPrototypeOf.call(prototype, candidate)) &&
      registered.entries.get(name) === Type
    )
      entries.set(name, { Type, prototype: candidate, parent: Object.getPrototypeOf(candidate) });
  }
  table = {
    types,
    Item,
    prototype,
    registry: registered.registry,
    constructors: registered.constructors,
    entries,
  };
  nativeTables.set(runtime, table);
  return table;
}
function nativeEntry(runtime, name) {
  const table = tableFor(runtime),
    registered = nativeRegistry(runtime),
    entry = table.entries.get(name);
  if (
    !entry ||
    runtime.types !== table.types ||
    own(runtime.types, '物品') !== table.Item ||
    own(table.Item, 'prototype') !== table.prototype ||
    registered.registry !== table.registry ||
    registered.constructors !== table.constructors ||
    registered.entries.get(name) !== entry.Type ||
    own(runtime.types, name) !== entry.Type ||
    own(entry.Type, 'prototype') !== entry.prototype ||
    Object.getPrototypeOf(entry.prototype) !== entry.parent
  )
    refuse('unregistered item class');
  return entry;
}
function nativeData(runtime, npc) {
  const type = nativeEntry(runtime, '赌徒');
  const data = own(npc, '自定义数据'),
    methods = ['get', 'set', 'delete'].every((key) => {
      const field = data && Object.getOwnPropertyDescriptor(data, key);
      return !field || (Object.hasOwn(field, 'value') && field.value === Map.prototype[key]);
    });
  if (
    Object.getPrototypeOf(npc ?? {}) !== type.prototype ||
    own(npc, '类型') !== 'NPC' ||
    own(npc, '能否拾起') !== false ||
    own(npc, '是否正常物品') !== false ||
    !data ||
    Object.getPrototypeOf(data) !== Map.prototype ||
    !methods ||
    own(npc, '唯一标识') == null
  )
    refuse('native NPC source');
  return data;
}
function validateItemRecord(runtime, record) {
  if (!shape(record, ['类名', '唯一标识符串', '配置']) || !itemId(record.唯一标识符串))
    refuse('item record identity');
  const entry = nativeEntry(runtime, record.类名),
    config = record.配置;
  if (
    !config ||
    typeof config !== 'object' ||
    Array.isArray(config) ||
    config.是否正常物品 !== true ||
    config.能否拾起 !== true ||
    ['地形', 'NPC', '陷阱', '楼梯'].includes(config.类型) ||
    !Number.isSafeInteger(config.数量) ||
    config.数量 < 0 ||
    !Number.isSafeInteger(config.最大堆叠数量) ||
    config.最大堆叠数量 < 1 ||
    typeof config.名称 !== 'string' ||
    typeof config.图标 !== 'string' ||
    typeof config.强化 !== 'boolean' ||
    config.已装备 !== false ||
    config.装备槽位 !== null ||
    config.x !== null ||
    config.y !== null ||
    !config.数据 ||
    typeof config.数据 !== 'object' ||
    Array.isArray(config.数据)
  )
    refuse('unplaced collectible item configuration');
  return entry;
}

/** Read only the exact current NPC's bounded envelope; never construct on a peek. */
export function readPendingGamblerPrize(runtime, npc) {
  const value = Map.prototype.get.call(nativeData(runtime, npc), PAID_GAMBLER_PRIZE_KEY);
  if (value === undefined) return null;
  const record = cloneHostData(value, limits);
  if (
    !shape(record, ['version', 'kind', 'actorId', 'npcId', 'paidFee', 'item']) ||
    record.version !== 1 ||
    record.kind !== 'gamblerPaidPrize' ||
    !identifier(record.actorId) ||
    record.npcId !== String(own(npc, '唯一标识')) ||
    !Number.isSafeInteger(record.paidFee) ||
    record.paidFee <= 0 ||
    Map.prototype.get.call(nativeData(runtime, npc), '抽奖费用') !== record.paidFee
  )
    refuse('paid native source receipt');
  validateItemRecord(runtime, record.item);
  return record;
}

export function pendingGamblerPrizeStatus(runtime, actor, npc) {
  const record = readPendingGamblerPrize(runtime, npc);
  return record === null ? 'none' : record.actorId === actor.id ? 'self' : 'other';
}

function serializePrize(runtime, item) {
  const record = cloneHostData(serializeItemForRuntime(runtime, item), {
    ...limits,
    omitUndefined: true,
  });
  const entry = validateItemRecord(runtime, record);
  if (
    Object.getPrototypeOf(item) !== entry.prototype ||
    String(own(item, '唯一标识')) !== record.唯一标识符串
  )
    refuse('actual native prize identity');
  return record;
}
function cacheFor(runtime) {
  let cache = cachedPrizes.get(runtime);
  if (!cache) cachedPrizes.set(runtime, (cache = new WeakMap()));
  return cache;
}

/** Retain before collecting and again after a partial stack rejection. write is a
 * host graph-checked Map mutation, never a reward/config supplied by a socket. */
export function retainPaidGamblerPrize(runtime, actor, npc, item, fee, write) {
  if (typeof write !== 'function' || !identifier(actor.id)) refuse('native retention port');
  const previous = readPendingGamblerPrize(runtime, npc),
    serialized = serializePrize(runtime, item);
  if (
    getItemOwner(item) != null ||
    !Number.isSafeInteger(fee) ||
    fee <= 0 ||
    Map.prototype.get.call(nativeData(runtime, npc), '抽奖费用') !== fee ||
    (previous &&
      (previous.actorId !== actor.id ||
        previous.paidFee !== fee ||
        previous.item.唯一标识符串 !== serialized.唯一标识符串 ||
        previous.item.类名 !== serialized.类名)) ||
    playerBodies(runtime).some((body) => body.inventory.get(own(item, '唯一标识')) === item)
  )
    refuse('prize already belongs to another delivery');
  const record = cloneHostData(
    {
      version: 1,
      kind: 'gamblerPaidPrize',
      actorId: actor.id,
      npcId: String(own(npc, '唯一标识')),
      paidFee: fee,
      item: serialized,
    },
    limits,
  );
  write(previous, record);
  cacheFor(runtime).set(npc, { key: hostStateKey(record), item });
  return record;
}

/** Cold restores use the original item codec against detached construction
 * domains. Constructor draws never advance the live game PRNG or reroll config. */
export function restorePendingGamblerPrize(runtime, actor, npc) {
  const record = readPendingGamblerPrize(runtime, npc);
  if (!record) return null;
  if (record.actorId !== actor.id) refuse('another payer owns this retained prize');
  const key = hostStateKey(record),
    cache = cacheFor(runtime),
    previous = cache.get(npc);
  if (previous?.key === key) {
    if (
      getItemOwner(previous.item) != null ||
      hostStateKey(serializePrize(runtime, previous.item)) !== hostStateKey(record.item)
    )
      refuse('retained native instance changed');
    return previous.item;
  }
  const current = runtime.state,
    state = {
      ...current,
      player: { ...current.player, 玩家背包: new Map(), 玩家装备: new Map() },
      game: { ...current.game },
      world: {
        ...current.world,
        地牢: [],
        所有地牢层: new Map(),
        所有怪物: [],
        所有计时器: [],
        所有传送门: [],
        怪物状态表: new WeakMap(),
        怪物动画状态: new WeakMap(),
      },
    };
  // Use a detached instance of the original generator, not a fixed value: native
  // master-enchantment constructors may require three distinct random indices.
  initializeSeededRandom(
    () => state.game,
    'retained-paid-prize',
    () => 0,
  );
  const item = withNetworkConstructionState(runtime, state, () => {
    const codec = createNetworkStateCodec(runtime, actor, state),
      restored = codec.decodeItem(record.item);
    restorePetEquipmentReferences(codec.instances, runtime.types, { restoreItem: codec.decodeItem });
    return restored;
  });
  // Codec-only constructor suppression is not part of the prize configuration.
  item.玩家放置 = record.item.配置.玩家放置;
  // Changing the user's display mode must not make an already-paid prize fail
  // its cold continuation. Inventory presentation remaps this original glyph;
  // the sealed prize itself keeps the configuration generated by its one draw.
  item.图标 = record.item.配置.图标;
  if (getItemOwner(item) != null || hostStateKey(serializePrize(runtime, item)) !== hostStateKey(record.item))
    refuse('cold codec changed the already-generated prize');
  cache.set(npc, { key, item });
  return item;
}

/** Observe the original selected stack predicates, never call compatibility a
 * second time. Fresh direct grants have no floor pickup receipt, and the native
 * full-merge branch leaves incoming.quantity unchanged even after delivery. */
export function collectPaidGamblerPrize(runtime, actor, item, collect, check = () => {}) {
  check();
  const inventory = actor.inventory,
    initial = own(item, '堆叠数量'),
    id = own(item, '唯一标识'),
    selected = new Map(),
    installed = [];
  if (
    typeof collect !== 'function' ||
    Object.getPrototypeOf(inventory) !== Map.prototype ||
    inventory.size > 4096 ||
    !Number.isSafeInteger(initial) ||
    initial < 0
  )
    refuse('native collection receipt');
  let active = true,
    result,
    failure;
  const methodFor = (candidate) => {
    for (let current = candidate, depth = 0; current && depth < 16; depth++) {
      const field = Object.getOwnPropertyDescriptor(current, '可堆叠于');
      if (field) return Object.hasOwn(field, 'value') ? field.value : undefined;
      current = Object.getPrototypeOf(current);
    }
    return undefined;
  };
  try {
    for (const [key, candidate] of Map.prototype.entries.call(inventory)) {
      const prototype = Object.getPrototypeOf(candidate),
        constructor = own(prototype, 'constructor'),
        entry = nativeEntry(runtime, own(constructor, 'name')),
        descriptor = Object.getOwnPropertyDescriptor(candidate, '可堆叠于'),
        method = methodFor(candidate);
      if (
        prototype !== entry.prototype ||
        own(candidate, '唯一标识') !== key ||
        typeof method !== 'function' ||
        (descriptor && !descriptor.configurable) ||
        (!descriptor && !Object.isExtensible(candidate))
      )
        refuse('native stack predicate cannot be observed');
      function observedStack(...args) {
        const before = own(candidate, '堆叠数量'),
          data = own(candidate, '自定义数据'),
          accepted = Reflect.apply(method, this, args);
        if (
          active &&
          this === candidate &&
          args[0] === item &&
          accepted === true &&
          !selected.has(candidate)
        ) {
          check();
          if (
            actor.inventory !== inventory ||
            Map.prototype.get.call(inventory, key) !== candidate ||
            !Number.isSafeInteger(before) ||
            before < 0 ||
            Object.getPrototypeOf(candidate) !== entry.prototype ||
            own(candidate, '唯一标识') !== key
          )
            refuse('selected native stack changed');
          selected.set(candidate, { entry, id: key, before, data });
        }
        return accepted;
      }
      Object.defineProperty(candidate, '可堆叠于', {
        value: observedStack,
        configurable: true,
        writable: true,
        enumerable: descriptor?.enumerable ?? false,
      });
      installed.push({ candidate, descriptor, observedStack });
    }
    check();
    try {
      result = collect();
    } catch (error) {
      failure = error;
    }
  } finally {
    active = false;
    for (const { candidate, descriptor, observedStack } of installed) {
      if (own(candidate, '可堆叠于') !== observedStack)
        refuse('temporary native stack observer was replaced');
      if (descriptor) Object.defineProperty(candidate, '可堆叠于', descriptor);
      else delete candidate.可堆叠于;
    }
  }
  check();
  if (actor.inventory !== inventory || own(item, '唯一标识') !== id)
    refuse('collection changed its native item/inventory root');
  let received = 0;
  for (const [candidate, before] of selected) {
    const count = own(candidate, '堆叠数量'),
      maximum = own(candidate, '最大堆叠数量');
    if (
      Map.prototype.get.call(inventory, before.id) !== candidate ||
      Object.getPrototypeOf(candidate) !== before.entry.prototype ||
      own(candidate, '唯一标识') !== before.id ||
      own(candidate, '自定义数据') !== before.data ||
      !Number.isSafeInteger(count) ||
      count < before.before ||
      !Number.isSafeInteger(maximum) ||
      maximum < 1 ||
      (count > maximum && count !== before.before)
    )
      refuse('selected stack has no conservative native quantity receipt');
    received += count - before.before;
  }
  const carried = Map.prototype.get.call(inventory, id) === item,
    remainder = own(item, '堆叠数量');
  if (!Number.isSafeInteger(remainder) || remainder < 0) refuse('native prize remainder');
  if (carried) received += remainder;
  if (!Number.isSafeInteger(received) || received > initial) refuse('stack delivery exceeds its paid prize');
  const remaining = initial - received;
  if (!carried && remaining > 0 && remainder !== remaining) {
    const field = Object.getOwnPropertyDescriptor(item, '堆叠数量');
    if (!field || !Object.hasOwn(field, 'value') || !field.writable)
      refuse('native remaining prize is not writable');
    Object.defineProperty(item, '堆叠数量', { ...field, value: remaining });
  }
  if (carried || (initial > 0 && received === initial)) {
    if (failure)
      runtime.platform?.console?.warn?.('Gambler prize delivered before presentation failed', failure);
    return true;
  }
  if (failure) throw failure;
  return result;
}

/** The port commits fee+25 and removes this envelope together. The item is already
 * physically delivered; presentation cannot leave it available for a second F. */
export function commitPaidGamblerPrize(runtime, actor, npc, item, commit) {
  const record = readPendingGamblerPrize(runtime, npc);
  if (
    typeof commit !== 'function' ||
    !record ||
    record.actorId !== actor.id ||
    record.item.唯一标识符串 !== String(own(item, '唯一标识')) ||
    Object.getPrototypeOf(item) !== nativeEntry(runtime, record.item.类名).prototype
  )
    refuse('delivery does not belong to this paid receipt');
  const fee = record.paidFee + 25;
  if (!Number.isSafeInteger(fee)) refuse('fee overflow');
  commit(record, fee);
  cacheFor(runtime).delete(npc);
  return true;
}

/** Deterministic, reachable, explored fallbacks. No random retry, no NPC/item
 * overwrite, no lava, and no water-rust draw that shifts later lottery odds. */
export function placeUncollectedGamblerPrize(runtime, actor, item, place, check = () => {}) {
  check();
  const world = runtime.state.world,
    size = world.地牢大小,
    dungeon = world.地牢,
    inside = (x, y) =>
      Number.isSafeInteger(x) && Number.isSafeInteger(y) && x >= 0 && y >= 0 && x < size && y < size;
  if (!Number.isSafeInteger(size) || size < 1 || size > 512 || !inside(actor.position.x, actor.position.y))
    return false;
  const model = buildLocalFloorModel(runtime),
    switches = { redBlue: world.红蓝开关状态, greenPurple: world.绿紫开关状态 },
    seen = new Uint8Array(size * size),
    queue = new Uint32Array(size * size),
    occupied = new Set(),
    water = runtime.data.环境类型.水,
    lava = runtime.data.环境类型.岩浆,
    rusts = item.材质 === runtime.data.材质.铁质 && !item.自定义数据.get('不可破坏'),
    known = (x, y) => {
      const room = world.房间地图[y]?.[x];
      return room === -1 || room === 0 || actor.visitedRooms.has(room);
    };
  for (const body of playerBodies(runtime)) {
    if (body !== actor && isWorldActorPresent(runtime, body) && inside(body.position.x, body.position.y))
      occupied.add(body.position.y * size + body.position.x);
    for (const pet of body.activePets)
      if (isWorldActorPetPresent(runtime, body, pet)) occupied.add(pet.y * size + pet.x);
  }
  check();
  let length = 1;
  queue[0] = actor.position.y * size + actor.position.x;
  seen[queue[0]] = 1;
  for (let head = 0; head < length; head++) {
    const index = queue[head],
      x = index % size,
      y = Math.floor(index / size),
      cell = dungeon[y]?.[x];
    if ((head & 255) === 0) check();
    if (
      cell &&
      !model.blocked[index] &&
      known(x, y) &&
      !cell.关联物品 &&
      cell.环境 !== lava &&
      !(rusts && cell.环境 === water) &&
      !occupied.has(index) &&
      runtime.rules.placement.位置是否可用.call(undefined, x, y, false)
    ) {
      let result, failure;
      check();
      try {
        result = place(item, x, y);
      } catch (error) {
        failure = error;
      }
      check();
      // A presentation failure/false after insertion is not permission to
      // duplicate an already placed native item in the pending NPC record.
      if (cell.关联物品 === item && item.x === x && item.y === y) return true;
      if (failure) throw failure;
      if (result === true) refuse('placement returned true without its exact item');
    }
    for (const [dx, dy] of [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      const nx = x + dx,
        ny = y + dy,
        next = ny * size + nx;
      if (!inside(nx, ny) || seen[next] || !known(nx, ny) || !canStep(model, switches, x, y, nx, ny))
        continue;
      seen[next] = 1;
      queue[length++] = next;
    }
  }
  return false;
}
