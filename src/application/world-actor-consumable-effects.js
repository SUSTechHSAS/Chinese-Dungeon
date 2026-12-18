import { createInventoryBombWorldEffects, discardTorchWorldEffect } from './world-actor-fire-effects.js';

// These records are execution leases, never item/save fields. A retired source keeps its
// weak tombstone even when the original actor ID or cell is later reused.
const records = new WeakMap();
const retiredDrafts = new WeakMap();
const executing = new WeakMap();
const sourceNames = ['烟雾', '毒气', '照明弹光源'];
const integerFields = new Set(['爆炸时间', '中毒持续', '光照范围']);
const mapGet = Map.prototype.get;
const mapSet = Map.prototype.set;
const mapHas = Map.prototype.has;
const mapIterator = Map.prototype[Symbol.iterator];

function isNetworkProjection(runtime) {
  return Boolean(runtime.state.network?.联机模式);
}

function nativeSource(runtime, item) {
  if (!item || typeof item !== 'object') return null;
  for (const name of sourceNames) {
    const prototype = runtime.types[name]?.prototype;
    if (
      prototype &&
      Object.getPrototypeOf(item) === prototype &&
      item.更新倒计时 === prototype.更新倒计时 &&
      item.移除自身 === prototype.移除自身
    )
      return { name, prototype };
  }
  return null;
}

function isNativeData(data) {
  if (
    !(data instanceof Map) ||
    Object.getPrototypeOf(data) !== Map.prototype ||
    data.get !== mapGet ||
    data.set !== mapSet ||
    data.has !== mapHas ||
    data[Symbol.iterator] !== mapIterator ||
    Object.hasOwn(data, 'size')
  )
    return false;
  try {
    mapHas.call(data, '倒计时'); // A proxy with Map.prototype is not a native Map receiver.
    return true;
  } catch {
    return false;
  }
}

function validConfiguration(data, kind) {
  if (
    !isNativeData(data) ||
    !Number.isSafeInteger(data.get('倒计时')) ||
    !Number.isSafeInteger(data.get('爆炸时间')) ||
    data.get('爆炸时间') < 0
  )
    return false;
  for (const [key, value] of data) {
    if (key === '倒计时') continue;
    if (typeof value === 'number' && !Number.isFinite(value)) return false;
    if (integerFields.has(key) && (!Number.isSafeInteger(value) || value < 0)) return false;
    if (key === '中毒强度' && (!Number.isFinite(value) || value < 0)) return false;
  }
  if (kind === '毒气')
    return (
      typeof data.get('来源') === 'string' &&
      Number.isSafeInteger(data.get('中毒持续')) &&
      data.get('中毒持续') >= 0 &&
      Number.isFinite(data.get('中毒强度')) &&
      data.get('中毒强度') >= 0
    );
  if (kind === '照明弹光源') return Number.isSafeInteger(data.get('光照范围')) && data.get('光照范围') >= 0;
  return true;
}

function configurationCurrent(record) {
  const { item, data } = record;
  if (
    Object.getPrototypeOf(item) !== record.prototype ||
    item.更新倒计时 !== record.update ||
    item.移除自身 !== record.remove ||
    item.唯一标识 !== record.id ||
    item.自定义数据 !== data ||
    item.x !== record.x ||
    item.y !== record.y ||
    !validConfiguration(data, record.kind) ||
    data.size !== record.configuration.size
  )
    return false;
  for (const [key, value] of record.configuration)
    if (key !== '倒计时' && (!data.has(key) || !Object.is(data.get(key), value))) return false;
  for (const [key, value] of record.fields) if (!Object.is(item[key], value)) return false;
  return true;
}

function ownCell(record) {
  return record.context.dungeon[record.y]?.[record.x];
}

function retire(record) {
  if (record.retired) return false;
  record.retired = true;
  const cell = ownCell(record);
  if (cell?.关联物品 === record.item) {
    cell.关联物品 = null;
    if (cell.类型 === record.itemCellType) cell.类型 = null;
  }
  // The cleanup registry also owns cached-floor timers and descendants. It must use the
  // captured coordinates rather than a source that external code may have moved meanwhile.
  discardTorchWorldEffect(record.context, record.item, { x: record.x, y: record.y });
  return true;
}

