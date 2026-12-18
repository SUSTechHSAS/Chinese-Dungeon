import { ActorDirectory } from '../core/player-directory.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor, itemDomainsFor } from './actor-rules.js';
import { getLocalItemLifecycleDomain } from './item-lifecycle.js';
import { collectActorInventoryItem, destroyActorInventoryItem } from './player-items.js';
import {
  bindItemContext,
  getItemOwner,
  releaseItemContext,
  hasItemContextDomains,
} from '../features/items/ownership.js';
import { spendEnergy } from '../features/player/actor-resources.js';
import { useAbsorbingEnergySeed, useEnergyGrass } from '../features/items/energy-items.js';

const kinds = ['吸能种子', '能量草'];
const busy = new WeakSet();
const integer = (value, minimum = 0) => Number.isSafeInteger(value) && value >= minimum;
export const isWorldEnergyItemBusy = (runtime) => busy.has(runtime);

/** Recognition never grants permission to an overridden native use method. */
export function nativeEnergyItemKind(runtime, item) {
  return item
    ? (kinds.find((name) => Object.getPrototypeOf(item) === runtime.types[name]?.prototype) ?? null)
    : null;
}
export const routesNativeEnergyItemUse = (runtime, item) =>
  runtime.players instanceof ActorDirectory && nativeEnergyItemKind(runtime, item) !== null;

function nativeMap(value) {
  if (!(value instanceof Map) || Object.getPrototypeOf(value) !== Map.prototype) return false;
  const descriptors = Object.getOwnPropertyDescriptors(value);
  if (Reflect.ownKeys(descriptors).length !== 0) return false;
  try {
    Map.prototype.has.call(value, null);
    return true;
  } catch {
    return false;
  }
}
function nativeMethods(runtime, item, kind) {
  const base = runtime.types.物品?.prototype;
  return (
    nativeEnergyItemKind(runtime, item) === kind &&
    item.使用 === runtime.types[kind].prototype.使用 &&
    ['安全销毁', '取消装备', '当被收集', '可堆叠于', '比较自定义数据', '获取名称'].every(
      (key) => item[key] === base?.[key],
    )
  );
}
function registered(runtime, actor) {
  const directory = runtime.players;
  return (
    !runtime.disposed &&
    directory instanceof ActorDirectory &&
    actor != null &&
    directory.has(actor.id) &&
    directory.require(actor.id) === actor &&
    (actor === directory.local ? !directory.localIsObserver : isWorldActor(runtime, actor))
  );
}
function snapshotItem(item) {
  const fields = Object.getOwnPropertyDescriptors(item);
  if (
    Reflect.ownKeys(fields).some((key) => !Object.hasOwn(fields[key], 'value')) ||
    !nativeMap(item.自定义数据)
  )
    return null;
  return { item, fields, data: item.自定义数据, values: new Map(item.自定义数据), quantity: item.堆叠数量 };
}
function itemCurrent(record, quantity = record.quantity) {
  const { item, fields, data, values } = record;
  return (
    nativeMap(data) &&
    item.自定义数据 === data &&
    data.size === values.size &&
    [...values].every(([key, value]) => data.has(key) && Object.is(data.get(key), value)) &&
    Reflect.ownKeys(fields)
      .filter((key) => key !== '显示元素')
      .every((key) => {
        const field = Object.getOwnPropertyDescriptor(item, key);
        return (
          field &&
          Object.hasOwn(field, 'value') &&
          Object.is(field.value, key === '堆叠数量' ? quantity : fields[key].value)
        );
      })
  );
}
function mapCurrent(map, expected) {
  return (
    nativeMap(map) &&
    map.size === expected.size &&
    [...expected].every(([key, value]) => map.get(key) === value)
  );
}

/** The original energy leaves own resource arithmetic and the single stack decrement.
 * Narrow receipts prove the real inventory result rather than a collector's boolean. */
