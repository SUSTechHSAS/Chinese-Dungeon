import { ActorDirectory } from '../core/player-directory.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor, itemDomainsFor } from './actor-rules.js';
import { getLocalItemLifecycleDomain } from './item-lifecycle.js';
import { destroyActorInventoryItem } from './player-items.js';
import { bindItemContext, getItemOwner, hasItemContextDomains } from '../features/items/ownership.js';
import { getActiveEquipment } from '../features/player/equipment-query.js';
import { spendEnergy } from '../features/player/actor-resources.js';
import { useTimeCompass } from '../features/items/time-compass.js';
import { isSupportedWorldActorScroll } from './world-actor-scrolls.js';
import { resolveScrollContext } from './item-scrolls.js';

const lives = new WeakMap();
const integer = (value, minimum = 0) => Number.isSafeInteger(value) && value >= minimum;
const refuse = (code) => Object.assign(new TypeError(code), { code });
const presentationFields = new Set(['显示元素', '装备按钮']);

function life(runtime) {
  if (!lives.has(runtime)) {
    const state = { alive: true, busy: false };
    lives.set(runtime, state);
    runtime.onDispose?.(() => {
      state.alive = false;
    });
  }
  return lives.get(runtime);
}

export const isWorldTimeCompassBusy = (runtime) => lives.get(runtime)?.busy === true;
export const nativeTimeCompassKind = (runtime, item) =>
  item && Object.getPrototypeOf(item) === runtime.types.时空罗盘?.prototype ? '时空罗盘' : null;
export const routesNativeTimeCompassUse = (runtime, item) =>
  runtime.players instanceof ActorDirectory &&
  !runtime.state.network?.联机模式 &&
  nativeTimeCompassKind(runtime, item) !== null;

