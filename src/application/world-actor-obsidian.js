import { ActorDirectory } from '../core/player-directory.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor, itemDomainsFor } from './actor-rules.js';
import { getLocalItemLifecycleDomain } from './item-lifecycle.js';
import { collectActorInventoryItem, destroyActorInventoryItem } from './player-items.js';
import {
  bindItemContext,
  getItemOwner,
  hasItemContextDomains,
  releaseItemContext,
} from '../features/items/ownership.js';
import {
  removeObsidian,
  tryInteractObsidian,
  updateObsidian,
  useObsidianBlock,
} from '../features/items/obsidian.js';
import { findMazeDungeonPlacement } from '../features/world/maze-dungeon-placement.js';
import { markLocalIlluminationStale } from './lighting.js';

const states = new WeakMap(),
  actionBusy = new WeakSet();
const sourceMethods = ['使用', '尝试互动', '更新倒计时', '移除自身'];
const baseMethods = ['安全销毁', '取消装备', '当被收集', '可堆叠于', '比较自定义数据', '获取名称'];
const integer = (value, minimum = 0) => Number.isSafeInteger(value) && value >= minimum;
const rejection = (code) => ({ used: false, code });

function stateFor(runtime) {
  if (!states.has(runtime)) {
    const state = {
      active: true,
      sources: new WeakMap(),
      portables: new WeakMap(),
      known: new WeakSet(),
      retired: new WeakSet(),
      readonly: new WeakSet(),
      drafts: new WeakSet(),
      executing: new WeakSet(),
      timersRunning: 0,
      turning: false,
    };
    states.set(runtime, state);
    runtime.onDispose?.(() => {
      state.active = false;
    });
  }
  return states.get(runtime);
}

/** Recognition is deliberately weaker than permission to execute native methods. */
export function nativeObsidianKind(runtime, item) {
  return item && Object.getPrototypeOf(item) === runtime.types.黑曜石?.prototype ? '黑曜石' : null;
}

/** The existing native constructor marker can retire a reference even after its prototype changes. */
export function trackWorldActorObsidianReference(runtime, item) {
  const state = stateFor(runtime);
  state.known.add(item);
  if (runtime.state.network?.联机模式) state.readonly.add(item);
}

/** Old, overridden and client-only references must never regain the legacy local path. */
export function routesWorldActorObsidian(runtime, item) {
  if (!item || (typeof item !== 'object' && typeof item !== 'function')) return false;
  const state = states.get(runtime),
    native = nativeObsidianKind(runtime, item) !== null;
  const known =
    state?.known.has(item) === true ||
    state?.sources.has(item) === true ||
    state?.portables.has(item) === true ||
    state?.retired.has(item) === true ||
    state?.readonly.has(item) === true;
  if ((native || known) && runtime.state.network?.联机模式) stateFor(runtime).readonly.add(item);
  return (
    (native && runtime.players instanceof ActorDirectory) ||
    known ||
    (native && runtime.state.network?.联机模式 === true)
  );
}

export function isWorldObsidianBusy(runtime) {
  return actionBusy.has(runtime) || (states.get(runtime)?.timersRunning ?? 0) > 0;
}

