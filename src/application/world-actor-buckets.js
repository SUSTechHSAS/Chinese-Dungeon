import { ActorDirectory } from '../core/player-directory.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor, itemDomainsFor, playerBodies } from './actor-rules.js';
import {
  assertItemOwner,
  bindItemContext,
  getItemOwner,
  hasItemContextDomains,
  releaseItemContext,
} from '../features/items/ownership.js';
import { getLocalItemLifecycleDomain } from './item-lifecycle.js';
import { collectActorInventoryItem, destroyActorInventoryItem } from './player-items.js';
import { getWorldActorNavigation } from './world-actor-targeting.js';
import { getReachableCells } from '../features/world/pathfinding.js';
import { getItemPlacementPorts } from './item-placement.js';
import { placeItemInCell } from '../features/world/item-placement.js';
import {
  useEmptyBucket,
  useWaterBucket,
  useMoltenBucket,
  useIceBucket,
  useBloodWaterBucket,
  usePotionBucket,
  updatePotionLiquid,
} from '../features/items/bucket-liquids.js';
import { updateMagma } from '../features/items/magma.js';
import { getWorldActorProjectileContext } from './world-actor-projectiles.js';
import { shouldTickWorldSurvivalSource } from './world-survival-stone.js';
import { isWorldActorPetPresent } from './world-actor-presence.js';

const names = Object.freeze(['空桶', '水桶', '岩浆桶', '冰桶', '血水桶', '药水桶']);
const uses = [
  useEmptyBucket,
  useWaterBucket,
  useMoltenBucket,
  useIceBucket,
  useBloodWaterBucket,
  usePotionBucket,
];
const liquidNames = Object.freeze(['岩浆', '药水液']);
const effects = Object.freeze(['治疗', '腐蚀', '狂暴', '隐身', '抗火', '中毒', '冻结', '失明']);
const states = new WeakMap();
const noop = () => {};
const integer = (value, minimum = 0) => Number.isSafeInteger(value) && value >= minimum;
const refusal = (code) => Object.assign(new TypeError(code), { code });

function nativeMap(map) {
  return (
    map instanceof Map &&
    Object.getPrototypeOf(map) === Map.prototype &&
    !Object.hasOwn(map, 'size') &&
    ['get', 'set', 'has', 'delete', 'clear', 'values', 'entries'].every(
      (name) => map[name] === Map.prototype[name],
    ) &&
    map[Symbol.iterator] === Map.prototype[Symbol.iterator]
  );
}

function stateFor(runtime) {
  let state = states.get(runtime);
  if (!state) {
    state = { alive: true, busy: false, sources: new WeakMap() };
    states.set(runtime, state);
    runtime.onDispose?.(() => {
      state.alive = false;
    });
  }
  return state;
}

function host(runtime) {
  return (
    runtime.players instanceof ActorDirectory && !runtime.state.network?.联机模式 && stateFor(runtime).alive
  );
}

export const isWorldBucketBusy = (runtime) => states.get(runtime)?.busy === true;

/** Also used by the potion-water adapter, so a checkpoint cannot cut through a contact effect. */
export function withWorldBucketExecution(runtime, run) {
  const state = stateFor(runtime);
  if (!host(runtime) || state.busy) return false;
  state.busy = true;
  try {
    return run();
  } finally {
    state.busy = false;
  }
}

/** Recognition is not permission: an altered native instance must never select the local bridge. */
export function nativeBucketKind(runtime, item) {
  return item
    ? (names.find((name) => Object.getPrototypeOf(item) === runtime.types[name]?.prototype) ?? null)
    : null;
}
export const routesNativeBucketUse = (runtime, item) =>
  runtime.players instanceof ActorDirectory &&
  !runtime.state.network?.联机模式 &&
  nativeBucketKind(runtime, item) !== null;

function liquidKind(runtime, item) {
  return item
    ? (liquidNames.find((name) => Object.getPrototypeOf(item) === runtime.types[name]?.prototype) ?? null)
    : null;
}
export const routesNativeBucketLiquid = (runtime, item) =>
  runtime.players instanceof ActorDirectory &&
  !runtime.state.network?.联机模式 &&
  liquidKind(runtime, item) !== null;

