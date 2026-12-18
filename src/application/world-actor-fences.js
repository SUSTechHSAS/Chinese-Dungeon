import { ActorDirectory } from '../core/player-directory.js';
import { isWorldActor } from './actor-rules.js';
import { getItemOwner } from '../features/items/ownership.js';
import { isLocalFenceInteractionTarget } from './fences.js';
import { tryInteractFence } from '../features/world/fences.js';
import { getWorldFloorEpoch } from './world-floor-lifetime.js';
import { markLocalIlluminationStale } from './lighting.js';
import { runtimeDateNow } from './runtime-clock.js';

const active = new WeakSet();
const kinds = ['木栅栏', '石栅栏', '铁栅栏'];
const mapGet = Map.prototype.get,
  mapSet = Map.prototype.set,
  mapHas = Map.prototype.has;
const mapIterator = Map.prototype[Symbol.iterator];
const own = (value, key) => {
  const field = value && Object.getOwnPropertyDescriptor(value, key);
  return field && Object.hasOwn(field, 'value') ? field.value : undefined;
};
const writableOwn = (value, key) => {
  const field = value && Object.getOwnPropertyDescriptor(value, key);
  return field && Object.hasOwn(field, 'value') && field.writable ? field : null;
};
const counter = (value) => Number.isSafeInteger(value) && value >= 0;
const rejection = (code = 'INVALID_FENCE_SOURCE') => ({ used: false, code });

function nativeMap(value) {
  return (
    value instanceof Map &&
    Object.getPrototypeOf(value) === Map.prototype &&
    !Object.hasOwn(value, 'size') &&
    value.get === mapGet &&
    value.set === mapSet &&
    value[Symbol.iterator] === mapIterator
  );
}

/** Constructor provenance is read-only; this never invokes the local-only fence adapter. */
export function nativeWorldFenceKind(runtime, item) {
  if (!item || !isLocalFenceInteractionTarget(runtime, item)) return null;
  const Base = runtime.types.栅栏,
    Item = runtime.types.物品;
  if (
    typeof Base !== 'function' ||
    typeof Item !== 'function' ||
    Object.getPrototypeOf(Base.prototype) !== Item.prototype
  )
    return null;
  for (const kind of kinds) {
    const Type = runtime.types[kind];
    if (
      typeof Type === 'function' &&
      Object.getPrototypeOf(Type.prototype) === Base.prototype &&
      Object.getPrototypeOf(item) === Type.prototype &&
      item.尝试互动 === Base.prototype.尝试互动 &&
      item.移除自身 === Base.prototype.移除自身 &&
      item.当被收集 === Base.prototype.当被收集
    )
      return kind;
  }
  return null;
}

export function isWorldFenceBusy(runtime) {
  return active.has(runtime);
}

function captureActor(runtime, actor) {
  const directory = runtime.players,
    state = runtime.state;
  if (
    !(directory instanceof ActorDirectory) ||
    !isWorldActor(runtime, actor) ||
    !directory.has(actor.id) ||
    directory.require(actor.id) !== actor ||
    runtime.disposed ||
    state.network?.联机模式 ||
    directory.localIsObserver !== true ||
    !runtime.nativeHost ||
    runtime.nativeHost.closed
  )
    return null;
  const world = state.world,
    game = state.game,
    types = runtime.types,
    rules = runtime.rules;
  const data = runtime.data,
    platform = runtime.platform,
    host = runtime.nativeHost;
  const dungeon = world.地牢,
    size = world.地牢大小,
    floor = world.当前层数;
  const attributes = actor.attributes,
    position = actor.position,
    epoch = getWorldFloorEpoch(runtime);
  const cellTypes = data.单元格类型,
    itemType = cellTypes.物品;
  const Cell = types.单元格,
    moveDirection = rules.pathfinding.获取移动方向;
  const lock = writableOwn(attributes, '允许移动');
  if (
    !Number.isSafeInteger(size) ||
    size < 1 ||
    size > 512 ||
    !Array.isArray(dungeon) ||
    typeof Cell !== 'function' ||
    typeof moveDirection !== 'function' ||
    !lock ||
    lock.value !== 0
  )
    return null;
  let live = true;
  const current = () => {
    if (!live) return false;
    const valid =
      !runtime.disposed &&
      runtime.state === state &&
      state.world === world &&
      state.game === game &&
      !state.network?.联机模式 &&
      runtime.players === directory &&
      directory.has(actor.id) &&
      directory.require(actor.id) === actor &&
      isWorldActor(runtime, actor) &&
      actor.attributes === attributes &&
      actor.position === position &&
      runtime.types === types &&
      types.单元格 === Cell &&
      runtime.rules === rules &&
      runtime.data === data &&
      data.单元格类型 === cellTypes &&
      cellTypes.物品 === itemType &&
      runtime.platform === platform &&
      runtime.nativeHost === host &&
      !host.closed &&
      world.地牢 === dungeon &&
      world.地牢大小 === size &&
      world.当前层数 === floor &&
      getWorldFloorEpoch(runtime) === epoch;
    if (!valid) live = false;
    return valid;
  };
  return {
    runtime,
    actor,
    directory,
    world,
    dungeon,
    size,
    floor,
    attributes,
    position,
    Cell,
    types,
    rules,
    itemType,
    moveDirection,
    current,
  };
}

