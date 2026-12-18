import { ActorDirectory } from '../core/player-directory.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor, itemDomainsFor } from './actor-rules.js';
import { getLocalItemLifecycleDomain } from './item-lifecycle.js';
import { getItemPlacementPorts } from './item-placement.js';
import { destroyActorInventoryItem } from './player-items.js';
import { getWorldFloorEpoch } from './world-floor-lifetime.js';
import { bindItemContext, getItemOwner, releaseItemContext } from '../features/items/ownership.js';
import { isPositionAvailable, placeItemInCell } from '../features/world/item-placement.js';
import { collectFishingNetTrap, removeWebItem, useFishingNet } from '../features/items/webs.js';
import { applyEffectToGiantPart } from '../features/monsters/giant-damage.js';
import { shouldTickWorldSurvivalSource, shouldTickWorldSurvivalMonster } from './world-survival-stone.js';
import {
  ActorStatusEffect,
  createWorldSnareStatusType,
  getStatusContext,
  isWorldSnareStatusEffect,
  restoreCheckpointWorldSnareStatusEffect,
  restoreLiveWorldSnareStatusEffect,
  retireActorStatusEffect,
} from '../features/player/actor-status-effect.js';

// A deployed net is a world object, not an inventory/projectile owned by its
// purchaser. Weak tombstones prevent the original instance from being revived;
// live statuses independently retain the exact consumed native trap as proof.
const sources = new WeakMap(),
  receipts = new WeakMap(),
  states = new WeakMap();
const sourceFields = [
  '类型',
  '名称',
  '图标',
  '品质',
  '材质',
  '颜色索引',
  '强化',
  '堆叠数量',
  '最大堆叠数量',
  '能否拾起',
  '是否正常物品',
  '阻碍怪物',
  '是否隐藏',
  '是否为隐藏物品',
  '已装备',
  '装备槽位',
  '是否被丢弃',
  'isActive',
];
const statusFields = new Set([
  '类型',
  '颜色',
  '图标',
  '持续时间',
  '剩余回合',
  '强度',
  '来源',
  '关联怪物',
  '进度条实例',
]);
const own = (object, key) =>
  object == null ? undefined : Object.getOwnPropertyDescriptor(object, key)?.value;
const integer = (value, minimum = 0) => Number.isSafeInteger(value) && value >= minimum;
const point = (grid, x, y) =>
  integer(x) && integer(y) && x < grid.length && y < grid.length && Boolean(grid[y]?.[x]);

function nativeMap(data) {
  if (
    !(data instanceof Map) ||
    Object.getPrototypeOf(data) !== Map.prototype ||
    data.get !== Map.prototype.get ||
    data.set !== Map.prototype.set ||
    data.has !== Map.prototype.has ||
    data[Symbol.iterator] !== Map.prototype[Symbol.iterator] ||
    Object.hasOwn(data, 'size')
  )
    return false;
  try {
    Map.prototype.has.call(data, '牵制回合');
    return true;
  } catch {
    return false;
  }
}
function validData(data) {
  if (!nativeMap(data)) return false;
  for (const [key, value] of data)
    if (
      typeof key !== 'string' ||
      (typeof value === 'number'
        ? !Number.isFinite(value)
        : value !== null && !['string', 'boolean'].includes(typeof value))
    )
      return false;
  return integer(data.get('倒计时')) && integer(data.get('爆炸时间')) && integer(data.get('牵制回合'), 1);
}
function nativeArray(array) {
  return (
    Array.isArray(array) &&
    Object.getPrototypeOf(array) === Array.prototype &&
    array.filter === Array.prototype.filter
  );
}
function nativeStatusMap(map) {
  const prototype = map && Object.getPrototypeOf(map);
  if (prototype !== Map.prototype && prototype !== WeakMap.prototype) return false;
  const Type = prototype === Map.prototype ? Map : WeakMap;
  return (
    map.get === Type.prototype.get && map.set === Type.prototype.set && map.delete === Type.prototype.delete
  );
}
function statusAt(map, monster) {
  if (!nativeStatusMap(map)) return null;
  return Object.getPrototypeOf(map) === Map.prototype
    ? Map.prototype.get.call(map, monster)
    : WeakMap.prototype.get.call(map, monster);
}
function clearStatus(receipt) {
  if (statusAt(receipt.statuses, receipt.monster) !== receipt.status) return;
  const Type = Object.getPrototypeOf(receipt.statuses) === Map.prototype ? Map : WeakMap;
  Type.prototype.delete.call(receipt.statuses, receipt.monster);
}
function methodProof(item, prototype) {
  if (!item || Object.getPrototypeOf(item) !== prototype) return null;
  const methods = new Map();
  for (let cursor = prototype; cursor && cursor !== Object.prototype; cursor = Object.getPrototypeOf(cursor))
    for (const key of Reflect.ownKeys(cursor)) {
      const descriptor = Object.getOwnPropertyDescriptor(cursor, key);
      if (key !== 'constructor' && typeof descriptor.value === 'function' && !methods.has(key))
        methods.set(key, descriptor.value);
    }
  return [...methods].every(([key, method]) => item[key] === method) ? methods : null;
}
function methodsCurrent(item, methods) {
  return [...methods].every(([key, method]) => item[key] === method);
}