function nativeMap(value) {
  return (
    value instanceof Map &&
    Object.getPrototypeOf(value) === Map.prototype &&
    Reflect.ownKeys(Object.getOwnPropertyDescriptors(value)).length === 0
  );
}
function nativeSet(value) {
  return (
    value instanceof Set &&
    Object.getPrototypeOf(value) === Set.prototype &&
    Reflect.ownKeys(Object.getOwnPropertyDescriptors(value)).length === 0
  );
}
function registered(runtime, actor) {
  const directory = runtime.players;
  return (
    !runtime.disposed &&
    life(runtime).alive &&
    !runtime.state.network?.联机模式 &&
    directory instanceof ActorDirectory &&
    actor &&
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
    throw refuse('INVALID_TIME_COMPASS_ITEM');
  return {
    item,
    fields,
    prototype: Object.getPrototypeOf(item),
    data: item.自定义数据,
    values: new Map(item.自定义数据),
  };
}
function itemCurrent(record, durability = undefined) {
  const { item, fields, prototype, data, values } = record,
    current = Object.getOwnPropertyDescriptors(item);
  const keys = Reflect.ownKeys(fields).filter((key) => !presentationFields.has(key));
  if (
    Object.getPrototypeOf(item) !== prototype ||
    Reflect.ownKeys(current).filter((key) => !presentationFields.has(key)).length !== keys.length ||
    !keys.every(
      (key) => Object.hasOwn(current[key] ?? {}, 'value') && Object.is(current[key].value, fields[key].value),
    )
  )
    return false;
  return (
    nativeMap(data) &&
    item.自定义数据 === data &&
    data.size === values.size &&
    [...values].every(
      ([key, value]) =>
        data.has(key) &&
        Object.is(data.get(key), durability !== undefined && key === '耐久' ? durability : value),
    )
  );
}
function methodCurrent(item, name, expected) {
  for (let source = item; source; source = Object.getPrototypeOf(source)) {
    const descriptor = Object.getOwnPropertyDescriptor(source, name);
    if (descriptor) return Object.hasOwn(descriptor, 'value') && descriptor.value === expected;
  }
  return false;
}
function clearedItemCurrent(item, prototype) {
  const fields = Object.getOwnPropertyDescriptors(item),
    data = fields.自定义数据?.value;
  return (
    Object.getPrototypeOf(item) === prototype &&
    fields.唯一标识?.value === null &&
    fields.已装备?.value === false &&
    fields.装备槽位?.value === null &&
    nativeMap(data) &&
    data.size === 0
  );
}
const mapCurrent = (map, expected) =>
  nativeMap(map) &&
  map.size === expected.size &&
  [...expected].every(([key, value]) => map.get(key) === value);
const setCurrent = (set, expected) =>
  nativeSet(set) && set.size === expected.size && [...expected].every((value) => set.has(value));

/** Recognition is deliberately separate from admission. No malformed original instance may
 * fall through to a local/observer resource provider. The original leaf owns all rule arithmetic. */
export function useActorTimeCompass(runtime, actor, item) {
  if (!nativeTimeCompassKind(runtime, item)) return { used: false, unsupported: true };
  if (isWorldTimeCompassBusy(runtime)) return { used: false, busy: true };
  let rollback;
  const state = life(runtime);
  try {
    const base = runtime.types.物品?.prototype,
      itemFields = Object.getOwnPropertyDescriptors(item);
    if (Reflect.ownKeys(itemFields).some((key) => !Object.hasOwn(itemFields[key], 'value')))
      return { used: false, unsupported: true, code: 'INVALID_TIME_COMPASS_ITEM' };
    const data = itemFields.自定义数据?.value;
    if (
      !registered(runtime, actor) ||
      !base ||
      item.constructor !== runtime.types.时空罗盘 ||
      item.使用 !== runtime.types.时空罗盘.prototype.使用 ||
      !['安全销毁', '取消装备', '获取名称'].every((name) => item[name] === base[name]) ||
      !['唯一标识', '自定义数据', '已装备', '装备槽位'].every(
        (name) => itemFields[name]?.writable === true,
      ) ||
      !nativeMap(actor.inventory) ||
      !nativeMap(actor.equipment) ||
      !nativeSet(actor.activeScrolls) ||
      typeof item.唯一标识 !== 'symbol' ||
      actor.inventory.get(item.唯一标识) !== item ||
      (getItemOwner(item) && getItemOwner(item) !== actor) ||
      !nativeMap(data) ||
      !integer(item.堆叠数量, 1) ||
      !integer(item.最大堆叠数量, 1) ||
      item.堆叠数量 > item.最大堆叠数量 ||
      typeof item.强化 !== 'boolean' ||
      typeof item.已装备 !== 'boolean' ||
      typeof item.isActive !== 'boolean' ||
      item.是否隐藏 ||
      item.能否拾起 !== true ||
      item.是否正常物品 !== true ||
      !integer(data.get('耐久')) ||
      !integer(data.get('原耐久'), 1) ||
      data.get('耐久') > data.get('原耐久') ||
      !Number.isFinite(data.get('能量消耗')) ||
      data.get('能量消耗') < 0 ||
      !integer(data.get('跳过回合数'), 1) ||
      [...data.values()].some((value) => typeof value === 'number' && !Number.isFinite(value)) ||
      !Number.isFinite(actor.attributes?.当前生命值) ||
      actor.attributes.当前生命值 <= 0 ||
      actor.attributes.允许移动 !== 0 ||
      (actor.attributes.当前能量值 !== undefined &&
        (!Number.isFinite(actor.attributes.当前能量值) || actor.attributes.当前能量值 < 0))
    )
      return { used: false, unsupported: true, code: 'INVALID_TIME_COMPASS' };

    const directory = runtime.players,
      world = runtime.state.world,
      dungeon = world.地牢,
      floor = world.当前层数,
      size = world.地牢大小,
      settings = runtime.state.game.自定义全局设置,
      attributes = actor.attributes,
      initialAttributes = actor.initialAttributes,
      position = actor.position,
      inventory = actor.inventory,
      equipment = actor.equipment,
      scrolls = actor.activeScrolls,
      pets = actor.activePets,
      petStatuses = actor.petStatuses,
      statuses = actor.statuses,
      capacity = actor.inventoryCapacity,
      x = position?.x,
      y = position?.y,
      local = actor === getLocalActor(runtime),
      maximum = settings?.初始能量值,
      infinite =
        (actor.attributes.开发者模式 === true && actor.attributes.调试无限能量 === true) ||
        (local && runtime.state.editor?.调试无限能量 === true),
      id = item.唯一标识,
      originalDurability = data.get('耐久'),
      cost = data.get('能量消耗'),
      turns = data.get('跳过回合数'),
      skipField = Object.getOwnPropertyDescriptor(world, '跳过怪物回合剩余次数'),
      originalSkip = skipField?.value,
      originalEnergy = attributes.当前能量值;
    if (
      !integer(size, 1) ||
      !integer(floor) ||
      !Array.isArray(dungeon) ||
      dungeon.length !== size ||
      !integer(x) ||
      !integer(y) ||
      x >= size ||
      y >= size ||
      !dungeon[y]?.[x] ||
      !Number.isFinite(maximum) ||
      maximum <= 0 ||
      !skipField?.writable ||
      !integer(originalSkip) ||
      turns > Number.MAX_SAFE_INTEGER - originalSkip ||
      !integer(capacity, 1)
    )
      return { used: false, unsupported: true, code: 'INVALID_TIME_COMPASS_WORLD' };
    const cell = dungeon[y][x],
      page = actor.equipmentPage,
      pageSize = actor.equipmentPageSize;
    const savedInventory = new Map(inventory),
      savedEquipment = new Map(equipment),
      savedScrolls = new Set(scrolls);
    const records = new Map(
      [...inventory].map(([key, entry]) => {
        if (
          !(entry instanceof runtime.types.物品) ||
          key !== entry.唯一标识 ||
          (getItemOwner(entry) && getItemOwner(entry) !== actor)
        )
          throw refuse('INVALID_TIME_COMPASS_INVENTORY');
        return [entry, snapshotItem(entry)];
      }),
    );
    const selectedRecord = records.get(item);
    if (
      [...equipment].some(
        ([slot, entry]) =>
          !integer(slot, 1) ||
          (entry != null &&
            (inventory.get(entry.唯一标识) !== entry || entry.装备槽位 !== slot || !entry.已装备)),
      ) ||
      new Set([...equipment.values()].filter(Boolean)).size !==
        [...equipment.values()].filter(Boolean).length ||
      (item.已装备
        ? equipment.get(item.装备槽位) !== item
        : item.装备槽位 !== null || [...equipment.values()].includes(item))
    )
      return { used: false, unsupported: true, code: 'INVALID_TIME_COMPASS_EQUIPMENT' };

    // spendEnergy intentionally unloads each real active scroll when it cannot pay. Prove the
    // original unload/bonus methods and recipient first; never substitute a local cancel action.
    if (savedScrolls.size && (!integer(page) || !integer(pageSize, 1)))
      throw refuse('INVALID_TIME_COMPASS_SCROLL');
    const activeEquipment = getActiveEquipment(actor),
      scrollMethods = new Map();
    for (const scroll of savedScrolls) {
      if (
        !isSupportedWorldActorScroll(runtime, scroll) ||
        inventory.get(scroll.唯一标识) !== scroll ||
        !activeEquipment.includes(scroll) ||
        !scroll.已装备 ||
        (getItemOwner(scroll) && getItemOwner(scroll) !== actor)
      )
        throw refuse('INVALID_TIME_COMPASS_SCROLL');
      const checked = new Set(),
        methods = new Map();
      for (
        let prototype = Object.getPrototypeOf(scroll);
        prototype && prototype !== Object.prototype;
        prototype = Object.getPrototypeOf(prototype)
      ) {
        for (const [name, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(prototype))) {
          if (checked.has(name)) continue;
          checked.add(name);
          if (
            name !== 'constructor' &&
            typeof descriptor.value === 'function' &&
            scroll[name] !== descriptor.value
          )
            throw refuse('INVALID_TIME_COMPASS_SCROLL_METHOD');
          if (name !== 'constructor' && typeof descriptor.value === 'function')
            methods.set(name, descriptor.value);
        }
      }
      const context = resolveScrollContext(scroll, runtime);
      if (context.actor !== actor) throw refuse('INVALID_TIME_COMPASS_SCROLL_OWNER');
      context.check?.();
      scrollMethods.set(scroll, methods);
    }
    const inventoryDomain = local
      ? getLocalItemLifecycleDomain(runtime).ports
      : itemDomainsFor(runtime, actor)?.inventory;
    if (!inventoryDomain) throw refuse('INVALID_TIME_COMPASS_OWNER');
    if (!getItemOwner(item)) bindItemContext(item, actor, { inventory: inventoryDomain });
    if (!hasItemContextDomains(item, actor, { inventory: inventoryDomain }))
      throw refuse('INVALID_TIME_COMPASS_OWNER');
    const methods = {
      constructor: item.constructor,
      use: item.使用,
      destroy: item.安全销毁,
      unequip: item.取消装备,
      name: item.获取名称,
    };

    let expectedInventory = new Map(savedInventory),
      expectedEquipment = new Map(savedEquipment),
      expectedScrolls = savedScrolls,
      expectedEnergy = originalEnergy,
      expectedSkip = originalSkip,
      expectedDurability = originalDurability,
      payment = 'pending',
      paid = false,
      worldRead = false,
      applied = false,
      worn = false,
      destroyed = false;
    const rootsCurrent = () =>
      registered(runtime, actor) &&
      runtime.players === directory &&
      runtime.state.world === world &&
      world.地牢 === dungeon &&
      world.当前层数 === floor &&
      world.地牢大小 === size &&
      dungeon[y]?.[x] === cell &&
      runtime.state.game.自定义全局设置 === settings &&
      settings.初始能量值 === maximum &&
      ((actor.attributes.开发者模式 === true && actor.attributes.调试无限能量 === true) ||
        (local && runtime.state.editor?.调试无限能量 === true)) === infinite &&
      actor.attributes === attributes &&
      actor.initialAttributes === initialAttributes &&
      actor.position === position &&
      position.x === x &&
      position.y === y &&
      actor.inventory === inventory &&
      actor.equipment === equipment &&
      actor.activeScrolls === scrolls &&
      actor.activePets === pets &&
      actor.petStatuses === petStatuses &&
      actor.statuses === statuses &&
      actor.inventoryCapacity === capacity &&
      actor.equipmentPage === page &&
      actor.equipmentPageSize === pageSize &&
      attributes.当前生命值 > 0 &&
      attributes.允许移动 === 0;
    const current = () =>
      rootsCurrent() &&
      Object.is(attributes.当前能量值, expectedEnergy) &&
      world.跳过怪物回合剩余次数 === expectedSkip &&
      mapCurrent(inventory, expectedInventory) &&
      mapCurrent(equipment, expectedEquipment) &&
      setCurrent(scrolls, expectedScrolls) &&
      getItemOwner(item) === actor &&
      (destroyed
        ? clearedItemCurrent(item, selectedRecord.prototype)
        : itemCurrent(selectedRecord, expectedDurability)) &&
      methodCurrent(item, 'constructor', methods.constructor) &&
      methodCurrent(item, '使用', methods.use) &&
      methodCurrent(item, '安全销毁', methods.destroy) &&
      methodCurrent(item, '取消装备', methods.unequip) &&
      methodCurrent(item, '获取名称', methods.name) &&
      [...scrollMethods].every(([scroll, functions]) =>
        [...functions].every(([name, fn]) => methodCurrent(scroll, name, fn)),
      ) &&
      [...records].every(([entry, record]) => entry === item || itemCurrent(record));
    const check = () => {
      if (!current()) throw refuse('STALE_TIME_COMPASS_SCOPE');
    };
    const selected = (value) => {
      if (value !== actor) throw refuse('FOREIGN_TIME_COMPASS_ACTOR');
      check();
    };
    const acceptLeafWrites = (wear = false) => {
      if (!rootsCurrent()) throw refuse('STALE_TIME_COMPASS_SCOPE');
      if (world.跳过怪物回合剩余次数 !== expectedSkip) {
        if (!paid || !worldRead || applied || world.跳过怪物回合剩余次数 !== originalSkip + turns)
          throw refuse('INVALID_TIME_COMPASS_WORLD_RECEIPT');
        expectedSkip = originalSkip + turns;
        applied = true;
      }
      if (!destroyed && data.get('耐久') !== expectedDurability) {
        if (!wear || !applied || worn || data.get('耐久') !== originalDurability - 1)
          throw refuse('INVALID_TIME_COMPASS_WEAR_RECEIPT');
        expectedDurability = originalDurability - 1;
        worn = true;
      }
      check();
    };
    const refresh = () => {
      check();
      if (local) runtime.rules.equipment.更新装备显示.call(void 0);
      check();
    };
    const ownMapChange = (map, saved, key) =>
      nativeMap(map) &&
      [...map].every(([k, value]) => saved.get(k) === value) &&
      [...saved].every(([k, value]) => k === key || map.get(k) === value);
    rollback = () => {
      // Refund only this exact transaction's recognizable writes. An expired/foreign graph and
      // the original insufficient-energy scroll unloads are never disguised as a successful undo.
      if (
        !rootsCurrent() ||
        getItemOwner(item) !== actor ||
        !ownMapChange(inventory, savedInventory, id) ||
        !ownMapChange(equipment, savedEquipment, item.装备槽位 ?? selectedRecord.fields.装备槽位.value) ||
        ![originalSkip, originalSkip + turns].includes(world.跳过怪物回合剩余次数) ||
        ![originalEnergy, expectedEnergy].some((value) => Object.is(value, attributes.当前能量值)) ||
        ![...records].every(([entry, record]) => entry === item || itemCurrent(record))
      )
        return;
      inventory.clear();
      for (const [key, entry] of savedInventory) inventory.set(key, entry);
      equipment.clear();
      for (const [key, entry] of savedEquipment) equipment.set(key, entry);
      Object.defineProperties(item, selectedRecord.fields);
      selectedRecord.data.clear();
      for (const [key, value] of selectedRecord.values) selectedRecord.data.set(key, value);
      world.跳过怪物回合剩余次数 = originalSkip;
      if (paid) attributes.当前能量值 = originalEnergy;
    };
    const ports = {
      assertActor: selected,
      spendEnergy(value, amount) {
        selected(value);
        if (payment !== 'pending' || amount !== cost) throw refuse('INVALID_TIME_COMPASS_PAYMENT');
        payment = 'running';
        const initial = originalEnergy === undefined ? maximum : originalEnergy,
          expectedPaid = infinite || initial - amount >= 0;
        expectedEnergy = infinite ? originalEnergy : expectedPaid ? initial - amount : initial;
        expectedScrolls = expectedPaid ? savedScrolls : new Set();
        const result = spendEnergy(actor, amount, false, {
          getInfiniteEnergy: () => infinite,
          getInitialEnergy: () => maximum,
          getRefreshEquipment: () => refresh,
          getNotify: () => () => {
            check();
          },
        });
        if (result !== expectedPaid) throw refuse('INVALID_TIME_COMPASS_PAYMENT_RECEIPT');
        paid = result === true;
        payment = 'settled';
        check();
        return result;
      },
      getWorld(value) {
        selected(value);
        if (!paid || worldRead) throw refuse('INVALID_TIME_COMPASS_WORLD_ACCESS');
        worldRead = true;
        return world;
      },
      destroyItem(value, targetId, direct) {
        if (value !== actor) throw refuse('FOREIGN_TIME_COMPASS_ACTOR');
        acceptLeafWrites(true);
        if (targetId !== id || direct !== true || expectedDurability !== 0 || !worn || destroyed)
          throw refuse('INVALID_TIME_COMPASS_DESTRUCTION');
        const slot = item.装备槽位,
          result = destroyActorInventoryItem(runtime, actor, id, true);
        if (
          result !== true ||
          !rootsCurrent() ||
          inventory.has(id) ||
          [...equipment.values()].includes(item) ||
          !clearedItemCurrent(item, selectedRecord.prototype)
        )
          throw refuse('INVALID_TIME_COMPASS_DESTRUCTION_RECEIPT');
        expectedInventory.delete(id);
        if (slot != null) expectedEquipment.delete(slot);
        destroyed = true;
        check();
        return result;
      },
      notify(value, message, level) {
        if (value !== actor) throw refuse('FOREIGN_TIME_COMPASS_ACTOR');
        acceptLeafWrites();
        if (local) runtime.rules.notifications.显示通知.call(void 0, message, level);
        else runtime.events?.emit?.('actor:notification', { id: actor.id, message, level });
        check();
      },
      refreshEquipment(value) {
        if (value !== actor) throw refuse('FOREIGN_TIME_COMPASS_ACTOR');
        acceptLeafWrites(true);
        refresh();
      },
    };
    state.busy = true;
    check();
    const used = useTimeCompass(actor, item, ports);
    acceptLeafWrites(true);
    if (
      used === true
        ? !paid || !applied || !worn || destroyed !== (originalDurability === 1)
        : applied || worn || destroyed || (originalDurability > 0 && (payment !== 'settled' || paid))
    )
      throw refuse('INVALID_TIME_COMPASS_USE_RECEIPT');
    rollback = null;
    return { used: used === true };
  } catch (error) {
    rollback?.();
    return { used: false, unsupported: true, code: error?.code ?? 'INVALID_TIME_COMPASS_STATE' };
  } finally {
    state.busy = false;
  }
}