function captureSource(frame, item) {
  const kind = nativeWorldFenceKind(frame.runtime, item),
    x = own(item, 'x'),
    y = own(item, 'y');
  const uid = own(item, '唯一标识'),
    data = own(item, '自定义数据');
  const row = frame.dungeon[y],
    cell = row?.[x];
  if (
    !kind ||
    !Number.isSafeInteger(x) ||
    !Number.isSafeInteger(y) ||
    x < 0 ||
    y < 0 ||
    x >= frame.size ||
    y >= frame.size ||
    typeof uid !== 'symbol' ||
    !nativeMap(data) ||
    !counter(mapGet.call(data, '当前回合')) ||
    !counter(mapGet.call(data, '所需回合')) ||
    own(item, '类型') !== '地形' ||
    own(item, '能否拾起') !== false ||
    own(item, '是否正常物品') !== false ||
    own(item, '阻碍怪物') !== true ||
    own(item, '已装备') !== false ||
    own(item, '装备槽位') !== null ||
    getItemOwner(item) !== undefined ||
    Object.getPrototypeOf(cell ?? {}) !== frame.Cell.prototype ||
    own(cell, 'x') !== x ||
    own(cell, 'y') !== y ||
    own(cell, '关联物品') !== item ||
    !writableOwn(cell, '关联物品') ||
    !writableOwn(cell, '类型') ||
    Math.max(Math.abs(frame.position.x - x), Math.abs(frame.position.y - y)) > 1 ||
    frame.world.所有计时器.includes(item)
  )
    return null;
  const prototype = Object.getPrototypeOf(item),
    methods = new Map();
  for (let cursor = prototype; cursor && cursor !== Object.prototype; cursor = Object.getPrototypeOf(cursor))
    for (const key of Reflect.ownKeys(cursor)) {
      const field = Object.getOwnPropertyDescriptor(cursor, key);
      if (key !== 'constructor' && typeof field.value === 'function' && !methods.has(key))
        methods.set(key, field.value);
    }
  for (const [key, method] of methods) if (item[key] !== method) return null;
  const fields = new Map(
    [
      '类型',
      '名称',
      '图标',
      '显示图标',
      '颜色索引',
      '能否拾起',
      '是否正常物品',
      '阻碍怪物',
      '已装备',
      '装备槽位',
      '堆叠数量',
      '最大堆叠数量',
    ].map((key) => [key, item[key]]),
  );
  return {
    item,
    kind,
    x,
    y,
    uid,
    data,
    row,
    cell,
    prototype,
    methods,
    fields,
    cellType: cell.类型,
    monster: cell.关联怪物,
    background: cell.背景类型,
    expected: new Map(data),
  };
}

