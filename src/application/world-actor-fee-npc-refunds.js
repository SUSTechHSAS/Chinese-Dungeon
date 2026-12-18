import { isWorldActor } from './actor-rules.js';
import { getWorldFloorEpoch } from './world-floor-lifetime.js';
import { getItemOwner, releaseItemContext } from '../features/items/ownership.js';

// This receipt belongs to one synchronous native payment and its one no-space
// refund. It is not a save/replay transaction or a general effect rollback.
const MAX_INVENTORY = 4096,
  MAX_CONTAINER = 65536,
  MAX_REFERENCES = 2000000;
const mapPrototype = Map.prototype,
  mapEntries = mapPrototype.entries,
  mapHas = mapPrototype.has,
  mapSet = mapPrototype.set,
  mapClear = mapPrototype.clear,
  mapSize = Object.getOwnPropertyDescriptor(mapPrototype, 'size').get,
  setValues = Set.prototype.values,
  setSize = Object.getOwnPropertyDescriptor(Set.prototype, 'size').get,
  weakHas = WeakMap.prototype.has,
  weakGet = WeakMap.prototype.get;
const mapMethods = Object.freeze(
  Object.fromEntries(
    ['get', 'set', 'has', 'entries', 'values', 'delete', 'clear'].map((key) => [key, mapPrototype[key]]),
  ),
);
const own = (object, key) => {
  const field = object && Object.getOwnPropertyDescriptor(object, key);
  return field && Object.hasOwn(field, 'value') ? field.value : undefined;
};
const quantity = (value) => Number.isSafeInteger(value) && value >= 0;
const itemId = (value) =>
  (typeof value === 'symbol' || typeof value === 'string') &&
  String(value).length > 0 &&
  String(value).length <= 256;
function refuse(reason, cause) {
  const error = new TypeError(`Native fee currency receipt refused: ${reason}`);
  error.code = 'NATIVE_FEE_CURRENCY_UNPROVEN';
  if (cause !== undefined && cause !== null) error.cause = cause;
  throw error;
}
function nativeMap(value, limit = MAX_CONTAINER) {
  if (
    !value ||
    Object.getPrototypeOf(value) !== mapPrototype ||
    Object.hasOwn(value, 'size') ||
    Object.getOwnPropertyDescriptor(mapPrototype, 'size')?.get !== mapSize
  )
    refuse('map prototype');
  for (const [key, method] of Object.entries(mapMethods)) {
    const field = Object.getOwnPropertyDescriptor(value, key);
    if (
      own(mapPrototype, key) !== method ||
      (field && (!Object.hasOwn(field, 'value') || field.value !== method))
    )
      refuse('map method');
  }
  const size = Reflect.apply(mapSize, value, []);
  if (size > limit) refuse('map bound');
  return [...Reflect.apply(mapEntries, value, [])];
}
function fieldsOf(value, limit = 4096) {
  if (!value || typeof value !== 'object') refuse('native item object');
  const fields = Object.getOwnPropertyDescriptors(value);
  if (
    Reflect.ownKeys(fields).length > limit ||
    Reflect.ownKeys(fields).some((key) => !Object.hasOwn(fields[key], 'value'))
  )
    refuse('item data descriptor');
  return fields;
}
function sameFields(value, expected, count) {
  const fields = fieldsOf(value);
  const keys = Reflect.ownKeys(expected);
  return (
    Reflect.ownKeys(fields).length === keys.length &&
    keys.every((key) => {
      const actual = fields[key],
        previous = expected[key];
      return (
        actual &&
        actual.writable === previous.writable &&
        actual.enumerable === previous.enumerable &&
        actual.configurable === previous.configurable &&
        Object.is(actual.value, key === '堆叠数量' && count !== undefined ? count : previous.value)
      );
    })
  );
}
function sameMapData(map, expected) {
  if (map == null) return expected === null;
  const entries = nativeMap(map, 4096);
  return (
    expected !== null &&
    entries.length === expected.length &&
    entries.every(
      ([key, value], index) => Object.is(key, expected[index][0]) && Object.is(value, expected[index][1]),
    )
  );
}
function methodAt(object, key) {
  for (let prototype = object, depth = 0; prototype && depth < 16; depth++) {
    const field = Object.getOwnPropertyDescriptor(prototype, key);
    if (field) return Object.hasOwn(field, 'value') ? field.value : undefined;
    prototype = Object.getPrototypeOf(prototype);
  }
  return undefined;
}
function totals(entries, GoldPrototype) {
  let all = 0n,
    spendable = 0n;
  for (const [, item] of entries) {
    if (Object.getPrototypeOf(item) !== GoldPrototype) continue;
    const count = own(item, '堆叠数量'),
      hidden = own(item, '是否隐藏');
    if (!quantity(count) || typeof hidden !== 'boolean') refuse('currency count');
    all += BigInt(count);
    if (!hidden) spendable += BigInt(count);
  }
  return { all, spendable };
}

