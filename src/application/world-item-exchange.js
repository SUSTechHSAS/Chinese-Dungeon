import { isWorldActor } from './actor-rules.js';
import { getItemOwner } from '../features/items/ownership.js';
import { isPetInventoryOperationBusy } from './world-actor-pet-items.js';
import { supportedWorldActorPets } from './world-actor-pets.js';
import { isWorldActorWeaponBusy } from './world-actor-weapons.js';
import { worldExplorationBusy } from './world-actor-exploration.js';
import { prepareWorldTradeItemHandoffs } from './world-trade-item-handoffs.js';
import { MAX_TRADE_ITEMS, MAX_TRADE_ENTRIES } from '../features/network/trade-state.js';
import { readTradeEquipmentState, canRetireEquippedTradeTimer } from './world-trade-equipment.js';

const refused = (code) => ({ ok: false, code });
const own = (object, key) => {
  const descriptor = object && Object.getOwnPropertyDescriptor(object, key);
  return descriptor && Object.hasOwn(descriptor, 'value') ? descriptor.value : undefined;
};
const text = (value, limit = 256) => typeof value === 'string' && value.length > 0 && value.length <= limit;
const plainMap = (value) => value instanceof Map && Object.getPrototypeOf(value) === Map.prototype;
const nativeEntries = Map.prototype.entries,
  nativeValues = Map.prototype.values,
  nativeGet = Map.prototype.get,
  nativeDelete = Map.prototype.delete,
  nativeSet = Map.prototype.set,
  nativeSize = Object.getOwnPropertyDescriptor(Map.prototype, 'size').get,
  setHas = Set.prototype.has,
  nativeSetValues = Set.prototype.values;
const entriesOf = (map) => [...nativeEntries.call(map)];
const valuesOf = (map) => [...nativeValues.call(map)];
const get = (map, key) => nativeGet.call(map, key);
const remove = (map, key) => nativeDelete.call(map, key);
const put = (map, key, item) => nativeSet.call(map, key, item);

function list(value, limit = 4096) {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype || value.length > limit)
    return null;
  const fields = Object.getOwnPropertyDescriptors(value);
  if (
    !Reflect.ownKeys(fields).every(
      (key) =>
        key === 'length' ||
        (typeof key === 'string' &&
          /^(0|[1-9]\d*)$/.test(key) &&
          Number(key) < value.length &&
          Object.hasOwn(fields[key], 'value')),
    )
  )
    return null;
  return Array.from({ length: value.length }, (_, index) => fields[String(index)]?.value);
}

function inventory(actor) {
  if (!plainMap(actor.inventory) || !plainMap(actor.equipment) || nativeSize.call(actor.inventory) > 4096)
    return null;
  const entries = entriesOf(actor.inventory),
    ids = new Set(),
    objects = new Set();
  for (const [key, item] of entries) {
    const id = own(item, '唯一标识');
    if (typeof id !== 'symbol' || key !== id || !text(String(id)) || ids.has(String(id)) || objects.has(item))
      return null;
    ids.add(String(id));
    objects.add(item);
  }
  return entries;
}

function summary(item) {
  const id = own(item, '唯一标识'),
    name = own(item, '名称'),
    icon = own(item, '图标'),
    count = own(item, '堆叠数量');
  return typeof id === 'symbol' &&
    text(String(id)) &&
    text(name) &&
    text(icon, 128) &&
    Number.isSafeInteger(count) &&
    count > 0
    ? Object.freeze({ id: String(id), name, icon, count })
    : null;
}

function petGear(item) {
  const data = own(item, '自定义数据');
  if (!plainMap(data)) return null;
  const slots = get(data, '装备');
  if (slots == null) return [];
  if (
    typeof slots !== 'object' ||
    Array.isArray(slots) ||
    ![null, Object.prototype].includes(Object.getPrototypeOf(slots))
  )
    return null;
  const fields = Object.values(Object.getOwnPropertyDescriptors(slots));
  return fields.every((field) => Object.hasOwn(field, 'value'))
    ? fields.map((field) => field.value).filter(Boolean)
    : null;
}

function supportedPet(runtime, pet) {
  if (
    !supportedWorldActorPets.some(
      (name) =>
        typeof runtime.types[name] === 'function' &&
        Object.getPrototypeOf(pet) === runtime.types[name].prototype,
    )
  )
    return false;
  return ['放出或召回', '执行回合AI'].every((key) => {
    for (let object = pet; object; object = Object.getPrototypeOf(object)) {
      const field = Object.getOwnPropertyDescriptor(object, key);
      if (field) return Object.hasOwn(field, 'value') && typeof field.value === 'function';
    }
    return false;
  });
}