export function isNativeBucketPotionData(data) {
  if (!data || Object.getPrototypeOf(data) !== Object.prototype) return false;
  if (
    Reflect.ownKeys(Object.getOwnPropertyDescriptors(data)).some(
      (key) => !Object.hasOwn(Object.getOwnPropertyDescriptor(data, key), 'value'),
    )
  )
    return false;
  return (
    (data.药水效果 == null || effects.includes(data.药水效果)) &&
    (data.药水名称 == null || (typeof data.药水名称 === 'string' && data.药水名称.length <= 128)) &&
    ['药水颜色', '药水图标'].every(
      (key) => data[key] == null || (typeof data[key] === 'string' && data[key].length <= 128),
    ) &&
    (data.药水持续 == null || integer(data.药水持续, 1)) &&
    (data.药水强度 == null || (Number.isFinite(data.药水强度) && data.药水强度 > 0))
  );
}

function validBucket(runtime, item, kind) {
  const base = runtime.types.物品?.prototype,
    data = item.自定义数据;
  if (
    !base ||
    !nativeMap(data) ||
    item.使用 !== runtime.types[kind].prototype.使用 ||
    !['安全销毁', '取消装备', '装备', '当被收集', '可堆叠于'].every((name) => item[name] === base[name]) ||
    !integer(item.堆叠数量, 1) ||
    !integer(item.最大堆叠数量, 1) ||
    item.堆叠数量 > item.最大堆叠数量 ||
    typeof item.强化 !== 'boolean' ||
    typeof item.已装备 !== 'boolean' ||
    typeof item.isActive !== 'boolean' ||
    item.能否拾起 !== true ||
    item.是否正常物品 !== true ||
    item.是否隐藏 ||
    !integer(data.get('耐久'), 1) ||
    !integer(data.get('原耐久'), 1) ||
    data.get('耐久') > data.get('原耐久') ||
    [...data.values()].some((value) => typeof value === 'number' && !Number.isFinite(value))
  )
    return false;
  return (
    kind !== '药水桶' ||
    isNativeBucketPotionData(
      Object.fromEntries(
        ['药水效果', '药水颜色', '药水图标', '药水持续', '药水强度'].map((key) => [key, data.get(key)]),
      ),
    )
  );
}

function bodyFrame(runtime, actor) {
  if (
    !host(runtime) ||
    !actor ||
    !runtime.players.has(actor.id) ||
    runtime.players.require(actor.id) !== actor ||
    (actor === runtime.players.local ? runtime.players.localIsObserver : !isWorldActor(runtime, actor)) ||
    !nativeMap(actor.inventory) ||
    !nativeMap(actor.equipment) ||
    !integer(actor.inventoryCapacity, 1)
  )
    throw refusal('UNSAFE_BUCKET_ACTOR');
  const directory = runtime.players,
    position = actor.position,
    attributes = actor.attributes,
    inventory = actor.inventory,
    equipment = actor.equipment,
    world = runtime.state.world,
    dungeon = world.地牢,
    size = world.地牢大小,
    floor = world.当前层数;
  if (
    !integer(size, 1) ||
    !integer(floor) ||
    !integer(position?.x) ||
    !integer(position?.y) ||
    position.x >= size ||
    position.y >= size ||
    !Array.isArray(dungeon) ||
    !(attributes?.当前生命值 > 0)
  )
    throw refusal('UNSAFE_BUCKET_ACTOR');
  const x = position.x,
    y = position.y;
  const current = () =>
    host(runtime) &&
    runtime.players === directory &&
    directory.has(actor.id) &&
    directory.require(actor.id) === actor &&
    actor.position === position &&
    actor.attributes === attributes &&
    actor.inventory === inventory &&
    actor.equipment === equipment &&
    position.x === x &&
    position.y === y &&
    runtime.state.world === world &&
    world.地牢 === dungeon &&
    world.地牢大小 === size &&
    world.当前层数 === floor;
  const check = () => {
    if (!current()) throw refusal('STALE_BUCKET_SCOPE');
  };
  return { actor, world, dungeon, size, floor, current, check };
}