export function nativeFishingNetKind(runtime, item) {
  return item && runtime.types.渔网 && Object.getPrototypeOf(item) === runtime.types.渔网.prototype
    ? '渔网'
    : null;
}
export const routesNativeFishingNetUse = (runtime, item) =>
  runtime.players instanceof ActorDirectory && nativeFishingNetKind(runtime, item) !== null;
export function routesNativeFishingNetTrap(runtime, trap) {
  return (
    runtime.players instanceof ActorDirectory &&
    (sources.has(trap) ||
      (trap && runtime.types.渔网陷阱 && Object.getPrototypeOf(trap) === runtime.types.渔网陷阱.prototype))
  );
}
export const isWorldFishingNetBusy = (runtime) => (states.get(runtime)?.busy ?? 0) > 0;

function stateFor(runtime) {
  let state = states.get(runtime);
  if (state) return state;
  state = { active: new Set(), statuses: new Set(), busy: 0, disposed: false, preparedGrid: null };
  states.set(runtime, state);
  const arrived = runtime.events?.on?.('team:arrived', () => prepareNativeFishingNets(runtime));
  runtime.onDispose?.(() => {
    state.disposed = true;
    for (const source of [...state.active]) retireSource(source, false);
    for (const receipt of [...state.statuses]) retireActorStatusEffect(receipt.status);
    arrived?.();
  });
  return state;
}
function nativeRuntime(runtime) {
  return (
    !runtime.disposed &&
    runtime.nativeHost?.closed !== true &&
    !runtime.state.network?.联机模式 &&
    runtime.players instanceof ActorDirectory
  );
}
function floorGraph(world, floor) {
  if (world.当前层数 === floor)
    return { grid: world.地牢, monsters: world.所有怪物, timers: world.所有计时器, current: true };
  const cached = world.所有地牢层 instanceof Map && Map.prototype.get.call(world.所有地牢层, floor);
  return cached
    ? { grid: cached.地牢数组, monsters: cached.所有怪物, timers: cached.所有计时器, cached, current: false }
    : null;
}
function rootsCurrent(source) {
  if (!source?.state || source.draft) return false;
  const { runtime, stateRoot, world, dataRoot, typesRoot, floors } = source;
  return (
    nativeRuntime(runtime) &&
    !source.state.disposed &&
    runtime.state === stateRoot &&
    runtime.state.world === world &&
    runtime.data === dataRoot &&
    runtime.types === typesRoot &&
    world.所有地牢层 === floors &&
    Object.getPrototypeOf(floors) === Map.prototype
  );
}
function sourceConfigurationCurrent(source) {
  const { trap, data } = source;
  return (
    source.typesRoot.渔网陷阱?.prototype === source.prototype &&
    Object.getPrototypeOf(trap) === source.prototype &&
    methodsCurrent(trap, source.methods) &&
    own(trap, '唯一标识') === source.id &&
    getItemOwner(trap) === undefined &&
    own(trap, '自定义数据') === data &&
    validData(data) &&
    data.size === source.configuration.size &&
    [...source.configuration].every(([key, value]) => data.has(key) && Object.is(data.get(key), value)) &&
    [...source.fields].every(([key, value]) => Object.is(own(trap, key), value)) &&
    own(trap, 'x') === source.x &&
    own(trap, 'y') === source.y
  );
}
function sourceCurrent(source, deployed = false) {
  if (!rootsCurrent(source) || !sourceConfigurationCurrent(source)) return false;
  const graph = floorGraph(source.world, source.floor);
  if (
    !graph ||
    graph.grid !== source.grid ||
    !point(source.grid, source.x, source.y) ||
    source.typesRoot.单元格?.prototype !== source.cellPrototype
  )
    return false;
  if (!deployed) return true; // A consumed source remains proof, never a new placement.
  return (
    !source.retired &&
    source.grid[source.y] === source.row &&
    source.row[source.x] === source.cell &&
    Object.getPrototypeOf(source.cell) === source.cellPrototype &&
    source.cell.关联物品 === source.trap &&
    nativeArray(graph.timers) &&
    !graph.timers.includes(source.trap)
  );
}
function recordFor(runtime, trap) {
  const source = sources.get(trap);
  if (source && source.runtime !== runtime) throw new TypeError('Fishing net belongs to another runtime');
  return source ?? null;
}
function createSource(runtime, trap, floor, x, y, { detached = false, draft = null } = {}) {
  const previous = recordFor(runtime, trap);
  if (previous && previous !== draft) throw new TypeError('A fishing-net source cannot be rebound');
  const world = runtime.state.world,
    graph = floorGraph(world, floor),
    prototype = runtime.types.渔网陷阱?.prototype,
    methods = methodProof(trap, prototype),
    data = own(trap, '自定义数据'),
    id = own(trap, '唯一标识');
  if (
    !nativeRuntime(runtime) ||
    !prototype ||
    !methods ||
    !graph ||
    !nativeArray(graph.grid) ||
    !point(graph.grid, x, y) ||
    own(trap, 'x') !== x ||
    own(trap, 'y') !== y ||
    !runtime.types.单元格 ||
    Object.getPrototypeOf(graph.grid[y][x]) !== runtime.types.单元格.prototype ||
    typeof id !== 'symbol' ||
    !validData(data) ||
    getItemOwner(trap) !== undefined ||
    own(trap, '能否拾起') !== false ||
    own(trap, '是否正常物品') !== false ||
    own(trap, '阻碍怪物') !== false ||
    !nativeArray(graph.timers) ||
    graph.timers.includes(trap) ||
    (!detached && graph.grid[y][x].关联物品 !== trap)
  )
    throw new TypeError('Fishing net has no exact native world source');
  const source = {
    runtime,
    state: stateFor(runtime),
    stateRoot: runtime.state,
    world,
    dataRoot: runtime.data,
    typesRoot: runtime.types,
    floors: world.所有地牢层,
    trap,
    prototype,
    methods,
    id,
    data,
    configuration: new Map(data),
    fields: new Map(sourceFields.map((key) => [key, own(trap, key)])),
    floor,
    x,
    y,
    grid: graph.grid,
    row: graph.grid[y],
    cell: graph.grid[y][x],
    cellPrototype: runtime.types.单元格.prototype,
    retired: detached,
  };
  if (!sourceCurrent(source, !detached)) throw new TypeError('Fishing-net native graph changed');
  sources.set(trap, source);
  if (!detached) source.state.active.add(source);
  return source;
}
function retireSource(source, remove = true) {
  if (source.retired) return false;
  source.retired = true;
  source.state.active.delete(source);
  if (!remove) return true;
  const graph = rootsCurrent(source) && floorGraph(source.world, source.floor);
  if (!graph || graph.grid !== source.grid || !nativeArray(graph.timers)) return true;
  // Cleanup may only reach the cell captured at deployment. A mutated/stale
  // trap coordinate must never redirect the original removal leaf elsewhere.
  if (
    own(source.trap, 'x') !== source.x ||
    own(source.trap, 'y') !== source.y ||
    source.grid[source.y] !== source.row ||
    source.row[source.x] !== source.cell
  )
    return true;
  const timers = graph.timers;
  removeWebItem(source.trap, {
    world: {
      dungeon: source.grid,
      get timers() {
        return timers;
      },
      set timers(value) {
        if (graph.current && source.world.地牢 === source.grid && source.world.所有计时器 === timers)
          source.world.所有计时器 = value;
        else if (
          !graph.current &&
          graph.cached.地牢数组 === source.grid &&
          graph.cached.所有计时器 === timers
        )
          graph.cached.所有计时器 = value;
      },
    },
    data: { itemCellType: source.dataRoot.单元格类型.物品 },
  });
  return true;
}
export function removeNativeFishingNet(runtime, trap) {
  let source = recordFor(runtime, trap);
  if (!source) {
    const world = runtime.state.world;
    if (!point(world.地牢, own(trap, 'x'), own(trap, 'y')) || world.地牢[trap.y][trap.x].关联物品 !== trap)
      return false;
    source = createSource(runtime, trap, world.当前层数, trap.x, trap.y);
  }
  const contact = source.state?.contact;
  if (
    contact?.source === source &&
    (getWorldFloorEpoch(runtime) !== contact.epoch ||
      source.world.当前层数 !== source.floor ||
      source.world.地牢 !== source.grid)
  )
    return false;
  return retireSource(source);
}