function nativeMap(value) {
  if (
    !(value instanceof Map) ||
    Object.getPrototypeOf(value) !== Map.prototype ||
    Reflect.ownKeys(Object.getOwnPropertyDescriptors(value)).length !== 0
  )
    return false;
  try {
    Map.prototype.has.call(value, null);
    return true;
  } catch {
    return false;
  }
}
function nativeSet(value) {
  if (
    !(value instanceof Set) ||
    Object.getPrototypeOf(value) !== Set.prototype ||
    Reflect.ownKeys(Object.getOwnPropertyDescriptors(value)).length !== 0
  )
    return false;
  try {
    Set.prototype.has.call(value, null);
    return true;
  } catch {
    return false;
  }
}
function plainFields(value) {
  if (!value || typeof value !== 'object') return null;
  const fields = Object.getOwnPropertyDescriptors(value);
  return Reflect.ownKeys(fields).every((key) => Object.hasOwn(fields[key], 'value')) ? fields : null;
}
function nativeArray(value) {
  return Array.isArray(value) && Object.getPrototypeOf(value) === Array.prototype && !!plainFields(value);
}
function sameArray(value, expected) {
  return (
    nativeArray(value) &&
    value.length === expected.length &&
    expected.every((entry, index) => value[index] === entry)
  );
}
function sameMap(value, expected) {
  return (
    nativeMap(value) &&
    value.size === expected.size &&
    [...expected].every(([key, entry]) => value.get(key) === entry)
  );
}
function nativeMethods(runtime, item) {
  const type = runtime.types.黑曜石,
    prototype = type?.prototype,
    base = runtime.types.物品?.prototype;
  return (
    !!prototype &&
    !!base &&
    nativeObsidianKind(runtime, item) !== null &&
    Object.getPrototypeOf(prototype) === base &&
    Object.getOwnPropertyDescriptor(prototype, 'constructor')?.value === type &&
    sourceMethods.every((key) => {
      const method = Object.getOwnPropertyDescriptor(prototype, key)?.value;
      return !Object.hasOwn(item, key) && typeof method === 'function' && item[key] === method;
    }) &&
    baseMethods.every((key) => {
      const method = Object.getOwnPropertyDescriptor(base, key)?.value;
      return !Object.hasOwn(item, key) && typeof method === 'function' && item[key] === method;
    })
  );
}
function shape(runtime, item, portable) {
  return (
    nativeMethods(runtime, item) &&
    !!plainFields(item) &&
    nativeMap(item.自定义数据) &&
    typeof item.唯一标识 === 'symbol' &&
    integer(item.堆叠数量, 1) &&
    integer(item.最大堆叠数量, 1) &&
    typeof item.强化 === 'boolean' &&
    item.能否拾起 === portable &&
    item.是否正常物品 === portable &&
    item.阻碍怪物 === true &&
    item.是否隐藏 === false &&
    item.是否为隐藏物品 === false &&
    (portable ? item.类型 === '工具' : item.类型 === '地形') &&
    integer(item.自定义数据.get('互动次数')) &&
    integer(item.自定义数据.get('怪物接触回合')) &&
    item.自定义数据.get('怪物接触回合') < Number.MAX_SAFE_INTEGER &&
    (!item.自定义数据.has('静默回合') || integer(item.自定义数据.get('静默回合')))
  );
}
function registered(runtime, actor) {
  const directory = runtime.players;
  return (
    !runtime.disposed &&
    stateFor(runtime).active &&
    directory instanceof ActorDirectory &&
    actor != null &&
    directory.has(actor.id) &&
    directory.require(actor.id) === actor &&
    (actor === directory.local ? !directory.localIsObserver : isWorldActor(runtime, actor))
  );
}
function authority(runtime) {
  return (
    !runtime.disposed &&
    stateFor(runtime).active &&
    !runtime.state.network?.联机模式 &&
    runtime.players instanceof ActorDirectory &&
    (runtime.players.localIsObserver !== true || (!!runtime.nativeHost && !runtime.nativeHost.closed))
  );
}
function captureWorld(runtime) {
  if (!authority(runtime)) return null;
  const world = runtime.state.world,
    dungeon = world.地牢,
    size = world.地牢大小;
  if (
    !integer(size, 1) ||
    !integer(world.当前层数) ||
    !nativeArray(dungeon) ||
    dungeon.length !== size ||
    dungeon.some((row) => !nativeArray(row) || row.length !== size) ||
    !nativeArray(world.所有计时器) ||
    (world.所有地牢层 !== undefined && !nativeMap(world.所有地牢层))
  )
    return null;
  const prototype = runtime.types.黑曜石?.prototype,
    basePrototype = runtime.types.物品?.prototype;
  if (!prototype || !basePrototype) return null;
  const methods = [
    ...sourceMethods.map((key) => ({
      prototype,
      key,
      value: Object.getOwnPropertyDescriptor(prototype, key)?.value,
    })),
    ...baseMethods.map((key) => ({
      prototype: basePrototype,
      key,
      value: Object.getOwnPropertyDescriptor(basePrototype, key)?.value,
    })),
  ];
  if (methods.some((entry) => typeof entry.value !== 'function')) return null;
  return {
    runtime,
    state: runtime.state,
    directory: runtime.players,
    world,
    dungeon,
    size,
    floor: world.当前层数,
    cache: world.所有地牢层,
    type: runtime.types.黑曜石,
    base: runtime.types.物品,
    prototype,
    basePrototype,
    methods,
  };
}
function worldCurrent(frame) {
  const { runtime, world } = frame;
  return (
    authority(runtime) &&
    runtime.state === frame.state &&
    runtime.players === frame.directory &&
    runtime.state.world === world &&
    world.地牢 === frame.dungeon &&
    world.当前层数 === frame.floor &&
    world.地牢大小 === frame.size &&
    world.所有地牢层 === frame.cache &&
    runtime.types.黑曜石 === frame.type &&
    runtime.types.物品 === frame.base &&
    frame.type.prototype === frame.prototype &&
    frame.base.prototype === frame.basePrototype &&
    frame.methods.every(
      (entry) => Object.getOwnPropertyDescriptor(entry.prototype, entry.key)?.value === entry.value,
    )
  );
}
function checkWorld(frame) {
  if (!worldCurrent(frame)) throw new TypeError('Obsidian world generation changed');
}
function setTimers(frame, next) {
  checkWorld(frame);
  if (!nativeArray(next)) throw new TypeError('Obsidian timers must be an original instance list');
  frame.world.所有计时器 = next;
  const cached = frame.cache?.get(frame.floor);
  if (cached?.地牢数组 === frame.dungeon) cached.所有计时器 = next;
}
function floors(frame) {
  const result = [{ floor: frame.floor, dungeon: frame.dungeon, timers: frame.world.所有计时器 }];
  if (frame.cache)
    for (const [floor, entry] of frame.cache) {
      if (!plainFields(entry) || !nativeArray(entry.地牢数组) || !nativeArray(entry.所有计时器)) return null;
      if (entry.地牢数组 === frame.dungeon) {
        // The active floor owns its live timer list; an older cache alias is refreshed on departure.
        if (floor !== frame.floor) return null;
      } else result.push({ floor, dungeon: entry.地牢数组, timers: entry.所有计时器 });
    }
  return result;
}
const identity = (item) => Object.getOwnPropertyDescriptor(item ?? {}, '唯一标识')?.value;
function privateAlias(frame, item, permittedActor = null) {
  const bodies = frame.directory.list();
  if (frame.directory.localIsObserver) bodies.push(frame.directory.local);
  for (const body of bodies) {
    if (!nativeMap(body.inventory) || !nativeMap(body.equipment) || !nativeArray(body.activePets))
      return true;
    for (const [id, entry] of body.inventory)
      if (
        (entry === item || identity(entry) === item.唯一标识) &&
        !(body === permittedActor && entry === item && id === item.唯一标识)
      )
        return true;
    for (const entry of body.equipment.values())
      if (
        (entry === item || identity(entry) === item.唯一标识) &&
        !(body === permittedActor && entry === item && body.inventory.get(item.唯一标识) === item)
      )
        return true;
    for (const pet of [...body.inventory.values(), ...body.activePets]) {
      if (body.activePets.includes(item)) return true;
      if (typeof frame.runtime.types.宠物 !== 'function' || !(pet instanceof frame.runtime.types.宠物))
        continue;
      const data = Object.getOwnPropertyDescriptor(pet, '自定义数据')?.value;
      if (!nativeMap(data) || !data.has('装备')) continue;
      const equipment = plainFields(data.get('装备'));
      if (
        !equipment ||
        Reflect.ownKeys(equipment).some(
          (slot) => equipment[slot].value === item || identity(equipment[slot].value) === item.唯一标识,
        )
      )
        return true;
    }
  }
  return false;
}
/** A UID never authorizes a different floor/timer/private instance. Scan only on admission. */
function graphContains(frame, item, placed) {
  const records = floors(frame);
  if (!records) return false;
  let cells = 0,
    timers = 0;
  for (const record of records) {
    for (let y = 0; y < record.dungeon.length; y++) {
      const row = record.dungeon[y];
      if (!nativeArray(row)) return false;
      for (let x = 0; x < row.length; x++) {
        const fields = plainFields(row[x]);
        if (!fields) return false;
        const entry = fields.关联物品?.value;
        if (entry === item || (entry && identity(entry) === item.唯一标识)) {
          if (!placed || entry !== item || record.dungeon !== frame.dungeon || x !== item.x || y !== item.y)
            return false;
          cells++;
        }
      }
    }
    for (const entry of record.timers)
      if (entry === item || identity(entry) === item.唯一标识) {
        if (!placed || entry !== item || record.dungeon !== frame.dungeon) return false;
        timers++;
      }
  }
  return cells === (placed ? 1 : 0) && timers === (placed ? 1 : 0);
}
function rememberSource(frame, item) {
  const { runtime } = frame,
    state = stateFor(runtime),
    previous = state.sources.get(item);
  if (previous)
    return previous.state === frame.state &&
      previous.world === frame.world &&
      previous.directory === frame.directory &&
      previous.dungeon === frame.dungeon &&
      previous.floor === frame.floor &&
      previous.type === frame.type &&
      previous.base === frame.base &&
      sourceCurrent(previous)
      ? previous
      : null;
  if (
    state.readonly.has(item) ||
    state.retired.has(item) ||
    !shape(runtime, item, false) ||
    getItemOwner(item) ||
    item.已装备 ||
    item.装备槽位 !== null ||
    !integer(item.x) ||
    !integer(item.y) ||
    item.x >= frame.size ||
    item.y >= frame.size ||
    frame.dungeon[item.y]?.[item.x]?.关联物品 !== item ||
    privateAlias(frame, item) ||
    !graphContains(frame, item, true)
  )
    return null;
  const record = {
    ...frame,
    item,
    fields: plainFields(item),
    data: item.自定义数据,
    id: item.唯一标识,
    x: item.x,
    y: item.y,
    cell: frame.dungeon[item.y][item.x],
  };
  state.sources.set(item, record);
  return record;
}
function sourceCurrent(record) {
  const { runtime, item } = record,
    state = stateFor(runtime);
  return (
    worldCurrent(record) &&
    !state.retired.has(item) &&
    !state.readonly.has(item) &&
    shape(runtime, item, false) &&
    !getItemOwner(item) &&
    item.唯一标识 === record.id &&
    fieldsCurrent(item, record.fields) &&
    item.自定义数据 === record.data &&
    item.x === record.x &&
    item.y === record.y &&
    record.dungeon[record.y]?.[record.x] === record.cell &&
    record.cell.关联物品 === item &&
    nativeArray(record.world.所有计时器) &&
    record.world.所有计时器.filter((entry) => entry === item).length === 1 &&
    !record.world.所有计时器.some((entry) => entry !== item && identity(entry) === record.id) &&
    (!record.cache?.has(record.floor) || record.cache.get(record.floor)?.地牢数组 === record.dungeon) &&
    !privateAlias(record, item)
  );
}
function dormantSource(runtime, item) {
  const record = states.get(runtime)?.sources.get(item);
  if (
    !record ||
    !authority(runtime) ||
    runtime.state !== record.state ||
    runtime.state.world !== record.world ||
    runtime.players !== record.directory ||
    runtime.types.黑曜石 !== record.type ||
    runtime.types.物品 !== record.base ||
    !nativeMap(record.world.所有地牢层) ||
    record.world.所有地牢层 !== record.cache ||
    !shape(runtime, item, false) ||
    getItemOwner(item) ||
    !fieldsCurrent(item, record.fields) ||
    !record.methods.every(
      (entry) => Object.getOwnPropertyDescriptor(entry.prototype, entry.key)?.value === entry.value,
    ) ||
    item.唯一标识 !== record.id ||
    item.自定义数据 !== record.data ||
    item.x !== record.x ||
    item.y !== record.y
  )
    return false;
  const cached = record.cache.get(record.floor);
  return (
    record.world.地牢 !== record.dungeon &&
    cached?.地牢数组 === record.dungeon &&
    record.dungeon[record.y]?.[record.x] === record.cell &&
    record.cell.关联物品 === item &&
    nativeArray(cached.所有计时器) &&
    cached.所有计时器.filter((entry) => entry === item).length === 1 &&
    !privateAlias(record, item)
  );
}
function snapshotItem(item) {
  const fields = plainFields(item);
  if (!fields || !nativeMap(item.自定义数据)) return null;
  return { item, fields, data: item.自定义数据, values: new Map(item.自定义数据), quantity: item.堆叠数量 };
}
function fieldsCurrent(item, fields, quantity = fields.堆叠数量?.value) {
  return Reflect.ownKeys(fields)
    .filter((key) => key !== '显示元素')
    .every((key) => {
      const field = Object.getOwnPropertyDescriptor(item, key);
      return (
        field &&
        Object.hasOwn(field, 'value') &&
        Object.is(field.value, key === '堆叠数量' ? quantity : fields[key].value)
      );
    });
}
function itemCurrent(record, quantity = record.quantity, values = record.values) {
  if (!record) return false;
  const { item, fields } = record;
  return (
    nativeMap(record.data) &&
    item.自定义数据 === record.data &&
    sameMap(record.data, values) &&
    fieldsCurrent(item, fields, quantity)
  );
}
function captureActor(frame, actor) {
  if (
    !registered(frame.runtime, actor) ||
    !nativeMap(actor.inventory) ||
    !nativeMap(actor.equipment) ||
    !nativeArray(actor.activePets) ||
    !nativeMap(actor.petStatuses) ||
    !nativeArray(actor.statuses) ||
    !integer(actor.inventoryCapacity) ||
    !(actor.attributes.当前生命值 > 0) ||
    actor.attributes.允许移动 !== 0 ||
    !integer(actor.position.x) ||
    !integer(actor.position.y) ||
    actor.position.x >= frame.size ||
    actor.position.y >= frame.size
  )
    return null;
  const records = new Map([...actor.inventory.values()].map((item) => [item, snapshotItem(item)]));
  const base = frame.runtime.types.物品.prototype;
  const names = ['物品', '药水类', '武器类', '卷轴类', '万能钥匙', '金币', '钥匙'].map(
    (name) => frame.runtime.types[name]?.prototype.获取名称,
  );
  if (
    [...records.values()].some(
      (record) =>
        !record ||
        !(record.item instanceof frame.runtime.types.物品) ||
        !integer(record.quantity, 1) ||
        typeof record.item.唯一标识 !== 'symbol' ||
        (getItemOwner(record.item) && getItemOwner(record.item) !== actor) ||
        record.item.可堆叠于 !== base.可堆叠于 ||
        record.item.比较自定义数据 !== base.比较自定义数据 ||
        !names.includes(record.item.获取名称),
    ) ||
    [...actor.inventory].some(([id, entry]) => id !== entry.唯一标识) ||
    [...actor.equipment].some(
      ([slot, entry]) =>
        actor.inventory.get(entry?.唯一标识) !== entry || entry.装备槽位 !== slot || !entry.已装备,
    )
  )
    return null;
  return {
    ...frame,
    actor,
    attributes: actor.attributes,
    position: actor.position,
    x: actor.position.x,
    y: actor.position.y,
    inventory: actor.inventory,
    equipment: actor.equipment,
    pets: actor.activePets,
    petStatuses: actor.petStatuses,
    statuses: actor.statuses,
    capacity: actor.inventoryCapacity,
    expectedInventory: new Map(actor.inventory),
    expectedEquipment: new Map(actor.equipment),
    records,
  };
}
function actorCurrent(frame) {
  const { runtime, actor } = frame;
  return (
    worldCurrent(frame) &&
    registered(runtime, actor) &&
    actor.attributes === frame.attributes &&
    actor.position === frame.position &&
    actor.position.x === frame.x &&
    actor.position.y === frame.y &&
    actor.inventory === frame.inventory &&
    actor.equipment === frame.equipment &&
    actor.activePets === frame.pets &&
    actor.petStatuses === frame.petStatuses &&
    actor.statuses === frame.statuses &&
    actor.inventoryCapacity === frame.capacity &&
    actor.attributes.当前生命值 > 0 &&
    actor.attributes.允许移动 === 0
  );
}
function inventoryCurrent(frame, changed = null, quantity = undefined) {
  return (
    sameMap(frame.inventory, frame.expectedInventory) &&
    sameMap(frame.equipment, frame.expectedEquipment) &&
    [...frame.records].every(([item, record]) =>
      itemCurrent(record, item === changed ? quantity : record.quantity),
    )
  );
}
function inventoryDomain(runtime, actor) {
  return actor === getLocalActor(runtime)
    ? getLocalItemLifecycleDomain(runtime).ports
    : itemDomainsFor(runtime, actor)?.inventory;
}
function bindPortable(runtime, actor, item) {
  const domain = inventoryDomain(runtime, actor);
  if (!domain || (getItemOwner(item) && getItemOwner(item) !== actor)) return false;
  if (!getItemOwner(item)) bindItemContext(item, actor, { inventory: domain });
  return hasItemContextDomains(item, actor, { inventory: domain });
}
function rememberPortable(frame, actor, item) {
  const state = stateFor(frame.runtime),
    previous = state.portables.get(item);
  if (
    previous &&
    (previous.state !== frame.state ||
      previous.world !== frame.world ||
      previous.directory !== frame.directory ||
      previous.data !== item.自定义数据 ||
      previous.id !== item.唯一标识 ||
      previous.type !== frame.type ||
      previous.base !== frame.base ||
      !previous.methods.every(
        (entry) => Object.getOwnPropertyDescriptor(entry.prototype, entry.key)?.value === entry.value,
      ))
  )
    return false;
  if (
    previous?.actor === actor &&
    (previous.inventory !== actor.inventory || previous.equipment !== actor.equipment)
  )
    return false;
  if (
    previous &&
    previous.actor !== actor &&
    (!nativeMap(previous.inventory) ||
      !nativeMap(previous.equipment) ||
      [...previous.inventory.values(), ...previous.equipment.values()].includes(item))
  )
    return false;
  if (!previous || previous.actor !== actor)
    state.portables.set(item, {
      state: frame.state,
      world: frame.world,
      directory: frame.directory,
      actor,
      inventory: actor.inventory,
      equipment: actor.equipment,
      data: item.自定义数据,
      id: item.唯一标识,
      type: frame.type,
      base: frame.base,
      methods: frame.methods,
    });
  return true;
}
function warn(runtime, error) {
  try {
    runtime.platform?.console?.warn?.('Obsidian presentation observer failed', error);
  } catch {}
}
function present(frame, check, callback) {
  check();
  try {
    callback();
  } catch (error) {
    warn(frame.runtime, error);
  }
  check();
}
function notice(runtime, actor, message, level) {
  if (actor === getLocalActor(runtime) && !runtime.players.localIsObserver)
    runtime.rules.notifications.显示通知.call(void 0, message, level);
  else runtime.events?.emit?.('actor:notification', { id: actor.id, message, level });
}
function sharedNotice(frame, message, level) {
  for (const actor of frame.directory.list()) {
    checkWorld(frame);
    if (!registered(frame.runtime, actor)) continue;
    try {
      notice(frame.runtime, actor, message, level);
    } catch (error) {
      warn(frame.runtime, error);
    }
    checkWorld(frame);
  }
}
function worldPorts(frame, source, check, onRemoved) {
  const world = {};
  let removal = null,
    finished = false;
  const removalCurrent = () => {
    checkWorld(frame);
    const cell = frame.dungeon[removal.y]?.[removal.x];
    const expectedType =
      removal.cell.类型?.value === frame.runtime.data.单元格类型.物品 ? null : removal.cell.类型?.value;
    if (
      !itemCurrent(removal.item) ||
      !sameArray(frame.world.所有计时器, removal.timers) ||
      !cell ||
      cell.关联物品 !== null ||
      cell.类型 !== expectedType ||
      !Reflect.ownKeys(removal.cell)
        .filter((key) => !['关联物品', '类型'].includes(key))
        .every((key) => Object.is(Object.getOwnPropertyDescriptor(cell, key)?.value, removal.cell[key].value))
    )
      throw new TypeError('Obsidian removal lost its exact native source/cell/timers');
  };
  world.beginRemoval = (selected) => {
    check();
    if (selected !== source || removal) throw new TypeError('Obsidian removal selected another source');
    removal = {
      item: snapshotItem(source),
      cell: plainFields(frame.dungeon[source.y]?.[source.x]),
      x: source.x,
      y: source.y,
      timers: [...frame.world.所有计时器],
    };
  };
  Object.defineProperties(world, {
    dungeon: {
      get() {
        check();
        return frame.dungeon;
      },
    },
    size: {
      get() {
        check();
        return frame.size;
      },
    },
    timers: {
      get() {
        if (removal && !finished) removalCurrent();
        else check();
        return frame.world.所有计时器;
      },
      set(next) {
        if (!removal || finished) throw new TypeError('Obsidian removal was not begun');
        removalCurrent();
        if (
          !sameArray(
            next,
            removal.timers.filter((entry) => entry !== source),
          )
        )
          throw new TypeError('Obsidian removal is not its original exact-instance result');
        setTimers(frame, next);
        stateFor(frame.runtime).retired.add(source);
        markLocalIlluminationStale(frame.runtime);
        finished = true;
        onRemoved();
      },
    },
  });
  return {
    world,
    data: { cellType: { item: frame.runtime.data.单元格类型.物品 } },
    effects: {
      draw: () => present(frame, check, () => frame.runtime.rules.renderer.绘制.call(void 0)),
      notify: (message, level) => present(frame, check, () => sharedNotice(frame, message, level)),
    },
  };
}
function cleanupDraft(frame, draft, target, beforeCell) {
  if (!draft || !worldCurrent(frame)) return;
  const cell = target && frame.dungeon[target.y]?.[target.x];
  if (cell && cell.关联物品 === draft) {
    cell.关联物品 = null;
    if (cell.类型 === frame.runtime.data.单元格类型.物品) cell.类型 = beforeCell.类型;
    if (cell.颜色索引 === draft.颜色索引) cell.颜色索引 = beforeCell.颜色索引;
    markLocalIlluminationStale(frame.runtime);
  }
  const timers = frame.world.所有计时器;
  if (nativeArray(timers) && timers.includes(draft))
    setTimers(
      frame,
      timers.filter((entry) => entry !== draft),
    );
  stateFor(frame.runtime).retired.add(draft);
}