/** Descriptor-only alias discovery; native WeakMaps are probed with actual entity keys. */
function exclusiveCurrency(runtime, actor, entries, coins) {
  const targets = new Set(coins),
    ids = new Map(),
    wireIds = new Map();
  for (const coin of targets) {
    const id = own(coin, '唯一标识');
    if (
      !itemId(id) ||
      (ids.has(id) && ids.get(id) !== coin) ||
      (wireIds.has(String(id)) && wireIds.get(String(id)) !== coin)
    )
      refuse('currency identifier alias');
    ids.set(id, coin);
    wireIds.set(String(id), coin);
  }
  const bodies = [...new Set([...runtime.players.list(), runtime.players.local].filter(Boolean))];
  if (bodies.length > 129) refuse('body bound');
  const bodySet = new Set(bodies),
    allowed = new Set(entries.map(([, item]) => item)),
    seen = new WeakSet(),
    weakMaps = new Set(),
    entityKeys = new Set(targets),
    pending = [];
  let references = 0;
  const enqueue = (value) => {
    if (value !== null && typeof value === 'object') pending.push(value);
  };
  const inspectId = (value) => {
    const field = Object.getOwnPropertyDescriptor(value, '唯一标识');
    if (field && !Object.hasOwn(field, 'value')) refuse('alias identifier getter');
    const id = field?.value;
    if (
      itemId(id) &&
      ((ids.has(id) && ids.get(id) !== value) ||
        (wireIds.has(String(id)) && wireIds.get(String(id)) !== value))
    )
      refuse('currency identifier collision');
    if (field || Object.hasOwn(value, '当前生命值')) entityKeys.add(value);
  };
  for (const body of bodies) {
    if (body !== actor && body.inventory === actor.inventory) refuse('inventory map is shared by two bodies');
    for (const [key, item] of nativeMap(body.inventory, MAX_INVENTORY)) {
      if (key !== own(item, '唯一标识')) refuse('body inventory identifier');
      if (targets.has(item)) {
        if (body !== actor || !allowed.has(item)) refuse('currency belongs to another inventory');
      } else enqueue(item);
      inspectId(item);
    }
    for (const key of ['equipment', 'activePets', 'summons', 'statuses', 'petStatuses', 'activeScrolls'])
      enqueue(body[key]);
  }
  enqueue(runtime.state.world);
  const presentation = new Set(['显示元素', '血条元素', '进度条实例', 'DOM元素']);
  const drain = () => {
    while (pending.length) {
      const value = pending.pop();
      if (++references > MAX_REFERENCES) refuse('alias reference bound');
      if (targets.has(value) || value === actor.inventory) refuse('currency world/equipment/status alias');
      inspectId(value);
      if (bodySet.has(value) || seen.has(value)) continue;
      seen.add(value);
      const prototype = Object.getPrototypeOf(value);
      if (prototype === mapPrototype) {
        for (const [key, entry] of nativeMap(value)) {
          enqueue(key);
          enqueue(entry);
        }
      } else if (prototype === Set.prototype) {
        if (Reflect.apply(setSize, value, []) > MAX_CONTAINER) refuse('set bound');
        for (const entry of Reflect.apply(setValues, value, [])) enqueue(entry);
      } else if (prototype === WeakMap.prototype) {
        Reflect.apply(weakHas, value, [value]);
        weakMaps.add(value);
      }
      const keys = Reflect.ownKeys(value);
      if (keys.length > MAX_CONTAINER && !ArrayBuffer.isView(value)) refuse('object bound');
      if (Array.isArray(value) && value.length > 262144) refuse('array bound');
      for (const key of keys) {
        if (
          presentation.has(key) ||
          (ArrayBuffer.isView(value) && typeof key === 'string' && /^(0|[1-9]\d*)$/.test(key))
        )
          continue;
        const field = Object.getOwnPropertyDescriptor(value, key);
        if (!field || !Object.hasOwn(field, 'value')) refuse('alias data getter');
        enqueue(field.value);
      }
    }
  };
  drain();
  // WeakMap keys cannot be enumerated. Current/cached native items and monsters,
  // pets, summons and the selected coins supply the finite keys actually in scope.
  const probed = new WeakMap();
  let more = true;
  while (more) {
    more = false;
    for (const map of weakMaps) {
      let keys = probed.get(map);
      if (!keys) probed.set(map, (keys = new WeakSet()));
      for (const key of entityKeys) {
        if (keys.has(key)) continue;
        keys.add(key);
        if (++references > MAX_REFERENCES) refuse('weak alias reference bound');
        if (Reflect.apply(weakHas, map, [key])) enqueue(Reflect.apply(weakGet, map, [key]));
      }
    }
    if (pending.length) {
      drain();
      more = true;
    }
  }
}