function inventoryDomain(runtime, actor) {
  return isWorldActor(runtime, actor)
    ? itemDomainsFor(runtime, actor)?.inventory
    : actor === getLocalActor(runtime) && !runtime.players.localIsObserver
      ? getLocalItemLifecycleDomain(runtime).ports
      : null;
}

function bindBucket(runtime, actor, item) {
  assertItemOwner(actor, item);
  const domain = inventoryDomain(runtime, actor);
  if (!domain) throw refusal('UNSAFE_BUCKET_DOMAIN');
  const domains = { inventory: domain };
  if (!getItemOwner(item)) bindItemContext(item, actor, domains);
  else if (!hasItemContextDomains(item, actor, domains)) throw refusal('UNSAFE_BUCKET_DOMAIN');
}

function captureInventory(actor, item) {
  return {
    id: item.唯一标识,
    data: item.自定义数据,
    entries: [...item.自定义数据],
    stack: item.堆叠数量,
    equipped: item.已装备,
    slot: item.装备槽位,
    active: item.isActive,
    inventory: [...actor.inventory],
    equipment: [...actor.equipment],
  };
}

function restoreInventory(frame, item, saved, replacements) {
  if (!frame.current()) return;
  for (const replacement of replacements) releaseItemContext(replacement, frame.actor);
  item.唯一标识 = saved.id;
  item.自定义数据 = saved.data;
  saved.data.clear();
  for (const [key, value] of saved.entries) saved.data.set(key, value);
  Object.assign(item, {
    堆叠数量: saved.stack,
    已装备: saved.equipped,
    装备槽位: saved.slot,
    isActive: saved.active,
  });
  frame.actor.inventory.clear();
  for (const [id, entry] of saved.inventory) frame.actor.inventory.set(id, entry);
  frame.actor.equipment.clear();
  for (const [slot, entry] of saved.equipment) frame.actor.equipment.set(slot, entry);
}

function setTimers(frame, timers) {
  frame.check();
  frame.world.所有计时器 = timers;
  const cached = frame.world.所有地牢层?.get(frame.floor);
  if (cached?.地牢数组 === frame.dungeon) cached.所有计时器 = timers;
}

function captureCells(frame, positions) {
  return positions
    .map(({ x, y }) => frame.dungeon[y]?.[x])
    .filter(Boolean)
    .map((cell) => ({
      cell,
      environment: cell.环境,
      potion: cell.药水数据,
      item: cell.关联物品,
      type: cell.类型,
      color: cell.颜色索引,
    }));
}
function restoreCells(saved) {
  for (const entry of saved)
    Object.assign(entry.cell, {
      环境: entry.environment,
      药水数据: entry.potion,
      关联物品: entry.item,
      类型: entry.type,
      颜色索引: entry.color,
    });
}

function originalAffectedMethods(runtime, kind, cells) {
  const base = runtime.types.物品?.prototype;
  for (const { item, cell } of cells) {
    if (!item) continue;
    const fire = typeof runtime.types.火焰物品 === 'function' && item instanceof runtime.types.火焰物品;
    const magma = typeof runtime.types.岩浆 === 'function' && item instanceof runtime.types.岩浆;
    if (
      kind === '水桶' &&
      fire &&
      (Object.getPrototypeOf(item) !== runtime.types.火焰物品.prototype ||
        item.熄灭 !== runtime.types.火焰物品.prototype.熄灭)
    )
      return false;
    if (kind === '冰桶' && (fire || magma) && item.移除自身 !== base?.移除自身) return false;
    if (fire && ['水桶', '冰桶'].includes(kind)) {
      if (item.x !== cell.x || item.y !== cell.y) return false;
      const context = getWorldActorProjectileContext(runtime, item);
      if (context && (!context.current() || !context.active(item))) return false;
    }
  }
  return true;
}