/** Placement is the original cardinal-first rule and a single native constructor/stack decrement. */
export function useWorldActorObsidian(runtime, actor, item) {
  if (actor == null) throw new TypeError('Obsidian use requires an explicit actor');
  routesWorldActorObsidian(runtime, item);
  const state = stateFor(runtime),
    world = captureWorld(runtime),
    frame = world && captureActor(world, actor);
  if (
    !frame ||
    isWorldObsidianBusy(runtime) ||
    state.readonly.has(item) ||
    state.retired.has(item) ||
    !shape(runtime, item, true) ||
    actor.inventory.get(item.唯一标识) !== item ||
    item.自定义数据.get('静默回合') > 0 ||
    privateAlias(frame, item, actor) ||
    !graphContains(frame, item, false) ||
    (item.已装备
      ? actor.equipment.get(item.装备槽位) !== item
      : item.装备槽位 !== null || [...actor.equipment.values()].includes(item)) ||
    !rememberPortable(frame, actor, item) ||
    !bindPortable(runtime, actor, item)
  )
    return rejection('INVALID_ITEM');
  const id = item.唯一标识,
    quantity = item.堆叠数量;
  let expectedQuantity = quantity,
    draft = null,
    target = null,
    beforeCell = null;
  let placed = false,
    consumed = false,
    destroyed = false,
    expectedTimers = [...frame.world.所有计时器];
  const check = () => {
    if (
      !actorCurrent(frame) ||
      !sameArray(frame.world.所有计时器, expectedTimers) ||
      !inventoryCurrent(frame, item, expectedQuantity) ||
      (!destroyed &&
        (!nativeMethods(runtime, item) ||
          getItemOwner(item) !== actor ||
          frame.inventory.get(id) !== item ||
          item.唯一标识 !== id)) ||
      (placed &&
        (frame.dungeon[target.y]?.[target.x]?.关联物品 !== draft ||
          draft.x !== target.x ||
          draft.y !== target.y ||
          !shape(runtime, draft, false) ||
          getItemOwner(draft)))
    )
      throw new TypeError('Obsidian selected stack, body or placement changed');
  };
  const selected = (value) => {
    if (value !== actor) throw new TypeError('Obsidian belongs to another actor');
    check();
  };
  const available = (x, y, considerPlayer) => {
    check();
    const cell = frame.dungeon[y]?.[x];
    const clear = () =>
      integer(x) &&
      integer(y) &&
      x < frame.size &&
      y < frame.size &&
      !!plainFields(cell) &&
      frame.dungeon[y]?.[x] === cell &&
      !cell.关联物品 &&
      !cell.关联怪物 &&
      !frame.directory
        .list()
        .some(
          (body) =>
            (body !== actor && body.position.x === x && body.position.y === y) ||
            body.activePets.some((pet) => pet.x === x && pet.y === y),
        );
    if (considerPlayer !== false || !clear()) return false;
    const result = runtime.rules.placement.位置是否可用.call(void 0, x, y, false);
    check();
    return result === true && clear();
  };
  const ports = {
    actor,
    assertActor: selected,
    world: {
      get timers() {
        check();
        return frame.world.所有计时器;
      },
    },
    generation: {
      findPlacement(value, x, y) {
        selected(value);
        if (
          x !== frame.x ||
          y !== frame.y ||
          !nativeArray(frame.world.房间地图) ||
          frame.world.房间地图.length !== frame.size ||
          frame.world.房间地图.some((row) => !nativeArray(row) || row.length !== frame.size) ||
          !nativeSet(frame.world.已访问房间)
        )
          throw new TypeError('Obsidian placement has no native room map');
        const roomMap = frame.world.房间地图,
          visitedRooms = frame.world.已访问房间;
        target = findMazeDungeonPlacement(
          {
            world: { dungeonSize: frame.size, roomMap, visitedRooms },
            placement: { isAvailable: available },
          },
          x,
          y,
        );
        check();
        if (frame.world.房间地图 !== roomMap || frame.world.已访问房间 !== visitedRooms)
          throw new TypeError('Obsidian placement room generation changed');
        if (target) beforeCell = { ...frame.dungeon[target.y][target.x] };
        return target;
      },
    },
    types: {
      createObsidian(configuration) {
        check();
        if (draft || !target || configuration.能否拾起 !== false)
          throw new TypeError('Obsidian placement may construct one native terrain source');
        draft = new frame.type(configuration);
        state.drafts.add(draft);
        const timers = frame.world.所有计时器;
        const registeredTimers = [...expectedTimers, draft];
        if (
          !shape(runtime, draft, false) ||
          draft.x !== null ||
          draft.y !== null ||
          draft.堆叠数量 !== 1 ||
          getItemOwner(draft) ||
          privateAlias(frame, draft) ||
          (!sameArray(timers, expectedTimers) && !sameArray(timers, registeredTimers))
        )
          throw new TypeError('Obsidian constructor changed unrelated source/timer state');
        expectedTimers = [...timers];
        check();
        return draft;
      },
    },
    placement: {
      placeItem(incoming, x, y) {
        check();
        if (incoming !== draft || !target || x !== target.x || y !== target.y || !available(x, y, false))
          return false;
        let result, failure;
        try {
          result = runtime.rules.placement.放置物品到单元格.call(void 0, draft, x, y);
        } catch (error) {
          failure = error;
        }
        check();
        const cell = frame.dungeon[y][x];
        placed =
          cell.关联物品 === draft &&
          cell.类型 === runtime.data.单元格类型.物品 &&
          cell.颜色索引 === draft.颜色索引 &&
          draft.x === x &&
          draft.y === y;
        if (!placed) {
          if (failure || result === true)
            throw failure ?? new TypeError('Obsidian placement has no real floor source');
          return false;
        }
        // A renderer failure after its floor write cannot turn a committed placement into a replay.
        if (failure) warn(runtime, failure);
        if (!frame.world.所有计时器.includes(draft)) frame.world.所有计时器.push(draft);
        expectedTimers = [...frame.world.所有计时器];
        if (!rememberSource(frame, draft))
          throw new TypeError('Obsidian placed graph is not unique and shared');
        markLocalIlluminationStale(runtime);
        check();
        return true;
      },
    },
    inventory: {
      commitConsumption(value, source) {
        if (value !== actor || source !== item || consumed || !placed || item.堆叠数量 !== quantity - 1)
          throw new TypeError('Obsidian consumption is not its original single decrement');
        expectedQuantity = quantity - 1;
        consumed = true;
        check();
      },
      destroy(value, targetId, direct) {
        selected(value);
        if (!consumed || destroyed || expectedQuantity !== 0 || targetId !== id || direct !== true)
          throw new TypeError('Obsidian destruction requires its exhausted private stack');
        const slot = item.装备槽位;
        const result = destroyActorInventoryItem(runtime, actor, id, true);
        if (
          !actorCurrent(frame) ||
          frame.inventory.has(id) ||
          [...frame.equipment.values()].includes(item) ||
          item.唯一标识 !== null ||
          item.已装备 ||
          item.装备槽位 !== null ||
          !nativeMap(item.自定义数据) ||
          item.自定义数据.size !== 0
        )
          throw new TypeError('Obsidian destruction has no real exhausted-stack result');
        frame.expectedInventory.delete(id);
        if (slot != null) frame.expectedEquipment.delete(slot);
        frame.records.delete(item);
        destroyed = true;
        releaseItemContext(item, actor);
        state.retired.add(item);
        check();
        return result;
      },
    },
    effects: {
      notify: (message, level) => present(frame, check, () => notice(runtime, actor, message, level)),
      refreshInventory: () =>
        present(frame, check, () => {
          if (actor === getLocalActor(runtime)) runtime.rules.inventory.更新背包显示.call(void 0);
        }),
      refreshEquipment: () =>
        present(frame, check, () => {
          if (actor === getLocalActor(runtime)) runtime.rules.equipment.更新装备显示.call(void 0);
        }),
    },
  };
  actionBusy.add(runtime);
  try {
    check();
    const used = useObsidianBlock(item, actor, ports);
    check();
    return { used: used === true };
  } finally {
    try {
      if (draft) {
        state.drafts.delete(draft);
        if (!consumed) cleanupDraft(frame, draft, target, beforeCell);
      }
    } finally {
      actionBusy.delete(runtime);
    }
  }
}