function monsterProof(runtime, monster) {
  const Monster = runtime.types.怪物,
    Ghost = runtime.types.幽灵怪物;
  if (
    typeof Monster !== 'function' ||
    !(monster instanceof Monster) ||
    (typeof Ghost === 'function' && monster instanceof Ghost)
  )
    return null;
  const prototype = Object.getPrototypeOf(monster),
    Type = Object.getOwnPropertyDescriptor(prototype, 'constructor')?.value;
  if (typeof Type !== 'function' || runtime.types[Type.name] !== Type || Type.prototype !== prototype)
    return null;
  let receive;
  for (let cursor = prototype; cursor && !receive; cursor = Object.getPrototypeOf(cursor))
    receive = Object.getOwnPropertyDescriptor(cursor, '获得效果')?.value;
  return typeof receive === 'function' && monster.获得效果 === receive ? { prototype, Type, receive } : null;
}
function monsterCurrent(source, monster, proof, floor, grid, detached = null, paused = false) {
  if (
    !rootsCurrent(source) ||
    !proof ||
    source.typesRoot[proof.Type.name] !== proof.Type ||
    Object.getPrototypeOf(monster) !== proof.prototype ||
    monster.获得效果 !== proof.receive
  )
    return false;
  const graph = floorGraph(source.world, floor);
  if (!graph || graph.grid !== grid || !nativeArray(graph.monsters)) return false;
  if (detached)
    return (
      detached.current() &&
      !graph.monsters.includes(monster) &&
      !source.runtime.players.list().some((actor) => actor.summons.includes(monster)) &&
      own(monster, 'x') === detached.x &&
      own(monster, 'y') === detached.y &&
      (!point(graph.grid, detached.x, detached.y) || graph.grid[detached.y][detached.x].关联怪物 !== monster)
    );
  const x = own(monster, 'x'),
    y = own(monster, 'y');
  return (
    point(grid, x, y) &&
    graph.monsters.includes(monster) &&
    Object.getPrototypeOf(grid[y][x]) === source.cellPrototype &&
    (grid[y][x].关联怪物 === monster ||
      (paused && shouldTickWorldSurvivalMonster(source.runtime, monster) === false))
  );
}
function statusConfigurationCurrent(receipt) {
  const { status, source, monster } = receipt,
    context = getStatusContext(status);
  const descriptors = Object.getOwnPropertyDescriptors(status);
  return (
    !receipt.retired &&
    context?.worldSnare === true &&
    context.actor === null &&
    !context.authoritative &&
    context.ports === receipt.ports &&
    isWorldSnareStatusEffect(status) &&
    Object.getPrototypeOf(status) === receipt.Type.prototype &&
    status.更新状态 === ActorStatusEffect.prototype.更新状态 &&
    status.移除状态 === ActorStatusEffect.prototype.移除状态 &&
    Reflect.ownKeys(descriptors).every(
      (key) => statusFields.has(key) && Object.hasOwn(descriptors[key], 'value'),
    ) &&
    own(status, '类型') === '牵制' &&
    own(status, '颜色') === '#FFFFFF' &&
    own(status, '图标') === '网' &&
    own(status, '持续时间') === source.configuration.get('牵制回合') &&
    integer(own(status, '剩余回合')) &&
    integer(own(status, '强度'), 1) &&
    own(status, '强度') <= 5 &&
    own(status, '来源') === null &&
    own(status, '关联怪物') === monster &&
    status.进度条实例 == null
  );
}
function receiptCurrent(receipt, { attaching = false, snapshot = false, renewal = false } = {}) {
  if (
    !statusConfigurationCurrent(receipt) ||
    !sourceCurrent(receipt.source) ||
    !nativeStatusMap(receipt.statuses)
  )
    return false;
  const { source, monster, targetFloor, targetGrid } = receipt;
  const arenaPaused = shouldTickWorldSurvivalMonster(source.runtime, monster) === false;
  if (arenaPaused && !attaching && !snapshot && !renewal) return false;
  // An actual mercenary arrival first places the same unit, then renews its
  // paused effect. The manager's private ticket must still be live, and the
  // old status must not have been installed on either floor meanwhile.
  if (
    renewal &&
    receipt.detached &&
    receipt.detached.current() &&
    statusAt(receipt.statuses, monster) == null &&
    monsterCurrent(source, monster, receipt.monsterProof, source.world.当前层数, source.world.地牢)
  )
    return true;
  if (
    !monsterCurrent(
      source,
      monster,
      receipt.monsterProof,
      targetFloor,
      targetGrid,
      receipt.detached,
      arenaPaused && (attaching || snapshot || renewal),
    )
  )
    return false;
  if (receipt.detached) return (snapshot || renewal) && statusAt(receipt.statuses, monster) == null;
  if (!attaching && statusAt(receipt.statuses, monster) !== receipt.status) return false;
  if (renewal) return true; // Only a source-validated native relocation consumes this branch.
  if (snapshot && source.world.当前层数 !== targetFloor) return true;
  return (
    source.world.当前层数 === targetFloor &&
    source.world.地牢 === targetGrid &&
    source.world.怪物状态表 === receipt.statuses &&
    getWorldFloorEpoch(source.runtime) === receipt.epoch
  );
}
function statusType(source, { targetFloor, detached = null, selected = null } = {}) {
  const world = source.world,
    graph = floorGraph(world, targetFloor),
    statuses = world.怪物状态表,
    epoch = getWorldFloorEpoch(source.runtime);
  if (!graph || !nativeStatusMap(statuses)) throw new TypeError('World snare target floor is unavailable');
  if (detached) detached = { current: detached.current, x: own(selected, 'x'), y: own(selected, 'y') };
  let Type;
  const ports = {
    world: { dungeon: graph.grid, monsterStatuses: statuses },
    types: { monster: source.typesRoot.怪物, pet: source.typesRoot.宠物 },
    // A world snare keeps its public source null. Its native trap still owns
    // the pause boundary, including a cold source acting on a visible monster.
    shouldTickEntity: (entity) =>
      shouldTickWorldSurvivalSource(source.runtime, source.trap) !== false &&
      shouldTickWorldSurvivalSource(source.runtime, entity) !== false,
    effects: {
      getTickStatus: (_actor, status) => status.更新状态,
      getRemoveStatus: (_actor, status) => status.移除状态,
      getReceiveStatus: (_actor, monster) => {
        const proof = monsterProof(source.runtime, monster);
        if (!monsterCurrent(source, monster, proof, targetFloor, graph.grid))
          throw new TypeError('World snare monster changed before receive');
        const Part = source.typesRoot.巨人部位;
        if (typeof Part === 'function' && Object.getPrototypeOf(monster) === Part.prototype)
          return function (effect) {
            // The original giant-part leaf delegates the same effect to its
            // actual body. Its origin is this world source, never the observer.
            return applyEffectToGiantPart(source, monster, effect, {
              actor: source,
              world: { monsterStatuses: statuses },
              effects: { getStatusEffectType: () => Type },
            });
          };
        return proof.receive;
      },
    },
  };
  const scope = {
    accept(monster, definition, restoring) {
      const proof = monsterProof(source.runtime, monster);
      if (
        !sourceCurrent(source) ||
        definition.duration !== source.configuration.get('牵制回合') ||
        !monsterCurrent(
          source,
          monster,
          proof,
          targetFloor,
          graph.grid,
          detached,
          restoring && shouldTickWorldSurvivalMonster(source.runtime, monster) === false,
        )
      )
        return false;
      if (restoring) return selected === null || selected === monster;
      if (!sourceCurrent(source, true) || !graph.current || getWorldFloorEpoch(source.runtime) !== epoch)
        return false;
      return (
        monster === selected ||
        (source.typesRoot.巨人部位 &&
          Object.getPrototypeOf(selected) === source.typesRoot.巨人部位.prototype &&
          selected.主体 === monster)
      );
    },
    current(status, attaching) {
      const receipt = receipts.get(status);
      return Boolean(receipt && receiptCurrent(receipt, { attaching }));
    },
    created(status, monster) {
      const receipt = {
        source,
        status,
        monster,
        monsterProof: monsterProof(source.runtime, monster),
        Type,
        ports,
        statuses,
        targetFloor,
        targetGrid: graph.grid,
        epoch,
        detached,
        paused: !graph.current,
        retired: false,
      };
      receipts.set(status, receipt);
      source.state.statuses.add(receipt);
    },
    retired(status) {
      const receipt = receipts.get(status);
      if (receipt) {
        receipt.retired = true;
        source.state.statuses.delete(receipt);
      }
    },
  };
  Type = createWorldSnareStatusType(ports, scope);
  return Type;
}