function worldPorts(runtime, frame, created = []) {
  const obsidianDrafts = new WeakSet();
  const world = {
    get dungeon() {
      frame.check();
      return frame.dungeon;
    },
    get size() {
      frame.check();
      return frame.size;
    },
    get weather() {
      frame.check();
      return frame.world.当前天气效果;
    },
    get timers() {
      frame.check();
      return frame.world.所有计时器;
    },
    set timers(value) {
      setTimers(frame, value);
    },
    snapshotTimers: () => [...frame.world.所有计时器],
    restoreTimers: (timers) => setTimers(frame, [...timers]),
    removeItemAt(x, y, item) {
      frame.check();
      const cell = frame.dungeon[y]?.[x];
      if (cell?.关联物品 !== item) return;
      cell.关联物品 = null;
      if (cell.类型 === runtime.data.单元格类型.物品) cell.类型 = null;
      setTimers(
        frame,
        world.timers.filter((timer) => timer !== item),
      );
    },
    removeNativeItem(x, y, item) {
      // The original ice leaf's object removal is world-only. Do not resolve an unbound
      // source through removePlacedItem's local inventory adapter in an observer host.
      return world.removeItemAt(x, y, item);
    },
    destroyLinkedItem(id) {
      frame.check();
      const ground = frame.dungeon.flatMap((row) => row).filter((cell) => cell.关联物品?.唯一标识 === id);
      if (ground.length !== 1) return;
      const cell = ground[0],
        item = cell.关联物品,
        owner = getItemOwner(item);
      if (!owner || !playerBodies(runtime).includes(owner) || owner.inventory.get(id) !== item) return;
      const directory = runtime.players,
        attributes = owner.attributes,
        position = owner.position,
        inventory = owner.inventory,
        equipment = owner.equipment;
      const ownerCurrent = () =>
        runtime.players === directory &&
        directory.has(owner.id) &&
        directory.require(owner.id) === owner &&
        playerBodies(runtime).includes(owner) &&
        owner.attributes === attributes &&
        owner.position === position &&
        owner.inventory === inventory &&
        owner.equipment === equipment;
      const base = runtime.types.物品?.prototype;
      if (
        !ownerCurrent() ||
        !nativeMap(inventory) ||
        !nativeMap(equipment) ||
        !nativeMap(item.自定义数据) ||
        item.安全销毁 !== base?.安全销毁 ||
        item.取消装备 !== base?.取消装备
      )
        throw refusal('UNSAFE_LINKED_BUCKET_ITEM');
      destroyActorInventoryItem(runtime, owner, id, true);
      frame.check();
      if (!ownerCurrent()) throw refusal('STALE_LINKED_BUCKET_OWNER');
      if (inventory.get(id) !== item && cell.关联物品 === item) {
        // Safe destruction clears the old ID/data. Do not retain that invalid object as ground loot.
        cell.关联物品 = null;
        if (cell.类型 === runtime.data.单元格类型.物品) cell.类型 = null;
        setTimers(
          frame,
          world.timers.filter((timer) => timer !== item),
        );
      }
    },
  };
  const environment = {},
    cellType = {};
  for (const [name, key] of Object.entries({
    magma: '岩浆',
    water: '水',
    potionWater: '药水水域',
    ice: '冰',
    bloodIce: '血冰',
    bloodWater: '血水',
    grass: '草地',
  }))
    environment[name] = runtime.data.环境类型[key];
  for (const [name, key] of Object.entries({
    wall: '墙壁',
    room: '房间',
    corridor: '走廊',
    door: '门',
    lockedDoor: '上锁的门',
    item: '物品',
  }))
    cellType[name] = runtime.data.单元格类型[key];
  const types = {
    emptyBucket: runtime.types.空桶,
    waterBucket: runtime.types.水桶,
    magmaBucket: runtime.types.岩浆桶,
    iceBucket: runtime.types.冰桶,
    bloodWaterBucket: runtime.types.血水桶,
    fireItem: runtime.types.火焰物品,
    obsidian: runtime.types.黑曜石,
  };
  for (const [name, kind] of [
    ['magma', '岩浆'],
    ['potionLiquid', '药水液'],
  ]) {
    types[name] = function (configuration) {
      frame.check();
      const item = new runtime.types[kind](configuration);
      created.push(item);
      return item;
    };
    // The leaf both constructs a source and tests instanceof magma against this port.
    types[name].prototype = runtime.types[kind].prototype;
  }
  types.createObsidian = (configuration) => {
    frame.check();
    const item = new runtime.types.黑曜石(configuration);
    created.push(item);
    obsidianDrafts.add(item);
    return item;
  };
  const placement = getItemPlacementPorts(runtime);
  const ports = {
    ...placement,
    legacyReceiver: undefined,
    world: {
      get dungeonSize() {
        frame.check();
        return frame.size;
      },
      get dungeon() {
        frame.check();
        return frame.dungeon;
      },
      get timers() {
        return world.timers;
      },
      get portals() {
        frame.check();
        return frame.world.所有传送门;
      },
    },
    rules: {
      getPositionAvailable: () => (x, y, _considerPlayer, ignoreMonsters) => {
        frame.check();
        if (!integer(x) || !integer(y) || x >= frame.size || y >= frame.size) return false;
        const cell = frame.dungeon[y]?.[x];
        return (
          cell &&
          [cellType.room, cellType.corridor, cellType.door].includes(cell.背景类型) &&
          !cell.关联物品 &&
          (!cell.关联怪物 || ignoreMonsters) &&
          !playerBodies(runtime).some((body) =>
            body.activePets.some(
              (pet) => isWorldActorPetPresent(runtime, body, pet) && pet.x === x && pet.y === y,
            ),
          )
        );
      },
    },
    presentation: { getDraw: () => noop },
    effects: { getScheduleGridEffects: () => noop },
    notifications: { getAddLog: () => noop },
    random: () => {
      frame.check();
      return frame.world === runtime.state.world ? runtime.state.game.prng() : 0;
    },
  };
  return {
    world,
    data: { environment, cellType },
    types,
    placement: {
      discardUnplaced(item, x, y) {
        frame.check();
        if (!obsidianDrafts.has(item)) throw refusal('UNSAFE_BUCKET_DRAFT');
        if (frame.dungeon[y]?.[x]?.关联物品 === item) return false;
        obsidianDrafts.delete(item);
        setTimers(
          frame,
          world.timers.filter((timer) => timer !== item),
        );
        return true;
      },
      placeItem: (item, x, y) => {
        frame.check();
        return placeItemInCell(ports, item, x, y, cellType.item);
      },
    },
    notifications: { display: noop, addLog: noop },
    effects: { draw: noop },
  };
}