/** One partial mining step runs the caller's original FIFO world/body turn, never observer logic. */
export function interactWorldActorObsidian(runtime, actor, item, { processTurn } = {}) {
  if (actor == null) throw new TypeError('Obsidian interaction requires an explicit actor');
  routesWorldActorObsidian(runtime, item);
  const state = stateFor(runtime),
    world = captureWorld(runtime),
    frame = world && captureActor(world, actor);
  const source = frame && rememberSource(frame, item);
  if (
    !frame ||
    !source ||
    isWorldObsidianBusy(runtime) ||
    Math.abs(actor.position.x - item.x) + Math.abs(actor.position.y - item.y) > 1 ||
    item.自定义数据.get('互动次数') === Number.MAX_SAFE_INTEGER
  )
    return rejection('INVALID_SOURCE');
  const required = actor.attributes.能挖掘墙壁 ? 1 : 5,
    previousProgress = item.自定义数据.get('互动次数');
  if (previousProgress + 1 < required && typeof processTurn !== 'function') return rejection('NO_WORLD_TURN');
  const sourceRecord = snapshotItem(item),
    expectedData = new Map(item.自定义数据);
  let progress = previousProgress,
    progressed = false,
    removed = false,
    output = null,
    outputRecord = null;
  let turned = false,
    collected = false;
  const check = () => {
    if (
      !actorCurrent(frame) ||
      !inventoryCurrent(frame) ||
      (!removed &&
        (!sourceCurrent(source) || !itemCurrent(sourceRecord, sourceRecord.quantity, expectedData)))
    )
      throw new TypeError('Obsidian mining body, inventory or shared source changed');
  };
  const selected = (value) => {
    if (value !== actor) throw new TypeError('Obsidian mining belongs to another actor');
    check();
  };
  const ports = worldPorts(frame, item, check, () => {
    removed = true;
  });
  ports.actor = actor;
  ports.assertActor = selected;
  ports.actorCapabilities = {
    canBreakWalls(value) {
      selected(value);
      if ((actor.attributes.能挖掘墙壁 ? 1 : 5) !== required)
        throw new TypeError('Obsidian mining capability changed');
      return required === 1;
    },
  };
  ports.interaction = {
    commitProgress(value, target, next) {
      if (
        value !== actor ||
        target !== item ||
        removed ||
        !actorCurrent(frame) ||
        !sourceCurrent(source) ||
        (progressed ? next !== previousProgress || collected : next !== previousProgress + 1)
      )
        throw new TypeError('Obsidian mining progress is not its original step/refusal');
      progress = next;
      progressed = true;
      expectedData.set('互动次数', next);
      check();
    },
  };
  ports.types = {
    createObsidian(configuration) {
      check();
      if (output || !progressed || progress < required || configuration.能否拾起 !== true)
        throw new TypeError('Obsidian collection requires one original completed-mining output');
      output = new frame.type(configuration);
      if (
        !shape(runtime, output, true) ||
        output.堆叠数量 !== 1 ||
        output.x !== null ||
        output.y !== null ||
        getItemOwner(output) ||
        privateAlias(frame, output) ||
        !graphContains(frame, output, false) ||
        !bindPortable(runtime, actor, output)
      )
        throw new TypeError('Obsidian mining output is not a fresh native item');
      outputRecord = snapshotItem(output);
      check();
      return output;
    },
  };
  ports.inventory = {
    collect(value, incoming, direct) {
      selected(value);
      if (
        incoming !== output ||
        direct !== true ||
        collected ||
        !shape(runtime, output, true) ||
        output.堆叠数量 !== 1 ||
        !itemCurrent(outputRecord)
      )
        throw new TypeError('Obsidian mining collector received another output');
      const compatible = [...frame.inventory.values()].find((entry) => {
        const result = Reflect.apply(entry.可堆叠于, entry, [output]);
        check();
        return result;
      });
      const oldQuantity = compatible && frame.records.get(compatible).quantity;
      const result = collectActorInventoryItem(runtime, actor, output, true);
      if (
        !actorCurrent(frame) ||
        !sourceCurrent(source) ||
        !itemCurrent(sourceRecord, sourceRecord.quantity, expectedData)
      )
        throw new TypeError('Obsidian mining recipient/source generation changed');
      if (
        !nativeMethods(runtime, output) ||
        getItemOwner(output) !== actor ||
        !itemCurrent(outputRecord, output.堆叠数量) ||
        (output.堆叠数量 !== 1 && output.堆叠数量 !== 0) ||
        privateAlias(frame, output, actor)
      )
        throw new TypeError('Obsidian mining output generation changed');
      const merged =
        compatible &&
        frame.inventory.get(compatible.唯一标识) === compatible &&
        compatible.堆叠数量 === oldQuantity + 1 &&
        !frame.inventory.has(output.唯一标识) &&
        (output.堆叠数量 === 1 || output.堆叠数量 === 0);
      const inserted =
        !compatible && frame.inventory.get(output.唯一标识) === output && output.堆叠数量 === 1;
      if (!merged && !inserted) {
        if (output.堆叠数量 !== 1)
          throw new TypeError('Obsidian failed collection consumed an uncredited output');
        check(); // Only a no-write refusal permits the original progress rollback.
        return false;
      }
      if (merged) frame.records.get(compatible).quantity = oldQuantity + 1;
      else {
        frame.expectedInventory.set(output.唯一标识, output);
        frame.records.set(output, snapshotItem(output));
        if (!rememberPortable(frame, actor, output))
          throw new TypeError('Obsidian output inventory generation changed');
      }
      collected = true;
      check();
      // Actual original credit wins over a late display failure/false collector acknowledgement.
      return result === true || merged || inserted;
    },
  };
  ports.turns = {
    process(value) {
      selected(value);
      if (turned || !progressed || progress >= required || typeof processTurn !== 'function')
        throw new TypeError('Obsidian partial mining has no original world turn');
      turned = true;
      state.turning = true;
      try {
        const result = processTurn(actor);
        if (result === false) throw new TypeError('Obsidian original world turn was refused');
        // The world turn may damage/down/move bodies, change resources and destroy this source.
        // No subsequent source/private write, rewind or replay is allowed after that boundary.
        return result;
      } finally {
        state.turning = false;
      }
    },
  };
  ports.effects.notify = (message, level) =>
    present(frame, check, () => notice(runtime, actor, message, level));
  actionBusy.add(runtime);
  try {
    check();
    const used = tryInteractObsidian(item, actor, ports);
    if (!turned) check();
    return { used: used === true };
  } finally {
    if (output && frame.inventory.get(output.唯一标识) !== output) releaseItemContext(output, actor);
    actionBusy.delete(runtime);
  }
}