export function collectNativeFishingNet(runtime, enterer, trap) {
  const Monster = runtime.types.怪物,
    Ghost = runtime.types.幽灵怪物;
  // Keep the original ignored-player/ghost branch completely free of effects.
  if (
    typeof Monster !== 'function' ||
    !(enterer instanceof Monster) ||
    (typeof Ghost === 'function' && enterer instanceof Ghost)
  )
    return false;
  const state = stateFor(runtime);
  if (!nativeRuntime(runtime) || state.busy) return false;
  let source = recordFor(runtime, trap);
  if (!source) source = createSource(runtime, trap, runtime.state.world.当前层数, trap.x, trap.y);
  if (
    !sourceCurrent(source, true) ||
    source.floor !== source.world.当前层数 ||
    source.grid !== source.world.地牢 ||
    source.cell.关联怪物 !== enterer ||
    !monsterCurrent(source, enterer, monsterProof(runtime, enterer), source.floor, source.grid)
  )
    return false;
  state.busy++;
  const epoch = getWorldFloorEpoch(runtime),
    contact = { source, epoch };
  state.contact = contact;
  try {
    const Status = statusType(source, { targetFloor: source.floor, selected: enterer });
    return collectFishingNetTrap(enterer, trap, {
      types: { monster: Monster, ghostMonster: Ghost, statusEffect: Status },
      notifications: {
        addLog: (...args) => {
          if (
            !rootsCurrent(source) ||
            source.world.地牢 !== source.grid ||
            getWorldFloorEpoch(runtime) !== epoch
          )
            throw new TypeError('Fishing-net floor changed during contact');
          const result = runtime.rules.notifications.添加日志.call(undefined, ...args);
          if (
            !rootsCurrent(source) ||
            source.world.地牢 !== source.grid ||
            getWorldFloorEpoch(runtime) !== epoch
          )
            throw new TypeError('Fishing-net floor changed after contact log');
          return result;
        },
      },
    });
  } finally {
    if (state.contact === contact) state.contact = null;
    state.busy--;
  }
}