/** Replace an actual backpack entry; no observer inventory or display clone is involved. */
export function useActorBucket(runtime, actor, item) {
  const kind = nativeBucketKind(runtime, item);
  if (!kind) return { used: false, unsupported: true };
  if (isWorldBucketBusy(runtime)) return { used: false, busy: true };
  try {
    const frame = bodyFrame(runtime, actor);
    if (!validBucket(runtime, item, kind) || actor.inventory.get(item.唯一标识) !== item)
      return { used: false, unsupported: true };
    assertItemOwner(actor, item);
    if (
      item.已装备
        ? !integer(item.装备槽位, 1) || actor.equipment.get(item.装备槽位) !== item
        : [...actor.equipment.values()].includes(item)
    )
      return { used: false, unsupported: true };
    const count = [...actor.inventory.values()].filter((entry) => !entry.是否隐藏).length;
    if (count > actor.inventoryCapacity || (item.堆叠数量 > 1 && count >= actor.inventoryCapacity))
      return { used: false };
    bindBucket(runtime, actor, item);
    const saved = captureInventory(actor, item),
      replacements = [],
      created = [];
    const navigation = getWorldActorNavigation(runtime, actor);
    const reachable = (x, y, range) => {
      frame.check();
      return getReachableCells(
        {
          world: { size: frame.size },
          movement: {
            canMove: (...args) => {
              frame.check();
              return navigation.canMove(...args);
            },
          },
        },
        x,
        y,
        range,
      );
    };
    const range =
      kind === '水桶' || kind === '冰桶'
        ? 2 + (item.强化 ? 1 : 0)
        : kind === '空桶'
          ? 1 + (item.强化 ? 1 : 0)
          : kind === '药水桶'
            ? 1
            : 0;
    const cells = captureCells(
      frame,
      range ? reachable(actor.position.x, actor.position.y, range) : [actor.position],
    );
    if (!originalAffectedMethods(runtime, kind, cells)) return { used: false, unsupported: true };
    const timers = [...frame.world.所有计时器];
    return withWorldBucketExecution(runtime, () => {
      const ports = worldPorts(runtime, frame, created);
      ports.pathfinding = { reachable };
      ports.assertActor = (selected) => {
        frame.check();
        if (selected !== actor) throw refusal('FOREIGN_BUCKET_ACTOR');
      };
      ports.inventory = {
        refresh: noop,
        destroy: (selected, id, direct) => {
          frame.check();
          if (selected !== actor || actor.inventory.get(id) !== item) return false;
          const result = destroyActorInventoryItem(runtime, actor, id, direct);
          frame.check();
          return result === true && actor.inventory.get(id) !== item;
        },
        replace: (selected, old, replacement) => {
          frame.check();
          if (
            selected !== actor ||
            old !== item ||
            actor.inventory.get(saved.id) !== item ||
            !nativeBucketKind(runtime, replacement)
          )
            return false;
          replacements.push(replacement);
          bindBucket(runtime, actor, replacement);
          const id = replacement.唯一标识;
          if (item.堆叠数量 > 1) item.堆叠数量--;
          else if (!ports.inventory.destroy(actor, saved.id, true)) return false;
          if (
            collectActorInventoryItem(runtime, actor, replacement, true) !== true ||
            actor.inventory.get(id) !== replacement
          )
            return false;
          frame.check();
          replacement.isActive = saved.active;
          if (saved.equipped) {
            item.已装备 = false;
            item.装备槽位 = null;
            replacement.已装备 = true;
            replacement.装备槽位 = saved.slot;
            actor.equipment.set(saved.slot, replacement);
          }
          return true;
        },
      };
      ports.equipment = { refresh: noop };
      try {
        const used = uses[names.indexOf(kind)](item, actor, ports) === true;
        frame.check();
        // The original last-durability branch intentionally destroys the bucket but returns false.
        const broken =
          kind === '空桶' &&
          saved.entries.find(([key]) => key === '耐久')?.[1] === 1 &&
          actor.inventory.get(saved.id) !== item &&
          replacements.length === 0;
        if (!used && !broken) {
          restoreInventory(frame, item, saved, replacements);
          restoreCells(cells);
          setTimers(frame, timers);
        } else {
          for (const source of created)
            if (liquidKind(runtime, source) && frame.world.所有计时器.includes(source))
              rememberSource(runtime, source, frame);
          // Keep the consumed instance's narrow body context: a stale reference cannot acquire
          // the observer's default equipment adapter after its live inventory ID disappears.
        }
        return { used, ...(broken ? { destroyed: true } : {}) };
      } catch (error) {
        restoreInventory(frame, item, saved, replacements);
        if (frame.current()) {
          restoreCells(cells);
          setTimers(frame, timers);
        }
        throw error;
      }
    });
  } catch (error) {
    return { used: false, unsupported: true, code: error?.code ?? 'UNSAFE_BUCKET_STATE' };
  }
}