/** Shared terrain ticks may run inside partial mining while action entry remains locked. */
export function updateWorldActorObsidian(runtime, item) {
  routesWorldActorObsidian(runtime, item);
  const state = stateFor(runtime);
  if (
    state.readonly.has(item) ||
    state.retired.has(item) ||
    state.drafts.has(item) ||
    state.executing.has(item) ||
    state.timersRunning > 0 ||
    (actionBusy.has(runtime) && !state.turning)
  )
    return false;
  const previous = state.sources.get(item);
  const frame = previous && worldCurrent(previous) ? previous : captureWorld(runtime);
  const record = frame && rememberSource(frame, item);
  if (!record) {
    if (!dormantSource(runtime, item) && state.sources.has(item)) state.retired.add(item);
    return false;
  }
  let removed = false;
  const check = () => {
    checkWorld(frame);
    if (!removed && !sourceCurrent(record)) throw new TypeError('Obsidian shared timer source changed');
  };
  const ports = worldPorts(frame, item, check, () => {
    removed = true;
  });
  state.executing.add(item);
  state.timersRunning++;
  try {
    check();
    updateObsidian(item, ports);
    check();
    return true;
  } finally {
    state.timersRunning--;
    state.executing.delete(item);
  }
}

export function removeWorldActorObsidian(runtime, item) {
  routesWorldActorObsidian(runtime, item);
  const state = stateFor(runtime);
  if (
    state.readonly.has(item) ||
    state.retired.has(item) ||
    state.drafts.has(item) ||
    state.executing.has(item) ||
    state.timersRunning > 0 ||
    (actionBusy.has(runtime) && !state.turning)
  )
    return false;
  const previous = state.sources.get(item);
  const frame = previous && worldCurrent(previous) ? previous : captureWorld(runtime);
  const record = frame && rememberSource(frame, item);
  if (!record) {
    if (!dormantSource(runtime, item) && state.sources.has(item)) state.retired.add(item);
    return false;
  }
  let removed = false;
  const check = () => {
    checkWorld(frame);
    if (!removed && !sourceCurrent(record)) throw new TypeError('Obsidian shared removal source changed');
  };
  const ports = worldPorts(frame, item, check, () => {
    removed = true;
  });
  state.executing.add(item);
  state.timersRunning++;
  try {
    check();
    removeObsidian(item, ports);
    check();
    return removed;
  } finally {
    state.timersRunning--;
    state.executing.delete(item);
  }
}