function carriedBundle(actor, pet, contents) {
  const gear = petGear(pet);
  if (!gear || own(pet, '是否已放置') === true) return null;
  const entries = [pet, ...gear];
  if (
    new Set(entries).size !== entries.length ||
    entries.some((item) => get(actor.inventory, own(item, '唯一标识')) !== item)
  )
    return null;
  const active = list(actor.activePets);
  if (!active) return null;
  for (const other of [...contents.map(([, item]) => item), ...active]) {
    if (other === pet) continue;
    const otherGear = petGear(other);
    if (otherGear?.some((item) => gear.includes(item))) return null;
  }
  return entries;
}

function itemIdle(runtime, actor, item, hidden) {
  const owner = getItemOwner(item),
    active = list(actor.activePets),
    timers = list(runtime.state.world.所有计时器 ?? []);
  if (
    !active ||
    !timers ||
    !(actor.activeScrolls instanceof Set) ||
    Object.getPrototypeOf(actor.activeScrolls) !== Set.prototype ||
    !item ||
    !Reflect.ownKeys(item).every((key) =>
      Object.hasOwn(Object.getOwnPropertyDescriptor(item, key) ?? {}, 'value'),
    )
  )
    return false;
  return (
    item instanceof runtime.types.物品 &&
    get(actor.inventory, own(item, '唯一标识')) === item &&
    (!owner || owner === actor) &&
    own(item, '是否隐藏') === hidden &&
    readTradeEquipmentState(actor, item) !== null &&
    own(item, '能否拾起') !== false &&
    own(item, '是否正常物品') !== false &&
    own(item, 'isActive') !== true &&
    !setHas.call(actor.activeScrolls, item) &&
    !active.includes(item) &&
    !isWorldActorWeaponBusy(item) &&
    !isPetInventoryOperationBusy(item) &&
    !worldExplorationBusy(runtime, item) &&
    (!timers.includes(item) || canRetireEquippedTradeTimer(runtime, actor, item))
  );
}

/** Resolve exact native objects, not client DTOs. Preparation never collects, stacks or detaches. */
export function resolveWorldTradeItems(runtime, actor, itemIds) {
  if (
    !isWorldActor(runtime, actor) ||
    !Array.isArray(itemIds) ||
    itemIds.length > MAX_TRADE_ITEMS ||
    itemIds.some((id) => !text(id) || !id.startsWith('Symbol(') || !id.endsWith(')')) ||
    new Set(itemIds).size !== itemIds.length
  )
    return refused('INVALID_ITEMS');
  const contents = inventory(actor);
  if (!contents) return refused('AMBIGUOUS_ITEM');
  const byId = new Map(contents.map(([, item]) => [String(own(item, '唯一标识')), item]));
  const items = [],
    entries = [],
    views = [];
  for (const id of itemIds) {
    const item = byId.get(id);
    if (!item) return refused('NO_ITEM');
    if (!itemIdle(runtime, actor, item, false)) return refused('ITEM_BUSY');
    let bundle = [item];
    if (typeof runtime.types.宠物 === 'function' && item instanceof runtime.types.宠物) {
      if (!supportedPet(runtime, item) || !plainMap(own(item, '自定义数据')))
        return refused('UNSUPPORTED_ITEM');
      bundle = carriedBundle(actor, item, contents);
      if (!bundle || bundle.length > 17) return refused('INVALID_BUNDLE');
    }
    if (bundle.some((part, index) => !itemIdle(runtime, actor, part, index !== 0) || !summary(part)))
      return refused('ITEM_BUSY');
    if (bundle.some((part) => entries.includes(part))) return refused('OVERLAPPING_ITEMS');
    const [main, ...attachments] = bundle.map(summary);
    items.push(item);
    entries.push(...bundle);
    views.push(Object.freeze({ ...main, attachments: Object.freeze(attachments) }));
  }
  if (entries.length > MAX_TRADE_ENTRIES) return refused('ITEM_LIMIT');
  const roots = {
    inventory: actor.inventory,
    equipment: actor.equipment,
    activePets: actor.activePets,
    activeScrolls: actor.activeScrolls,
  };
  const data = entries.map((item) => own(item, '自定义数据'));
  const equipment = entries.map((item) => readTradeEquipmentState(actor, item));
  return {
    ok: true,
    actor,
    itemIds: Object.freeze(itemIds.slice()),
    items: Object.freeze(items),
    entries: Object.freeze(entries),
    views: Object.freeze(views),
    current() {
      try {
        if (
          !isWorldActor(runtime, actor) ||
          Object.entries(roots).some(([key, value]) => actor[key] !== value)
        )
          return false;
        const currentEntries = [],
          currentViews = [];
        for (const item of items) {
          const pet = typeof runtime.types.宠物 === 'function' && item instanceof runtime.types.宠物;
          if (pet && !supportedPet(runtime, item)) return false;
          const bundle = pet ? carriedBundle(actor, item, entriesOf(actor.inventory)) : [item];
          if (!bundle || bundle.some((part, index) => !itemIdle(runtime, actor, part, index !== 0)))
            return false;
          const [main, ...attachments] = bundle.map(summary);
          if (!main || attachments.some((part) => !part)) return false;
          currentEntries.push(...bundle);
          currentViews.push({ ...main, attachments });
        }
        return (
          currentEntries.length === entries.length &&
          currentEntries.every((item, index) => {
            const state = readTradeEquipmentState(actor, item);
            return (
              item === entries[index] &&
              own(item, '自定义数据') === data[index] &&
              state?.equipped === equipment[index].equipped &&
              state?.slot === equipment[index].slot
            );
          }) &&
          JSON.stringify(currentViews) === JSON.stringify(views)
        );
      } catch {
        return false;
      }
    },
  };
}