/** Native MOVE bumps and original F selection share one reviewed dismantling kernel. */
export function interactWorldActorFence(runtime, actor, item, { processTurn } = {}) {
  const frame = captureActor(runtime, actor),
    source = frame && captureSource(frame, item);
  if (!frame || !source) return rejection();
  if (active.has(runtime)) return rejection('FENCE_BUSY');
  const original = mapGet.call(source.data, '当前回合'),
    required = mapGet.call(source.data, '所需回合');
  const partial = original < required;
  if (partial && typeof processTurn !== 'function') return rejection('NO_WORLD_TURN');
  const origin = { ...frame.position },
    originCell = frame.dungeon[origin.y]?.[origin.x];
  if (Object.getPrototypeOf(originCell ?? {}) !== frame.Cell.prototype) return rejection();
  let synchronous = true,
    progressed = false,
    removed = false,
    turnDue = false;
  const expired = new TypeError('Native fence source or actor generation changed');
  const check = () => {
    const association = writableOwn(source.cell, '关联物品'),
      cellType = writableOwn(source.cell, '类型');
    if (
      !synchronous ||
      !frame.current() ||
      frame.position.x !== origin.x ||
      frame.position.y !== origin.y ||
      frame.dungeon[origin.y]?.[origin.x] !== originCell ||
      frame.dungeon[source.y] !== source.row ||
      source.row[source.x] !== source.cell ||
      nativeWorldFenceKind(runtime, item) !== source.kind ||
      Object.getPrototypeOf(item) !== source.prototype ||
      own(item, '唯一标识') !== source.uid ||
      own(item, 'x') !== source.x ||
      own(item, 'y') !== source.y ||
      own(item, '自定义数据') !== source.data ||
      getItemOwner(item) !== undefined ||
      !nativeMap(source.data) ||
      source.data.size !== source.expected.size ||
      !association ||
      !cellType ||
      source.cell.关联怪物 !== source.monster ||
      source.cell.背景类型 !== source.background ||
      frame.world.所有计时器.includes(item)
    )
      throw expired;
    const progress = mapGet.call(source.data, '当前回合');
    if (partial && !progressed && progress === original + 1) {
      progressed = true;
      source.expected.set('当前回合', progress);
    }
    for (const [key, value] of source.expected)
      if (!mapHas.call(source.data, key) || !Object.is(mapGet.call(source.data, key), value)) throw expired;
    for (const [key, value] of source.fields) if (!Object.is(item[key], value)) throw expired;
    for (const [key, method] of source.methods) if (item[key] !== method) throw expired;
    if (association.value !== item) {
      if (
        partial ||
        association.value !== null ||
        cellType.value !== (source.cellType === frame.itemType ? null : source.cellType)
      )
        throw expired;
      removed = true;
    } else if (removed || cellType.value !== source.cellType) throw expired;
  };
  const selected = (value) => {
    if (value !== actor) throw expired;
    check();
  };
  const unlocked = () => {
    const lock = writableOwn(frame.attributes, '允许移动');
    if (!lock || lock.value !== 0) throw expired;
  };
  const ports = {
    assertActor: selected,
    world: { dungeon: frame.dungeon },
    data: { cellTypes: { item: frame.itemType } },
    pathfinding: {
      getMoveDirection(value) {
        selected(value);
        return (...args) => {
          check();
          if (frame.rules.pathfinding.获取移动方向 !== frame.moveDirection) throw expired;
          const direction = Reflect.apply(frame.moveDirection, undefined, args);
          check();
          return direction;
        };
      },
    },
    effects: {
      getNotify(value) {
        selected(value);
        return (content, type) => {
          check();
          unlocked();
          runtime.events?.emit?.('actor:notification', { id: actor.id, content, type });
          check();
          // A listener may have opened another interaction while showing the notification.
          unlocked();
        };
      },
      getRender: () => () => {
        check();
        markLocalIlluminationStale(runtime);
      },
    },
    now: () => runtimeDateNow(runtime),
    turns: {
      process(value) {
        selected(value);
        unlocked();
        if (!partial || !progressed || turnDue) throw expired;
        turnDue = true;
      },
    },
  };
  active.add(runtime);
  try {
    check();
    const used = tryInteractFence(actor, item, ports);
    check();
    if (used === true && partial && (!progressed || !turnDue)) throw expired;
    if (used === true && !partial && !removed) throw expired;
    // A world turn may remove this fence, replace the floor or kill the actor. Validate before it.
    synchronous = false;
    if (turnDue) processTurn(actor);
    return { used: used === true, ...(turnDue ? { inProgress: true } : {}) };
  } catch (error) {
    if (error === expired) return rejection('STALE_FENCE_SOURCE');
    throw error;
  } finally {
    synchronous = false;
    active.delete(runtime);
  }
}