export function prepareNativeFeePayment(runtime, actor, Gold, amount, check) {
  if (typeof check !== 'function' || !Number.isSafeInteger(amount) || amount <= 0)
    refuse('payment arguments');
  check();
  if (!isWorldActor(runtime, actor) || own(runtime.types, '金币') !== Gold || typeof Gold !== 'function')
    refuse('registered native currency actor');
  const types = runtime.types,
    Item = own(types, '物品'),
    GoldPrototype = own(Gold, 'prototype'),
    ItemPrototype = own(Item, 'prototype');
  if (!GoldPrototype || !ItemPrototype || Object.getPrototypeOf(GoldPrototype) !== ItemPrototype)
    refuse('native currency inheritance');
  const methods = ['当被收集', '可堆叠于', '比较自定义数据', '获取名称'].map((key) => [
    key,
    methodAt(GoldPrototype, key),
  ]);
  if (methods.some(([, method]) => typeof method !== 'function')) refuse('native currency methods');
  const state = runtime.state,
    runtimeData = runtime.data,
    directory = runtime.players,
    world = state.world,
    dungeon = world.地牢,
    floor = world.当前层数,
    epoch = getWorldFloorEpoch(runtime),
    inventory = actor.inventory,
    maximum = own(runtimeData, '最大堆叠数'),
    roots = ['attributes', 'position', 'equipment', 'statuses', 'petStatuses'].map((key) => [
      key,
      actor[key],
    ]),
    entries = nativeMap(inventory, MAX_INVENTORY),
    snapshots = [],
    byItem = new Map(),
    originalIds = new Set();
  if (!Number.isSafeInteger(maximum) || maximum <= 0) refuse('native stack maximum');
  for (const [id, item] of entries) {
    const fields = fieldsOf(item),
      prototype = Object.getPrototypeOf(item),
      owner = getItemOwner(item),
      gold = Object.prototype.isPrototypeOf.call(GoldPrototype, item),
      data = fields.自定义数据?.value;
    if (
      !itemId(id) ||
      fields.唯一标识?.value !== id ||
      byItem.has(item) ||
      originalIds.has(String(id)) ||
      (owner !== undefined && owner !== actor)
    )
      refuse('original inventory identity');
    if (
      gold &&
      (prototype !== GoldPrototype ||
        data == null ||
        !quantity(fields.堆叠数量?.value) ||
        fields.堆叠数量.writable !== true ||
        !Number.isSafeInteger(fields.最大堆叠数量?.value) ||
        fields.最大堆叠数量.value <= 0 ||
        typeof fields.是否隐藏?.value !== 'boolean' ||
        !methods.every(([key, method]) => methodAt(item, key) === method))
    )
      refuse('original native gold');
    const snapshot = {
      id,
      item,
      fields,
      prototype,
      owner,
      gold,
      count: fields.堆叠数量?.value,
      data: data == null ? null : nativeMap(data, 4096),
    };
    snapshots.push(snapshot);
    byItem.set(item, snapshot);
    originalIds.add(String(id));
  }
  const coins = snapshots.filter((entry) => entry.gold),
    before = totals(entries, GoldPrototype),
    fee = BigInt(amount),
    planned = new Map();
  let remaining = fee;
  for (const entry of coins) {
    const count = BigInt(entry.count),
      paid = entry.fields.是否隐藏.value || remaining === 0n ? 0n : count < remaining ? count : remaining;
    planned.set(entry.item, { count: Number(count - paid), removed: paid > 0n && paid === count });
    remaining -= paid;
  }
  const paidEntries = entries.filter(([, item]) => !planned.get(item)?.removed);
  let phase = 'prepared';
  const current = () => {
    check();
    if (
      runtime.state !== state ||
      runtime.types !== types ||
      runtime.data !== runtimeData ||
      own(types, '金币') !== Gold ||
      own(types, '物品') !== Item ||
      own(Gold, 'prototype') !== GoldPrototype ||
      own(Item, 'prototype') !== ItemPrototype ||
      Object.getPrototypeOf(GoldPrototype) !== ItemPrototype ||
      !methods.every(([key, method]) => methodAt(GoldPrototype, key) === method) ||
      runtime.players !== directory ||
      !isWorldActor(runtime, actor) ||
      runtime.state.world !== world ||
      world.地牢 !== dungeon ||
      world.当前层数 !== floor ||
      getWorldFloorEpoch(runtime) !== epoch ||
      actor.inventory !== inventory ||
      own(runtimeData, '最大堆叠数') !== maximum ||
      roots.some(([key, root]) => actor[key] !== root)
    )
      refuse('payment actor/world generation');
  };
  const unchanged = (entry, count = entry.count) => {
    if (
      Object.getPrototypeOf(entry.item) !== entry.prototype ||
      getItemOwner(entry.item) !== entry.owner ||
      !sameFields(entry.item, entry.fields, count) ||
      !sameMapData(entry.fields.自定义数据?.value, entry.data)
    )
      refuse('original item changed outside currency quantity');
  };
  const walletEquals = (expected, counts) => {
    const actual = nativeMap(inventory, MAX_INVENTORY);
    if (
      actual.length !== expected.length ||
      actual.some(([id, item], index) => id !== expected[index][0] || item !== expected[index][1])
    )
      refuse('original inventory order or membership');
    for (const entry of snapshots) unchanged(entry, entry.gold ? counts(entry) : entry.count);
    return actual;
  };
  current();
  exclusiveCurrency(
    runtime,
    actor,
    entries,
    coins.map((entry) => entry.item),
  );
  current();
  return Object.freeze({
    commitPayment() {
      if (phase !== 'prepared') refuse('payment receipt already consumed');
      phase = 'checking-payment';
      try {
        current();
        if (remaining !== 0n) refuse('payment was not affordable');
        const actual = walletEquals(paidEntries, (entry) => planned.get(entry.item).count),
          after = totals(actual, GoldPrototype);
        if (before.all - after.all !== fee || before.spendable - after.spendable !== fee)
          refuse('actual payment amount');
        exclusiveCurrency(
          runtime,
          actor,
          actual,
          coins.map((entry) => entry.item),
        );
        current();
        phase = 'paid';
        return true;
      } catch (error) {
        phase = 'failed';
        throw error;
      }
    },
    claimRefund() {
      if (phase !== 'paid') refuse('refund is not the one paid no-space operation');
      phase = 'claiming-refund';
      try {
        current();
        walletEquals(paidEntries, (entry) => planned.get(entry.item).count);
        current();
        phase = 'refunding';
        return true;
      } catch (error) {
        phase = 'failed';
        throw error;
      }
    },
    settleRefund(result, nativeError, refundItem) {
      if (phase !== 'refunding') refuse('refund settlement already consumed');
      phase = 'settling';
      try {
        current();
        const fields = fieldsOf(refundItem),
          id = fields.唯一标识?.value,
          owner = getItemOwner(refundItem);
        if (
          Object.getPrototypeOf(refundItem) !== GoldPrototype ||
          byItem.has(refundItem) ||
          !itemId(id) ||
          originalIds.has(String(id)) ||
          (owner !== undefined && owner !== actor) ||
          !quantity(fields.堆叠数量?.value) ||
          fields.堆叠数量.writable !== true ||
          fields.堆叠数量.value > amount ||
          fields.名称?.value !== '金币' ||
          fields.类型?.value !== '金币' ||
          fields.品质?.value !== 1 ||
          fields.强化?.value !== false ||
          fields.是否隐藏?.value !== false ||
          fields.能否拾起?.value !== true ||
          fields.最大堆叠数量?.value !== maximum ||
          fields.已装备?.value !== false ||
          fields.装备槽位?.value !== null ||
          fields.isActive?.value !== false ||
          fields.x?.value !== null ||
          fields.y?.value !== null ||
          !methods.every(([key, method]) => methodAt(refundItem, key) === method) ||
          nativeMap(fields.自定义数据?.value, 4096).length !== 0
        )
          refuse('refund is not its fresh native gold source');
        const actual = nativeMap(inventory, MAX_INVENTORY),
          carried = actual.length === paidEntries.length + 1;
        if (actual.length !== paidEntries.length && !carried) refuse('refund inventory membership');
        if (
          actual
            .slice(0, paidEntries.length)
            .some(([key, item], index) => key !== paidEntries[index][0] || item !== paidEntries[index][1]) ||
          (carried && (actual.at(-1)[0] !== id || actual.at(-1)[1] !== refundItem))
        )
          refuse('refund introduced an unrelated inventory write');
        let incoming = fee,
          physicalRemaining = fee,
          stopped = false;
        for (const entry of snapshots) {
          const count = own(entry.item, '堆叠数量');
          unchanged(entry, entry.gold ? count : entry.count);
          if (!entry.gold) continue;
          if (!quantity(count) || count < planned.get(entry.item).count)
            refuse('refund drained original gold');
          if (planned.get(entry.item).removed) {
            if (count !== 0 || Reflect.apply(mapHas, inventory, [entry.id]))
              refuse('refund resurrected a removed payment object');
            continue;
          }
          const previous = planned.get(entry.item).count,
            delta = BigInt(count - previous),
            compatible =
              ['类型', '名称', '图标', '品质', '强化'].every((key) =>
                Object.is(entry.fields[key]?.value, fields[key]?.value),
              ) && entry.data?.length === 0,
            maximumCount = entry.fields.最大堆叠数量?.value,
            eligible =
              compatible &&
              Number.isSafeInteger(maximumCount) &&
              maximumCount > previous &&
              previous < maximum;
          if (delta === 0n) {
            if (incoming > 0n && eligible) stopped = true;
            continue;
          }
          if (stopped || incoming === 0n || !eligible) refuse('credit is not a native refund stack prefix');
          const room = BigInt(maximumCount - previous),
            credit = room < incoming ? room : incoming;
          if (delta !== credit) refuse('native refund stack credit');
          if (incoming >= room) physicalRemaining -= room;
          incoming -= credit;
        }
        if (fields.堆叠数量.value !== Number(physicalRemaining)) refuse('native refund source remainder');
        if (carried && (stopped || incoming === 0n || BigInt(fields.堆叠数量.value) !== incoming))
          refuse('native refund source admission');
        const after = totals(actual, GoldPrototype),
          paidTotal = { all: before.all - fee, spendable: before.spendable - fee },
          received = after.all - paidTotal.all,
          spendableReceived = after.spendable - paidTotal.spendable;
        if (received < 0n || received > fee || spendableReceived < 0n || spendableReceived > received)
          refuse('refund has unrelated currency credit');
        if (received !== fee - incoming + (carried ? incoming : 0n))
          refuse('native refund credit conservation');
        exclusiveCurrency(runtime, actor, actual, [...coins.map((entry) => entry.item), refundItem]);
        current();
        if (received === fee && spendableReceived === fee) {
          if (!carried && getItemOwner(refundItem) === actor) releaseItemContext(refundItem, actor);
          phase = 'refunded';
          return true; // Return values/presentation exceptions are not currency receipts.
        }
        // A hidden stack may receive all nominal gold without returning spendable
        // money. Withdraw this refund's exact credit before restoring its payment.
        if (spendableReceived >= fee) refuse('refund compensation would duplicate credit');
        current();
        if (getItemOwner(refundItem) === actor) releaseItemContext(refundItem, actor);
        for (const entry of coins) Object.defineProperty(entry.item, '堆叠数量', entry.fields.堆叠数量);
        Reflect.apply(mapClear, inventory, []);
        for (const [key, item] of entries) Reflect.apply(mapSet, inventory, [key, item]);
        walletEquals(entries, (entry) => entry.count);
        const restored = totals(entries, GoldPrototype);
        if (restored.all !== before.all || restored.spendable !== before.spendable)
          refuse('quiet refund amount');
        current();
        phase = 'refunded';
        return true;
      } catch (error) {
        phase = 'failed';
        if (nativeError && error !== nativeError && error.cause === undefined) error.cause = nativeError;
        throw error;
      }
    },
  });
}