function exclusiveObjects(runtime, quotes) {
  const selected = new Map(quotes.flatMap((quote) => quote.entries.map((item) => [item, quote.actor])));
  const symbols = new Map(),
    wireIds = new Map();
  const remember = (item) => {
    if (!(item instanceof runtime.types.物品)) return true;
    const id = own(item, '唯一标识');
    if (
      typeof id !== 'symbol' ||
      !text(String(id)) ||
      (symbols.has(id) && symbols.get(id) !== item) ||
      (wireIds.has(String(id)) && wireIds.get(String(id)) !== item)
    )
      return false;
    symbols.set(id, item);
    wireIds.set(String(id), item);
    return true;
  };
  const statusItems = (status) =>
    ['来源', '关联怪物'].every((key) => {
      const field = status && Object.getOwnPropertyDescriptor(status, key);
      return !field || (Object.hasOwn(field, 'value') && remember(field.value));
    });
  if (selected.size !== quotes.reduce((count, quote) => count + quote.entries.length, 0)) return false;
  for (const actor of runtime.players.list()) {
    if (
      !plainMap(actor.inventory) ||
      !plainMap(actor.equipment) ||
      !plainMap(actor.petStatuses) ||
      !(actor.activeScrolls instanceof Set) ||
      Object.getPrototypeOf(actor.activeScrolls) !== Set.prototype
    )
      return false;
    const active = list(actor.activePets);
    if (!active) return false;
    for (const [key, item] of entriesOf(actor.inventory)) {
      if (key !== own(item, '唯一标识') || !remember(item)) return false;
      if (selected.has(item) && selected.get(item) !== actor) return false;
      const data = own(item, '自定义数据');
      const slots = plainMap(data) ? get(data, '装备') : null;
      if (!slots || typeof slots !== 'object') continue;
      for (const descriptor of Object.values(Object.getOwnPropertyDescriptors(slots))) {
        if (!Object.hasOwn(descriptor, 'value')) return false;
        const gear = descriptor.value;
        if (!remember(gear)) return false;
        if (
          selected.has(gear) &&
          (!quotes.some((quote) => quote.actor === actor && quote.items.includes(item)) ||
            selected.get(gear) !== actor)
        )
          return false;
      }
    }
    if (
      valuesOf(actor.equipment).some(
        (item) =>
          !remember(item) ||
          (selected.has(item) &&
            (selected.get(item) !== actor || readTradeEquipmentState(actor, item)?.equipped !== true)),
      ) ||
      active.some((item) => selected.has(item)) ||
      [...nativeSetValues.call(actor.activeScrolls)].some((item) => selected.has(item))
    )
      return false;
    for (const pet of active) {
      if (!remember(pet)) return false;
      const data = own(pet, '自定义数据'),
        slots = plainMap(data) ? get(data, '装备') : null;
      if (
        slots &&
        Object.values(Object.getOwnPropertyDescriptors(slots)).some(
          (descriptor) =>
            !Object.hasOwn(descriptor, 'value') ||
            selected.has(descriptor.value) ||
            !remember(descriptor.value),
        )
      )
        return false;
    }
    const statuses = list(actor.statuses),
      summons = list(actor.summons);
    if (
      !statuses ||
      !summons ||
      !statuses.every(statusItems) ||
      !summons.every(remember) ||
      !valuesOf(actor.petStatuses).every(statusItems) ||
      [...nativeSetValues.call(actor.activeScrolls)].some((item) => !remember(item))
    )
      return false;
  }
  const timers = list(runtime.state.world.所有计时器 ?? []),
    dungeon = list(runtime.state.world.地牢, 512);
  if (
    !timers ||
    !dungeon ||
    timers.some(
      (item) =>
        !remember(item) ||
        (selected.has(item) && !canRetireEquippedTradeTimer(runtime, selected.get(item), item)),
    )
  )
    return false;
  for (const rawRow of dungeon) {
    const row = list(rawRow, 512);
    if (
      !row ||
      row.some((cell) => {
        const field = cell && Object.getOwnPropertyDescriptor(cell, '关联物品');
        return (
          field && (!Object.hasOwn(field, 'value') || selected.has(field.value) || !remember(field.value))
        );
      })
    )
      return false;
  }
  return true;
}