/** Pure source certification, including a native cached-floor status. */
export function snapshotWorldFishingNetStatus(runtime, status) {
  const receipt = receipts.get(status);
  if (!receipt) return null;
  if (receipt.source.runtime !== runtime || !receiptCurrent(receipt, { snapshot: true }))
    throw new TypeError('World snare has no stable native source/status receipt');
  const { trap, floor, x, y } = receipt.source;
  return { trap, floor, x, y };
}

/** Quiet trusted checkpoint loading; targetScope is the validated monster or
 * mercenary travel destination, not the original trap's source floor.
 */
export function restoreWorldFishingNetStatus(runtime, monster, data, trap, targetScope = {}) {
  const proof = data?.worldSnare,
    targetFloor = targetScope.targetFloor ?? proof?.floor,
    graph = floorGraph(runtime.state.world, targetFloor);
  if (
    !proof ||
    proof.version !== 1 ||
    !integer(proof.x) ||
    !integer(proof.y) ||
    !Number.isSafeInteger(proof.floor) ||
    proof.sourceId !== String(own(trap, '唯一标识')) ||
    !graph ||
    data.source !== null ||
    getStatusContext(data) ||
    !Number.isSafeInteger(targetFloor)
  )
    throw new TypeError('Invalid checkpoint world-snare source');
  let source = recordFor(runtime, trap);
  if (source) {
    if (
      !source.retired ||
      source.floor !== proof.floor ||
      source.x !== proof.x ||
      source.y !== proof.y ||
      !sourceCurrent(source)
    )
      throw new TypeError('Checkpoint snare source aliases a live or changed net');
  } else {
    for (const [, floor] of runtime.state.world.所有地牢层)
      if (
        floor.所有计时器?.includes(trap) ||
        floor.地牢数组?.some((row) => row.some((cell) => cell?.关联物品 === trap))
      )
        throw new TypeError('A consumed checkpoint net also occupies a live floor');
    if (
      runtime.state.world.所有计时器.includes(trap) ||
      runtime.state.world.地牢.some((row) => row.some((cell) => cell?.关联物品 === trap)) ||
      runtime.players.list().some((actor) => [...actor.inventory.values()].includes(trap))
    )
      throw new TypeError('A consumed checkpoint net aliases the current/private graph');
    source = createSource(runtime, trap, proof.floor, proof.x, proof.y, { detached: true });
  }
  const detached = targetScope.detached
    ? {
        current: () =>
          rootsCurrent(source) &&
          source.world.当前层数 === targetFloor &&
          source.world.地牢 === graph.grid &&
          Number.isSafeInteger(targetScope.fromFloor) &&
          targetScope.fromFloor !== targetFloor &&
          source.world.所有地牢层.has(targetScope.fromFloor),
      }
    : null;
  const Type = statusType(source, { targetFloor, detached, selected: monster });
  return restoreCheckpointWorldSnareStatusEffect(Type, monster, data);
}