function validLiquid(runtime, item, frame) {
  const kind = liquidKind(runtime, item),
    data = item?.自定义数据;
  return (
    kind &&
    typeof item.唯一标识 === 'symbol' &&
    !getItemOwner(item) &&
    !getWorldActorProjectileContext(runtime, item) &&
    item.更新倒计时 === runtime.types[kind].prototype.更新倒计时 &&
    nativeMap(data) &&
    integer(item.x) &&
    integer(item.y) &&
    item.x < frame.size &&
    item.y < frame.size &&
    frame.dungeon[item.y]?.[item.x] &&
    typeof item.强化 === 'boolean' &&
    Array.isArray(frame.world.所有计时器) &&
    frame.world.所有计时器.filter((source) => source === item).length === 1 &&
    ['扩散计数', '最大扩散距离', '当前扩散距离'].every((key) => integer(data.get(key))) &&
    data.get('扩散计数') < Number.MAX_SAFE_INTEGER &&
    integer(data.get('扩散间隔'), 1) &&
    data.get('最大扩散距离') <= frame.size * 2 &&
    data.get('当前扩散距离') <= frame.size * 2 &&
    (kind !== '药水液' ||
      (frame.dungeon[item.y]?.[item.x]?.关联物品 === item && isNativeBucketPotionData(data.get('药水数据'))))
  );
}