function finalInventory(actor, outgoing, incoming) {
  const original = inventory(actor);
  if (!original) return refused('AMBIGUOUS_ITEM');
  const removed = new Set(outgoing),
    final = original.filter(([, item]) => !removed.has(item));
  const ids = new Set(final.map(([id]) => String(id))),
    symbols = new Set(final.map(([id]) => id));
  for (const item of incoming) {
    const id = own(item, '唯一标识');
    if (symbols.has(id) || ids.has(String(id))) return refused('ID_COLLISION');
    symbols.add(id);
    ids.add(String(id));
    final.push([id, item]);
  }
  if (
    !Number.isSafeInteger(actor.inventoryCapacity) ||
    actor.inventoryCapacity < 0 ||
    final.filter(([, item]) => !own(item, '是否隐藏')).length > actor.inventoryCapacity
  )
    return refused('INVENTORY_FULL');
  return { ok: true, map: actor.inventory, original, final, capacity: actor.inventoryCapacity };
}

function unchanged(plan) {
  const current = entriesOf(plan.map);
  return (
    current.length === plan.original.length &&
    current.every(
      ([key, value], index) => key === plan.original[index][0] && value === plan.original[index][1],
    )
  );
}

/** Final capacity is checked on BOTH post-exchange bags; the original Map roots remain intact. */
export function prepareWorldItemExchange(runtime, quotes, authorizeCommit = () => false) {
  if (
    runtime.state.network?.联机模式 ||
    typeof authorizeCommit !== 'function' ||
    !Array.isArray(quotes) ||
    quotes.length !== 2 ||
    quotes[0].actor === quotes[1].actor ||
    quotes.some((quote) => !quote?.ok || !quote.current()) ||
    quotes[0].actor.inventory === quotes[1].actor.inventory ||
    !exclusiveObjects(runtime, quotes)
  )
    return refused('STALE_ITEMS');
  if (quotes.reduce((count, quote) => count + quote.entries.length, 0) > MAX_TRADE_ENTRIES)
    return refused('ITEM_LIMIT');
  const plans = quotes.map((quote, index) =>
    finalInventory(quote.actor, quote.entries, quotes[1 - index].entries),
  );
  const invalid = plans.find((plan) => !plan.ok);
  if (invalid) return invalid;
  const moves = quotes.flatMap((quote, index) =>
    quote.entries.map((item) => ({
      from: quote.actor,
      to: quotes[1 - index].actor,
      item,
    })),
  );
  const handoffs = prepareWorldTradeItemHandoffs(runtime, moves);
  if (handoffs?.ok === false) return handoffs;
  if (typeof handoffs?.current !== 'function' || typeof handoffs?.commit !== 'function')
    return refused('UNSUPPORTED_ITEM');
  let consumed = false;
  const current = () =>
    !consumed &&
    quotes.every(
      (quote, index) =>
        quote.current() &&
        quote.actor.inventory === plans[index].map &&
        quote.actor.inventoryCapacity === plans[index].capacity,
    ) &&
    plans.every(unchanged) &&
    handoffs.current() &&
    exclusiveObjects(runtime, quotes);
  return {
    current,
    commit() {
      if (runtime.state.network?.联机模式 || !authorizeCommit()) return refused('HOST_TASK_REQUIRED');
      if (!current()) return refused('STALE_ITEMS');
      consumed = true;
      // No native callbacks, public events, await points, collection or stacking inside this batch.
      for (const move of moves) remove(move.from.inventory, own(move.item, '唯一标识'));
      for (const move of moves) put(move.to.inventory, own(move.item, '唯一标识'), move.item);
      const applied = handoffs.commit();
      if (applied === false || applied?.ok === false)
        throw Object.assign(new Error('Prepared native trade handoff failed after commit'), {
          code: 'TRADE_COMMIT_FAILED',
        });
      return { ok: true, settled: true };
    },
  };
}