export function useActorEnergyItem(runtime, actor, item) {
  if (actor == null) throw new TypeError('Energy item use requires an explicit actor');
  const kind = nativeEnergyItemKind(runtime, item);
  if (
    !registered(runtime, actor) ||
    runtime.state.network?.联机模式 ||
    isWorldEnergyItemBusy(runtime) ||
    !kind ||
    !nativeMethods(runtime, item, kind) ||
    !nativeMap(actor.inventory) ||
    !nativeMap(actor.equipment) ||
    actor.inventory.get(item.唯一标识) !== item ||
    (getItemOwner(item) && getItemOwner(item) !== actor) ||
    !integer(item.堆叠数量, 1) ||
    item.是否隐藏 ||
    !item.能否拾起 ||
    !(actor.attributes.当前生命值 > 0) ||
    actor.attributes.允许移动 !== 0 ||
    !nativeMap(item.自定义数据) ||
    item.自定义数据.get('静默回合') > 0 ||
    !Number.isFinite(actor.attributes.当前能量值) ||
    actor.attributes.当前能量值 < 0 ||
    !integer(actor.inventoryCapacity)
  )
    return { used: false, code: 'INVALID_ITEM' };
  const local = actor === getLocalActor(runtime),
    inventoryDomain = local
      ? getLocalItemLifecycleDomain(runtime).ports
      : itemDomainsFor(runtime, actor)?.inventory,
    settings = runtime.state.game.自定义全局设置,
    maximum = settings.初始能量值;
  if (!inventoryDomain || !Number.isFinite(maximum) || maximum <= 0)
    return { used: false, code: 'INVALID_OWNER' };
  if (!getItemOwner(item)) bindItemContext(item, actor, { inventory: inventoryDomain });
  if (!hasItemContextDomains(item, actor, { inventory: inventoryDomain }))
    return { used: false, code: 'INVALID_OWNER' };
  const directory = runtime.players,
    world = runtime.state.world,
    dungeon = world.地牢,
    floor = world.当前层数,
    attributes = actor.attributes,
    position = actor.position,
    inventory = actor.inventory,
    equipment = actor.equipment,
    pets = actor.activePets,
    petStatuses = actor.petStatuses,
    statuses = actor.statuses,
    capacity = actor.inventoryCapacity,
    origin = { x: position.x, y: position.y },
    id = item.唯一标识,
    quantity = item.堆叠数量,
    initialEnergy = attributes.当前能量值,
    selectedRecord = snapshotItem(item),
    expectedInventory = new Map(inventory),
    expectedEquipment = new Map(equipment),
    inventoryRecords = new Map([...inventory.values()].map((entry) => [entry, snapshotItem(entry)]));
  const base = runtime.types.物品.prototype,
    nameMethods = ['物品', '药水类', '武器类', '卷轴类', '万能钥匙', '金币', '钥匙'].map(
      (name) => runtime.types[name]?.prototype.获取名称,
    );
  if (
    !selectedRecord ||
    [...inventoryRecords.values()].some(
      (record) =>
        !record ||
        !(record.item instanceof runtime.types.物品) ||
        !integer(record.quantity, 1) ||
        (getItemOwner(record.item) && getItemOwner(record.item) !== actor) ||
        record.item.可堆叠于 !== base.可堆叠于 ||
        record.item.比较自定义数据 !== base.比较自定义数据 ||
        !nameMethods.includes(record.item.获取名称),
    ) ||
    [...equipment].some(
      ([slot, entry]) => inventory.get(entry?.唯一标识) !== entry || entry.装备槽位 !== slot || !entry.已装备,
    ) ||
    (item.已装备
      ? equipment.get(item.装备槽位) !== item
      : item.装备槽位 !== null || [...equipment.values()].includes(item))
  )
    return { used: false, code: 'INVALID_INVENTORY' };
  if (
    !integer(world.地牢大小, 1) ||
    dungeon?.length !== world.地牢大小 ||
    !integer(origin.x) ||
    !integer(origin.y) ||
    !dungeon[origin.y]?.[origin.x]
  )
    return { used: false, code: 'INVALID_ACTOR' };
  let expectedEnergy = initialEnergy,
    expectedQuantity = quantity,
    consumed = false,
    destroyed = false,
    collected = false,
    spent = false,
    grass = null,
    grassRecord = null;
  const rootsCurrent = () =>
    registered(runtime, actor) &&
    runtime.players === directory &&
    !runtime.state.network?.联机模式 &&
    runtime.state.world === world &&
    world.地牢 === dungeon &&
    world.当前层数 === floor &&
    runtime.state.game.自定义全局设置 === settings &&
    settings.初始能量值 === maximum &&
    actor.attributes === attributes &&
    actor.position === position &&
    position.x === origin.x &&
    position.y === origin.y &&
    actor.inventory === inventory &&
    actor.equipment === equipment &&
    actor.activePets === pets &&
    actor.petStatuses === petStatuses &&
    actor.statuses === statuses &&
    actor.inventoryCapacity === capacity &&
    attributes.当前生命值 > 0 &&
    attributes.允许移动 === 0;
  const current = () =>
    rootsCurrent() &&
    attributes.当前能量值 === expectedEnergy &&
    mapCurrent(inventory, expectedInventory) &&
    mapCurrent(equipment, expectedEquipment) &&
    (destroyed ||
      (getItemOwner(item) === actor &&
        nativeMethods(runtime, item, kind) &&
        itemCurrent(selectedRecord, expectedQuantity))) &&
    [...inventoryRecords].every(([entry, record]) =>
      entry === item ? true : itemCurrent(record, record.quantity),
    );
  const check = () => {
    if (!current()) throw new TypeError('Energy item actor, resource or inventory changed');
  };
  const selected = (value) => {
    if (value !== actor) throw new TypeError('Energy item belongs to another actor');
    check();
  };
  const refresh = (name) => {
    check();
    if (local)
      runtime.rules[name === 'inventory' ? 'inventory' : 'equipment'][
        name === 'inventory' ? '更新背包显示' : '更新装备显示'
      ].call(void 0);
    check();
  };
  const consume = (value, source) => {
    if (
      value !== actor ||
      source !== item ||
      consumed ||
      destroyed ||
      !rootsCurrent() ||
      item.堆叠数量 !== quantity - 1
    )
      throw new TypeError('Energy item consumption is not its original single decrement');
    expectedQuantity = quantity - 1;
    consumed = true;
    check();
  };
  const destroy = (value, targetId, direct) => {
    selected(value);
    if (targetId !== id || direct !== true || !consumed || expectedQuantity !== 0 || destroyed)
      throw new TypeError('Energy item destruction requires its exhausted native stack');
    const slot = item.装备槽位;
    const result = destroyActorInventoryItem(runtime, actor, id, true);
    if (
      !rootsCurrent() ||
      inventory.has(id) ||
      [...equipment.values()].includes(item) ||
      item.唯一标识 !== null ||
      item.已装备 ||
      item.装备槽位 !== null ||
      !nativeMap(item.自定义数据) ||
      item.自定义数据.size !== 0
    )
      throw new TypeError('Energy item was not removed from its real inventory and equipment');
    expectedInventory.delete(id);
    if (slot != null) expectedEquipment.delete(slot);
    destroyed = true;
    releaseItemContext(item, actor);
    check();
    return result;
  };
  const ports = {
    assertActor: selected,
    createEnergyGrass(value) {
      selected(value);
      if (kind !== '吸能种子' || grass) throw new TypeError('Unexpected energy grass construction');
      grass = new runtime.types.能量草({});
      if (
        !nativeMethods(runtime, grass, '能量草') ||
        grass.堆叠数量 !== 1 ||
        inventory.has(grass.唯一标识) ||
        getItemOwner(grass)
      )
        throw new TypeError('Energy grass is not a fresh original inventory instance');
      bindItemContext(grass, actor, { inventory: inventoryDomain });
      grassRecord = snapshotItem(grass);
      check();
      return grass;
    },
    spendEnergy(value, amount) {
      selected(value);
      if (spent || kind !== '吸能种子' || amount !== Math.min(50, initialEnergy) || amount <= 0)
        throw new TypeError('Energy seed spend is not the original minimum');
      const infinite =
        (actor.attributes.开发者模式 === true && actor.attributes.调试无限能量 === true) ||
        (local && runtime.state.editor?.调试无限能量 === true);
      const paid = spendEnergy(actor, amount, false, {
        getInfiniteEnergy: () => infinite,
        getInitialEnergy: () => maximum,
        getRefreshEquipment: () => () => refresh('equipment'),
        getNotify: () => () => undefined,
      });
      if (paid) expectedEnergy = infinite ? initialEnergy : initialEnergy - amount;
      spent = paid === true;
      check();
      return paid;
    },
    collectItem(value, incoming, direct) {
      selected(value);
      if (!spent || collected || incoming !== grass || direct !== true || !itemCurrent(grassRecord))
        throw new TypeError('Energy seed collection has no original grass');
      const compatible = [...inventory.values()].find((entry) => {
        const result = Reflect.apply(entry.可堆叠于, entry, [grass]);
        check();
        return result;
      });
      const result = collectActorInventoryItem(runtime, actor, grass, true);
      if (!rootsCurrent()) throw new TypeError('Energy seed recipient lifetime changed');
      const merged =
          compatible &&
          compatible.堆叠数量 === inventoryRecords.get(compatible).quantity + 1 &&
          inventory.get(compatible.唯一标识) === compatible &&
          !inventory.has(grass.唯一标识),
        inserted = !compatible && inventory.get(grass.唯一标识) === grass && grass.堆叠数量 === 1;
      if (result !== true || (!merged && !inserted)) {
        check(); // A false/no-write receipt can refund; partial/foreign writes may not be hidden.
        return false;
      }
      if (merged) inventoryRecords.get(compatible).quantity++;
      else {
        expectedInventory.set(grass.唯一标识, grass);
        inventoryRecords.set(grass, snapshotItem(grass));
      }
      collected = true;
      check();
      return true;
    },
    getInitialEnergy(value) {
      selected(value);
      return maximum;
    },
    commitRecovery(value, source) {
      if (value !== actor || source !== item || kind !== '能量草' || consumed || !rootsCurrent())
        throw new TypeError('Energy grass recovery belongs to another actor');
      expectedEnergy = Math.min(100, initialEnergy + (50 / maximum) * 100);
      check();
    },
    commitConsumption: consume,
    commitRefund(value, source) {
      if (
        value !== actor ||
        source !== item ||
        kind !== '吸能种子' ||
        !spent ||
        collected ||
        consumed ||
        !rootsCurrent()
      )
        throw new TypeError('Energy seed refund has no failed native collection');
      expectedEnergy = initialEnergy;
      check();
    },
    destroyItem: destroy,
    notify(value, message, level) {
      selected(value);
      if (local) runtime.rules.notifications.显示通知.call(void 0, message, level);
      else runtime.events?.emit?.('actor:notification', { id: actor.id, message, level });
      check();
    },
    refreshInventory(value) {
      selected(value);
      refresh('inventory');
    },
    refreshEquipment(value) {
      selected(value);
      refresh('equipment');
    },
  };
  busy.add(runtime);
  try {
    check();
    const used =
      kind === '吸能种子' ? useAbsorbingEnergySeed(actor, item, ports) : useEnergyGrass(actor, item, ports);
    check();
    if (used && expectedQuantity === 0 && !destroyed) destroy(actor, id, true);
    if (used) {
      refresh('inventory');
      refresh('equipment');
    }
    return { used: used === true };
  } finally {
    if (grass && inventory.get(grass.唯一标识) !== grass) releaseItemContext(grass, actor);
    busy.delete(runtime);
  }
}