/** Capture before a real native detach/rebuild. Only this exact retained
 * instance/configuration can be quietly renewed; a retired/DTO status cannot.
 */
export function captureWorldFishingNetStatusRenewal(runtime, monster, status) {
  const receipt = receipts.get(status);
  if (!receipt) return null;
  snapshotWorldFishingNetStatus(runtime, status);
  if (receipt.monster !== monster) throw new TypeError('World snare renewal targets another monster');
  const fields = Object.getOwnPropertyDescriptors(status);
  let used = false;
  const current = () =>
    !used &&
    receiptCurrent(receipt, { renewal: true }) &&
    Reflect.ownKeys(fields).length === Reflect.ownKeys(status).length &&
    Reflect.ownKeys(fields).every((key) => {
      const field = Object.getOwnPropertyDescriptor(status, key);
      return field && Object.hasOwn(field, 'value') && Object.is(field.value, fields[key].value);
    });
  return Object.freeze({
    current,
    renew(epoch = getWorldFloorEpoch(runtime)) {
      if (!current() || getWorldFloorEpoch(runtime) !== epoch)
        throw new TypeError('World-snare captured renewal changed');
      used = true;
      return renewWorldFishingNetStatus(runtime, monster, status);
    },
  });
}

/** The minion manager owns the unit/travel ticket; this receipt only pauses its
 * original world effect and never supplies an owner, position or placement.
 */
export function detachWorldFishingNetStatus(runtime, monster, status, current) {
  const receipt = receipts.get(status);
  if (!receipt) return false;
  if (
    receipt.source.runtime !== runtime ||
    receipt.monster !== monster ||
    typeof current !== 'function' ||
    !statusConfigurationCurrent(receipt) ||
    !sourceCurrent(receipt.source)
  )
    throw new TypeError('World snare cannot borrow a detached unit');
  receipt.detached = { current, x: own(monster, 'x'), y: own(monster, 'y') };
  return true;
}
export function renewWorldFishingNetStatus(
  runtime,
  monster,
  previous,
  { targetFloor = runtime.state.world.当前层数, detached = null } = {},
) {
  const receipt = receipts.get(previous);
  if (
    !receipt ||
    receipt.source.runtime !== runtime ||
    receipt.monster !== monster ||
    !receiptCurrent(receipt, { renewal: true })
  )
    throw new TypeError('World snare lost its native renewal receipt');
  const Type = statusType(receipt.source, { targetFloor, detached, selected: monster });
  return restoreLiveWorldSnareStatusEffect(Type, monster, previous);
}

/** New grids are scanned once; ordinary turns only sweep the bounded live net
 * and status registries. No native timer/monster callback is run by preparation.
 */
export function prepareNativeFishingNets(runtime) {
  if (!nativeRuntime(runtime) || isWorldFishingNetBusy(runtime)) return false;
  const state = stateFor(runtime),
    world = runtime.state.world;
  for (const source of [...state.active])
    if (shouldTickWorldSurvivalSource(runtime, source.trap) !== false && !sourceCurrent(source, true))
      retireSource(source, false);
  for (const receipt of [...state.statuses]) {
    if (
      shouldTickWorldSurvivalSource(runtime, receipt.source.trap) === false ||
      shouldTickWorldSurvivalMonster(runtime, receipt.monster) === false
    )
      continue;
    // A paused status is renewed before asking for an active-epoch snapshot.
    // This is not permission for its old callback to execute on the new floor.
    if (!receiptCurrent(receipt, { renewal: true })) {
      clearStatus(receipt);
      retireActorStatusEffect(receipt.status);
      continue;
    }
    const graph = floorGraph(world, receipt.targetFloor);
    if (receipt.detached) continue;
    if (!graph.current) {
      receipt.paused = true;
      continue;
    }
    if (receipt.statuses !== world.怪物状态表) {
      clearStatus(receipt);
      retireActorStatusEffect(receipt.status);
    } else if (receipt.epoch !== getWorldFloorEpoch(runtime)) {
      if (receipt.paused && receipt.statuses === world.怪物状态表) {
        const fresh = renewWorldFishingNetStatus(runtime, receipt.monster, receipt.status);
        const Type = Object.getPrototypeOf(receipt.statuses) === Map.prototype ? Map : WeakMap;
        Type.prototype.set.call(receipt.statuses, receipt.monster, fresh);
        retireActorStatusEffect(receipt.status);
      } else {
        clearStatus(receipt);
        retireActorStatusEffect(receipt.status);
      }
    }
  }
  if (state.preparedGrid === world.地牢) return true;
  state.preparedGrid = world.地牢;
  if (!nativeArray(world.地牢)) return false;
  for (let y = 0; y < world.地牢.length; y++)
    for (let x = 0; x < world.地牢[y].length; x++) {
      const trap = world.地牢[y][x]?.关联物品;
      if (
        !trap ||
        !world.地牢[y][x] ||
        !runtime.types.渔网陷阱 ||
        Object.getPrototypeOf(trap) !== runtime.types.渔网陷阱.prototype ||
        recordFor(runtime, trap)
      )
        continue;
      createSource(runtime, trap, world.当前层数, x, y);
    }
  return true;
}