function liquidFrame(runtime) {
  if (!host(runtime)) throw refusal('UNSAFE_BUCKET_WORLD');
  const world = runtime.state.world,
    dungeon = world.地牢,
    size = world.地牢大小,
    floor = world.当前层数;
  if (!integer(size, 1) || !integer(floor) || !Array.isArray(dungeon)) throw refusal('UNSAFE_BUCKET_WORLD');
  const current = () =>
    host(runtime) &&
    runtime.state.world === world &&
    world.地牢 === dungeon &&
    world.地牢大小 === size &&
    world.当前层数 === floor;
  const check = () => {
    if (!current()) throw refusal('STALE_BUCKET_SOURCE');
  };
  return { world, dungeon, size, floor, current, check };
}

function rememberSource(runtime, source, frame) {
  if (!validLiquid(runtime, source, frame)) throw refusal('UNSAFE_BUCKET_SOURCE');
  const state = stateFor(runtime),
    previous = state.sources.get(source);
  if (
    previous &&
    (previous.world !== frame.world ||
      previous.dungeon !== frame.dungeon ||
      previous.floor !== frame.floor ||
      previous.data !== source.自定义数据 ||
      previous.id !== source.唯一标识)
  )
    throw refusal('STALE_BUCKET_SOURCE');
  if (!previous)
    state.sources.set(source, {
      world: frame.world,
      dungeon: frame.dungeon,
      floor: frame.floor,
      data: source.自定义数据,
      id: source.唯一标识,
    });
}

/** Source admission comes from the actual native floor/timer graph, never a copied actor field. */
export function updateNativeBucketLiquid(runtime, item) {
  if (shouldTickWorldSurvivalSource(runtime, item) === false) return false;
  if (!routesNativeBucketLiquid(runtime, item) || isWorldBucketBusy(runtime)) return false;
  try {
    const frame = liquidFrame(runtime);
    rememberSource(runtime, item, frame);
    return withWorldBucketExecution(runtime, () => {
      const ports = worldPorts(runtime, frame);
      if (liquidKind(runtime, item) === '岩浆') updateMagma(item, ports);
      else updatePotionLiquid(item, ports);
      frame.check();
      return true;
    });
  } catch {
    return false;
  }
}

/** Fresh constructor instances regain only the native world behavior of the restored graph. */
export function prepareNativeBucketLiquids(runtime, { allFloors = true } = {}) {
  if (typeof allFloors !== 'boolean' || !host(runtime) || isWorldBucketBusy(runtime))
    throw refusal('CHECKPOINT_RULES_STATE_LIQUID_BUSY');
  const world = runtime.state.world,
    seen = new Set();
  const floors = [{ floor: world.当前层数, dungeon: world.地牢, timers: world.所有计时器 }];
  if (allFloors)
    floors.push(
      ...[...(world.所有地牢层 ?? [])].map(([floor, entry]) => ({
        floor,
        dungeon: entry.地牢数组,
        timers: entry.所有计时器,
      })),
    );
  for (const entry of floors) {
    if (!Array.isArray(entry.dungeon) || seen.has(entry.dungeon)) continue;
    seen.add(entry.dungeon);
    const frame = { world: { 所有计时器: entry.timers }, dungeon: entry.dungeon, size: entry.dungeon.length };
    for (const item of entry.timers ?? []) {
      if (shouldTickWorldSurvivalSource(runtime, item) === false) continue;
      if (!liquidKind(runtime, item)) continue;
      if (!validLiquid(runtime, item, frame)) throw refusal('CHECKPOINT_RULES_STATE_LIQUID_TIMER');
      const state = stateFor(runtime),
        previous = state.sources.get(item);
      if (
        previous &&
        (previous.world !== world ||
          previous.dungeon !== entry.dungeon ||
          previous.floor !== entry.floor ||
          previous.data !== item.自定义数据 ||
          previous.id !== item.唯一标识)
      )
        throw refusal('CHECKPOINT_RULES_STATE_LIQUID_SOURCE');
      if (!previous)
        state.sources.set(item, {
          world,
          dungeon: entry.dungeon,
          floor: entry.floor,
          data: item.自定义数据,
          id: item.唯一标识,
        });
    }
  }
  return true;
}