function recordFor(runtime, item) {
  if (retiredDrafts.has(item) && retiredDrafts.get(item) !== runtime)
    throw new TypeError('Consumable draft belongs to another runtime');
  const record = records.get(item);
  if (record && record.runtime !== runtime)
    throw new TypeError('Consumable world effect belongs to another runtime');
  return record ?? null;
}

function registerSource(runtime, context, item) {
  if (retiredDrafts.has(item)) throw new TypeError('A retired consumable draft cannot be rebound');
  const source = nativeSource(runtime, item);
  if (!source) return; // Fire continues through the existing registry/fire lifecycle.
  if (recordFor(runtime, item)) return;
  const { x, y } = item;
  if (
    !Number.isSafeInteger(x) ||
    !Number.isSafeInteger(y) ||
    x < 0 ||
    y < 0 ||
    context.dungeon[y]?.[x]?.关联物品 !== item
  )
    throw new TypeError('Consumable world effect must be bound after actual placement');
  const data = item.自定义数据;
  const record = {
    runtime,
    context,
    item,
    kind: source.name,
    prototype: source.prototype,
    update: item.更新倒计时,
    remove: item.移除自身,
    id: item.唯一标识,
    itemCellType: runtime.data.单元格类型.物品,
    data,
    configuration: isNativeData(data) ? new Map(data) : new Map(),
    fields: new Map(
      ['强化', '颜色索引', '能否拾起', '是否正常物品', '是否为隐藏物品', '阻碍怪物'].map((key) => [
        key,
        item[key],
      ]),
    ),
    x,
    y,
    depth: 0,
    retired: false,
  };
  records.set(item, record);
  if (!validConfiguration(data, record.kind)) {
    retire(record);
    throw new TypeError('Consumable world effect configuration is invalid');
  }
}

/** Bind native clouds/light only after successful placement. Source inventory ownership is
 * deliberately not captured: a committed effect survives the pool's exhaustion or handoff.
 * localDomains/current/bind remain caller-owned options of the existing cleanup registry.
 */
export function createConsumableWorldEffects(runtime, actor, options = {}) {
  let context;
  context = createInventoryBombWorldEffects(runtime, actor, {
    ...options,
    current: () => {
      if (isNetworkProjection(runtime) || (options.current && !options.current())) return false;
      for (const record of executing.get(context) ?? []) if (!configurationCurrent(record)) return false;
      return true;
    },
    bind(scope, source) {
      registerSource(runtime, scope, source);
      options.bind?.(scope, source);
    },
  });
  executing.set(context, new Set());
  return context;
}

/** Read the original context, including its tombstone, without renewing it or acquiring a
 * local fallback. Callers must still enter withConsumableWorldEffect before applying effects.
 */
export function getConsumableWorldEffect(runtime, item) {
  return recordFor(runtime, item)?.context ?? null;
}

/** Retire only this source; shared statuses/fire descendants keep their existing registry life. */
export function discardConsumableWorldEffect(runtime, item) {
  const record = recordFor(runtime, item);
  if (record) return retire(record);
  // Known constructor drafts must not fall back to unowned local callbacks after refusal.
  if (item && typeof item === 'object') {
    retiredDrafts.set(item, runtime);
    return true;
  }
  return false;
}

/** Native world operations are synchronous. Depth permits the countdown's own removal call
 * after its cell is cleared; an expired or foreign source never becomes a local world effect.
 */
export function withConsumableWorldEffect(runtime, item, operation) {
  const record = recordFor(runtime, item);
  if (retiredDrafts.has(item)) return false;
  if (isNetworkProjection(runtime)) {
    if (record) retire(record);
    return false;
  }
  if (!record) return operation(null);
  if (
    record.retired ||
    !record.context.current() ||
    !configurationCurrent(record) ||
    (!record.depth && (ownCell(record)?.关联物品 !== item || !runtime.state.world.所有计时器.includes(item)))
  ) {
    retire(record);
    return false;
  }
  const running = executing.get(record.context);
  record.depth++;
  running.add(record);
  try {
    return operation(record.context);
  } finally {
    record.depth--;
    if (!record.depth) {
      running.delete(record);
      if (!record.context.current() || !configurationCurrent(record) || ownCell(record)?.关联物品 !== item)
        retire(record);
    }
  }
}