function registeredBody(runtime, actor) {
  return (
    nativeRuntime(runtime) &&
    actor &&
    runtime.players.has(actor.id) &&
    runtime.players.require(actor.id) === actor &&
    (isWorldActor(runtime, actor) || (actor === getLocalActor(runtime) && !runtime.players.localIsObserver))
  );
}

/** Reuse the frozen native 2x2 feature, including its construction/RNG before
 * a non-blocking occupied-cell placement fails, and its single stack payment.
 */
export function useActorFishingNet(runtime, actor, item) {
  if (actor == null) throw new TypeError('Fishing-net use requires an explicit actor');
  const kind = nativeFishingNetKind(runtime, item),
    state = stateFor(runtime),
    methods = kind && methodProof(item, runtime.types.渔网.prototype),
    data = own(item, '自定义数据');
  if (
    !registeredBody(runtime, actor) ||
    state.busy ||
    !kind ||
    !methods ||
    !nativeMap(data) ||
    typeof item.唯一标识 !== 'symbol' ||
    actor.inventory.get(item.唯一标识) !== item ||
    (getItemOwner(item) && getItemOwner(item) !== actor) ||
    !integer(item.堆叠数量, 1) ||
    item.是否隐藏 ||
    !item.能否拾起 ||
    data.get('静默回合') > 0
  )
    return { used: false, code: 'INVALID_ITEM' };
  const stateRoot = runtime.state,
    dataRoot = runtime.data,
    typesRoot = runtime.types,
    prng = runtime.state.game.prng,
    world = runtime.state.world,
    floors = world.所有地牢层,
    directory = runtime.players,
    inventory = actor.inventory,
    equipment = actor.equipment,
    attributes = actor.attributes,
    position = actor.position,
    pets = actor.activePets,
    grid = world.地牢,
    floor = world.当前层数,
    size = world.地牢大小,
    epoch = getWorldFloorEpoch(runtime),
    origin = { x: position.x, y: position.y },
    id = item.唯一标识,
    quantity = item.堆叠数量,
    values = new Map(data),
    fields = new Map(sourceFields.map((key) => [key, own(item, key)]));
  const domains =
    actor === getLocalActor(runtime)
      ? getLocalItemLifecycleDomain(runtime).ports
      : itemDomainsFor(runtime, actor)?.inventory;
  if (
    !domains ||
    !integer(size, 1) ||
    !nativeArray(grid) ||
    grid.length !== size ||
    !point(grid, origin.x, origin.y) ||
    !nativeArray(world.所有计时器) ||
    !(attributes.当前生命值 > 0) ||
    attributes.允许移动 !== 0
  )
    return { used: false, code: 'INVALID_ACTOR' };
  if (!getItemOwner(item)) bindItemContext(item, actor, { inventory: domains });
  let paid = false,
    destroyed = false,
    placed = 0;
  const created = new Map();
  const graphCurrent = () =>
    registeredBody(runtime, actor) &&
    runtime.state === stateRoot &&
    runtime.data === dataRoot &&
    runtime.types === typesRoot &&
    runtime.state.game.prng === prng &&
    world.所有地牢层 === floors &&
    runtime.players === directory &&
    runtime.state.world === world &&
    world.地牢 === grid &&
    world.当前层数 === floor &&
    world.地牢大小 === size &&
    getWorldFloorEpoch(runtime) === epoch &&
    actor.inventory === inventory &&
    actor.equipment === equipment &&
    actor.attributes === attributes &&
    actor.position === position &&
    actor.activePets === pets &&
    position.x === origin.x &&
    position.y === origin.y &&
    attributes.当前生命值 > 0 &&
    attributes.允许移动 === 0;
  const selected = () =>
    graphCurrent() &&
    nativeFishingNetKind(runtime, item) === kind &&
    methodsCurrent(item, methods) &&
    own(item, '自定义数据') === data &&
    nativeMap(data) &&
    (destroyed
      ? data.size === 0
      : data.size === values.size &&
        [...values].every(([key, value]) => data.has(key) && Object.is(data.get(key), value))) &&
    [...fields].every(
      ([key, value]) =>
        key === '堆叠数量' ||
        (destroyed && ['已装备', '装备槽位', 'isActive'].includes(key)) ||
        Object.is(own(item, key), value),
    ) &&
    item.堆叠数量 === quantity - (paid ? 1 : 0) &&
    (destroyed
      ? item.唯一标识 === null && !inventory.has(id)
      : item.唯一标识 === id && inventory.get(id) === item && getItemOwner(item) === actor);
  const check = () => {
    if (!selected()) throw new TypeError('Fishing-net selected actor/inventory/floor changed');
  };
  const payment = () => {
    if (!paid) {
      if (!graphCurrent() || placed === 0 || item.堆叠数量 !== quantity - 1)
        throw new TypeError('Fishing-net payment is not its native single decrement');
      paid = true;
    }
    check();
  };
  const placementBase = getItemPlacementPorts(runtime);
  const placement = {
    ...placementBase,
    world: {
      dungeon: grid,
      dungeonSize: size,
      get timers() {
        return world.所有计时器;
      },
      portals: world.所有传送门,
    },
    rules: { getPositionAvailable: () => available },
    random() {
      check();
      const value = Reflect.apply(runtime.state.game.prng, undefined, []);
      check();
      return value;
    },
    presentation: {
      getDraw: () => () => {
        check();
        runtime.rules.renderer.绘制.call(undefined);
        check();
      },
    },
    notifications: {
      getAddLog:
        () =>
        (...args) => {
          check();
          runtime.rules.notifications.添加日志.call(undefined, ...args);
          check();
        },
    },
  };
  const available = (x, y, considerPlayer = false, ignoreMonsters = false) => {
    check();
    if (!integer(x) || !integer(y) || x >= size || y >= size) return false;
    for (const body of directory.list())
      if (
        (considerPlayer && body.position.x === x && body.position.y === y) ||
        body.activePets.some((pet) => pet.x === x && pet.y === y)
      )
        return false;
    return isPositionAvailable(actor, placement, x, y, considerPlayer, ignoreMonsters);
  };
  const refresh = (name) => {
    check();
    const callback = domains.effects[name](actor);
    check();
    Reflect.apply(callback, undefined, []);
    check();
  };
  state.busy++;
  try {
    const used = useFishingNet(actor, item, {
      actor: {
        assertActor(selectedActor) {
          if (selectedActor !== actor) throw new TypeError('Fishing net belongs to another actor');
          check();
        },
        inventory: {
          destroy(selectedActor, selectedId, direct) {
            if (selectedActor !== actor || selectedId !== id || quantity !== 1 || direct !== true)
              throw new TypeError('Fishing-net destruction does not match its original stack');
            payment();
            destroyActorInventoryItem(runtime, actor, id, true);
            if (
              !graphCurrent() ||
              inventory.has(id) ||
              item.唯一标识 !== null ||
              item.堆叠数量 !== 0 ||
              own(item, '自定义数据') !== data ||
              !nativeMap(data) ||
              data.size !== 0 ||
              [...equipment.values()].includes(item)
            )
              throw new TypeError('Fishing-net native destruction was refused');
            destroyed = true;
            releaseItemContext(item, actor);
          },
          refresh(selectedActor) {
            if (selectedActor !== actor) throw new TypeError('Foreign fishing-net actor');
            refresh('getRefreshInventory');
          },
        },
        equipment: {
          refresh(selectedActor) {
            if (selectedActor !== actor) throw new TypeError('Foreign fishing-net actor');
            refresh('getRefreshEquipment');
          },
        },
        notify(selectedActor, message, level) {
          if (selectedActor !== actor) throw new TypeError('Foreign fishing-net actor');
          if (placed) payment();
          else check();
          if (actor === getLocalActor(runtime))
            runtime.rules.notifications.显示通知.call(undefined, message, level);
          else runtime.events?.emit?.('actor:notification', { id: actor.id, message, level });
          check();
        },
        render() {
          check();
          runtime.rules.renderer.绘制.call(undefined);
          check();
        },
      },
      placement: {
        isAvailable(selectedActor, x, y) {
          if (selectedActor !== actor) throw new TypeError('Foreign fishing-net actor');
          return available(x, y, false, false);
        },
        placeItem(trap, x, y) {
          check();
          if (!created.has(trap)) throw new TypeError('Unknown native fishing-net draft');
          const draft = created.get(trap),
            result = placeItemInCell(placement, trap, x, y, runtime.data.单元格类型.物品);
          check();
          if (!result) return false;
          createSource(runtime, trap, floor, x, y, { draft });
          placed++;
          return true;
        },
      },
      types: {
        createNetTrap(selectedActor, configuration) {
          if (selectedActor !== actor) throw new TypeError('Foreign fishing-net actor');
          check();
          const trap = new runtime.types.渔网陷阱(configuration),
            draft = { runtime, retired: true, draft: true };
          sources.set(trap, draft);
          created.set(trap, draft);
          check();
          return trap;
        },
      },
    });
    check();
    return {
      used: used === true,
      ...(used ? { placed, remaining: quantity - 1 } : { code: 'PLACEMENT_REFUSED' }),
    };
  } finally {
    state.busy--;
  }
}
