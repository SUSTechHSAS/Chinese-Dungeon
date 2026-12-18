import { roundDurability } from '../features/items/durability.js';
import { ActorDirectory } from '../core/player-directory.js';
import {
  activateAltar,
  damageAltar,
  giveAltarReward,
  getAltarInteractionPrompt,
} from '../features/items/altars.js';
import { getActiveEquipment } from '../features/player/equipment-query.js';
import { spendEnergy } from '../features/player/actor-resources.js';
import { getItemOwner } from '../features/items/ownership.js';
import { captureStatusContainer, isCurrentStatusContainer } from '../features/player/actor-status-effect.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor, itemDomainsFor } from './actor-rules.js';
import { runActorInventoryOperation } from './player-items.js';
import { markLocalIlluminationStale } from './lighting.js';
import { createAltarDialog } from '../ui/items/altar-dialog.js';
import { isItemInteractionView } from '../features/network/item-interaction-state.js';
import { triggerWorldActorEnvironmentalBomb } from './item-bomb.js';
import { isWorldShrineBusy, hasWorldActorShrine } from './world-actor-shrine.js';
import { isWorldCleansingBusy, hasWorldActorCleansing } from './world-actor-cleansing-stone.js';
import { hasWorldActorShop } from './world-actor-shop.js';
import { hasWorldActorFusion } from './world-actor-fusion.js';
import { hasWorldActorRepair } from './world-actor-repair.js';
import { hasWorldActorWish } from './world-actor-wishing-well.js';
import { hasWorldUpgrade } from './world-actor-upgrade.js';

export const supportedWorldActorAltars = Object.freeze(['祭坛类', '物品祭坛', '耐久祭坛', '背包扩容祭坛']);
const conditions = new Set([
  '献祭生命',
  '火焰净化',
  '力量考验',
  '爆炸冲击',
  '物品献祭',
  '能量灌注',
  '冰霜封印',
]);
const manual = new Set(['献祭生命', '物品献祭', '能量灌注']);
const automatic = new Set(['火焰净化', '冰霜封印', '爆炸冲击']);
const methods = ['尝试互动', '当被攻击', '激活', '给予奖励'];
const sources = new WeakMap(),
  sessions = new WeakMap(),
  pending = new WeakMap();
const busy = new WeakMap(),
  sequences = new WeakMap(),
  watched = new WeakSet(),
  disposed = new WeakSet();
const unsettled = new WeakMap();
class AltarRefusal extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}
const requireValue = (value, code = 'ALTAR_STALE') => {
  if (!value) throw new AltarRefusal(code);
  return value;
};
const nativeMap = (value) =>
  value instanceof Map &&
  Object.getPrototypeOf(value) === Map.prototype &&
  ['get', 'set', 'has', 'entries', 'values', 'delete'].every((name) => value[name] === Map.prototype[name]);
const field = (object, key) => {
  const descriptor = object && Object.getOwnPropertyDescriptor(object, key);
  return descriptor && Object.hasOwn(descriptor, 'value') ? descriptor.value : undefined;
};
const positive = (value) => Number.isFinite(value) && value > 0;
const member = (runtime, actor) =>
  runtime.players instanceof ActorDirectory &&
  actor != null &&
  (actor === getLocalActor(runtime) || isWorldActor(runtime, actor)) &&
  runtime.players.has(actor.id) &&
  runtime.players.require(actor.id) === actor;
const quantity = (item) => {
  const value = field(item, '堆叠数量');
  return Number.isSafeInteger(value) && value > 0 ? value : 0;
};

function permanentFingerprint(value, seen = new Set()) {
  if (value == null || typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number') return Number.isFinite(value) ? JSON.stringify(value) : null;
  if (typeof value !== 'object' || seen.has(value)) return null;
  seen.add(value);
  if (value instanceof Set) {
    if (Object.getPrototypeOf(value) !== Set.prototype || value.values !== Set.prototype.values) return null;
    const entries = [...value];
    return entries.every((entry) => typeof entry === 'string') ? JSON.stringify(entries) : null;
  }
  if (!Array.isArray(value) && ![Object.prototype, null].includes(Object.getPrototypeOf(value))) return null;
  const entries = [];
  for (const key of Reflect.ownKeys(value)) {
    if (key === 'length' && Array.isArray(value)) continue;
    if (typeof key !== 'string' || ['__proto__', 'constructor', 'prototype'].includes(key)) return null;
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !Object.hasOwn(descriptor, 'value')) return null;
    const encoded = permanentFingerprint(descriptor.value, seen);
    if (encoded === null) return null;
    entries.push([key, encoded]);
  }
  return JSON.stringify(entries);
}

export function isNativeAltar(runtime, altar) {
  if (!altar || !nativeMap(field(altar, '自定义数据'))) return false;
  const name = supportedWorldActorAltars.find((key) => {
    const Type = runtime.types[key];
    return (
      typeof Type === 'function' &&
      Object.getPrototypeOf(altar) === Type.prototype &&
      methods.every((method) => altar[method] === Type.prototype[method])
    );
  });
  const data = field(altar, '自定义数据');
  return (
    !!name &&
    field(altar, '类型') === '祭坛' &&
    field(altar, '能否拾起') === false &&
    field(altar, '是否正常物品') === false &&
    conditions.has(data.get('激活条件')) &&
    [undefined, false, true].includes(data.get('已激活'))
  );
}
/** A full bag can leave an activated altar with an unclaimed reward. */
export function isSpentAltar(altar) {
  const data = altar.自定义数据;
  return data.get('已激活') === true && data.get('奖励已领取') === true;
}
export function isWorldAltarBusy(runtime) {
  return (busy.get(runtime) ?? 0) > 0;
}
export function hasWorldActorAltar(runtime, actor) {
  return sessions.get(actor)?.runtime === runtime;
}
/** Preparation-only lookup. Unlike the historical save sweep, it never retires an attempt. */
export function peekUnsettledWorldAltars(runtime) {
  const entries = unsettled.get(runtime);
  if (!entries) return false;
  const world = runtime.state.world;
  for (const entry of entries) {
    const reachable =
      world === entry.world &&
      (world.地牢 === entry.dungeon ||
        (world.所有地牢层 instanceof Map &&
          [...world.所有地牢层.values()].some((floor) => floor.地牢数组 === entry.dungeon)));
    if (reachable && entry.dungeon[entry.y]?.[entry.x]?.关联物品 === entry.altar) return true;
  }
  return false;
}
/** Failed irreversible payments are not ordinary paid-but-unclaimed stock or a UI session. */
export function hasUnsettledWorldAltars(runtime) {
  const entries = unsettled.get(runtime);
  if (!entries) return false;
  const world = runtime.state.world;
  for (const entry of entries) {
    const reachable =
      world === entry.world &&
      (world.地牢 === entry.dungeon ||
        (world.所有地牢层 instanceof Map &&
          [...world.所有地牢层.values()].some((floor) => floor.地牢数组 === entry.dungeon)));
    if (!reachable || entry.dungeon[entry.y]?.[entry.x]?.关联物品 !== entry.altar) entries.delete(entry);
  }
  return entries.size > 0;
}
function rememberUnsettled(record) {
  let entries = unsettled.get(record.runtime);
  if (!entries) unsettled.set(record.runtime, (entries = new Set()));
  entries.add(record);
}

function settleDownedAltar(record) {
  const { runtime, actor, altar, data, state } = record,
    reachable =
      runtime.state.world === record.world &&
      (record.world.地牢 === record.dungeon ||
        (record.world.所有地牢层 instanceof Map &&
          [...record.world.所有地牢层.values()].some((floor) => floor.地牢数组 === record.dungeon))) &&
      record.dungeon[record.y]?.[record.x]?.关联物品 === altar &&
      altar.自定义数据 === data &&
      sources.get(altar) === state &&
      nativeMap(data) &&
      isNativeAltar(runtime, altar);
  if (reachable && (record.paidReceipt || state.used || record.expectedProgress !== null)) {
    const ownerId = String(actor.id),
      pendingReward = record.kind === '物品祭坛' && !record.rewardReceipt?.complete &&
        Array.isArray(data.get('库存')) && data.get('库存').length > 0;
    data.set('已激活', true);
    data.set('奖励领取者', ownerId);
    data.set('奖励已领取', !pendingReward);
    state.used = true;
    state.owner = pendingReward ? actor : null;
    state.ownerId = ownerId;
    state.claimed = !pendingReward;
    state.pending = null;
    state.blocked = false;
  }
  if (sessions.get(actor) === record) finish(record);
  unsettled.get(runtime)?.delete(record);
  if (!unsettled.get(runtime)?.size) unsettled.delete(runtime);
}

/** End a downed owner's interrupted payment once. Unclaimed item stock stays claimable after
 * revival, without a second payment; the old execution must not hold team recovery.
 */
export function retireWorldActorAltarRecovery(runtime, actor) {
  const entries = unsettled.get(runtime);
  if (!actor) return false;
  let changed = false;
  for (const record of pending.get(runtime) ?? []) {
    if (record.actor === actor && record.state.running === record &&
      (record.paidReceipt || record.state.used || record.expectedProgress !== null)) {
      record.abandonOnDown = true;
      changed = true;
    }
  }
  for (const record of [...(entries ?? [])]) {
    if (record.actor !== actor) continue;
    if (record.state?.running === record) record.abandonOnDown = true;
    else settleDownedAltar(record);
    changed = true;
  }
  return changed;
}

function notify(record, message, level = '信息') {
  record.check();
  record.runtime.events?.emit?.('actor:notification', { id: record.actor.id, message, level });
  record.check();
  if (record.actor === getLocalActor(record.runtime))
    record.runtime.rules.notifications?.显示通知?.call(void 0, message, level);
  record.check();
}
function publish(record, data) {
  record.runtime.events?.emit?.('actor:interaction', { id: record.actor.id, data });
}
function release(record) {
  if (!record.locked) return;
  record.locked = false;
  const descriptor = Object.getOwnPropertyDescriptor(record.lockAttributes, '允许移动');
  if (
    descriptor &&
    Object.hasOwn(descriptor, 'value') &&
    descriptor.writable &&
    Number.isSafeInteger(descriptor.value) &&
    descriptor.value > 0
  )
    record.lockAttributes.允许移动 = descriptor.value - 1;
}
function finish(record) {
  if (sessions.get(record.actor) !== record) return;
  record.cancelled = true;
  sessions.delete(record.actor);
  pending.get(record.runtime)?.delete(record);
  if (record.state.pending === record) record.state.pending = null;
  release(record);
  const dialog = record.dialog;
  record.dialog = null;
  try {
    dialog?.remove();
  } finally {
    publish(record, { type: 'altar', sessionId: record.sessionId, closed: true });
  }
}
export function cancelWorldActorAltar(runtime, actor) {
  const record = sessions.get(actor);
  if (record?.runtime === runtime) finish(record);
}
function watch(runtime) {
  if (watched.has(runtime)) return;
  watched.add(runtime);
  pending.set(runtime, new Set());
  const remove = runtime.players.onRemove((actor) => cancelWorldActorAltar(runtime, actor));
  const down = runtime.events?.on?.('actor:down', ({ id } = {}) => {
    for (const record of [...pending.get(runtime)]) if (record.actor.id === id) finish(record);
  });
  const floor = runtime.events?.on?.('team:arrived', () => {
    for (const record of [...pending.get(runtime)]) finish(record);
  });
  runtime.onDispose?.(() => {
    disposed.add(runtime);
    for (const record of [...pending.get(runtime)]) finish(record);
    remove();
    down?.();
    floor?.();
    pending.delete(runtime);
    unsettled.delete(runtime);
  });
}

function sourceState(runtime, actor, altar) {
  let state = sources.get(altar);
  const data = altar.自定义数据;
  if (!state) {
    const used = data.get('已激活') === true,
      owner = data.get('奖励领取者');
    state = {
      runtime,
      data,
      used,
      claimed: data.get('奖励已领取') === true,
      owner: null,
      ownerId: used && typeof owner === 'string' ? owner : null,
      pending: null,
      running: null,
      blocked: false,
    };
    if (used && state.ownerId && !state.claimed && runtime.players.has(state.ownerId)) {
      const restoredOwner = runtime.players.require(state.ownerId);
      if (member(runtime, restoredOwner)) state.owner = restoredOwner;
    }
    sources.set(altar, state);
  }
  requireValue(state.runtime === runtime && state.data === data && !state.blocked);
  requireValue(!state.used || data.get('已激活') === true, 'ALTAR_SPENT');
  if (state.used)
    requireValue(
      state.ownerId === data.get('奖励领取者') && state.claimed === (data.get('奖励已领取') === true),
      'ALTAR_SPENT',
    );
  return state;
}

function capture(runtime, actor, altar) {
  requireValue(
    !disposed.has(runtime) &&
      !runtime.state.network?.联机模式 &&
      member(runtime, actor) &&
      actor.attributes.当前生命值 > 0,
    'INVALID_ACTOR',
  );
  watch(runtime);
  requireValue(isNativeAltar(runtime, altar), 'INVALID_ALTAR');
  requireValue(nativeMap(actor.inventory) && nativeMap(actor.equipment), 'INVALID_INVENTORY');
  const runtimeState = runtime.state,
    runtimeData = runtime.data,
    world = runtimeState.world,
    directory = runtime.players,
    types = runtime.types,
    game = runtimeState.game;
  const dungeon = world.地牢,
    floor = world.当前层数,
    x = altar.x,
    y = altar.y;
  const id = field(altar, '唯一标识'),
    size = world.地牢大小,
    actorId = actor.id;
  requireValue(
    typeof id === 'symbol' && (!getItemOwner(altar) || getItemOwner(altar) === actor),
    'INVALID_ALTAR',
  );
  requireValue(
    Number.isSafeInteger(floor) &&
      Number.isSafeInteger(x) &&
      x >= 0 &&
      Number.isSafeInteger(y) &&
      y >= 0 &&
      Number.isSafeInteger(world.地牢大小) &&
      x < world.地牢大小 &&
      y < world.地牢大小,
    'INVALID_ALTAR',
  );
  const row = dungeon?.[y],
    cell = row?.[x];
  requireValue(cell && cell.关联物品 === altar, 'INVALID_ALTAR');
  const data = altar.自定义数据,
    state = sourceState(runtime, actor, altar);
  const condition = data.get('激活条件');
  const configKeys = ['激活条件', '需求伤害', '能量消耗', '扩容量', '最大扩展至'];
  const config = configKeys.map((key) => data.get(key));
  requireValue(condition !== '力量考验' || positive(data.get('需求伤害')), 'INVALID_ALTAR');
  requireValue(condition !== '能量灌注' || positive(data.get('能量消耗')), 'INVALID_ALTAR');
  const kind = supportedWorldActorAltars.find(
    (key) => Object.getPrototypeOf(altar) === types[key]?.prototype,
  );
  if (kind === '背包扩容祭坛')
    requireValue(
      Number.isSafeInteger(data.get('扩容量')) &&
        data.get('扩容量') > 0 &&
        Number.isSafeInteger(data.get('最大扩展至')) &&
        data.get('最大扩展至') > 0 &&
        Number.isSafeInteger(actor.inventoryCapacity) &&
        actor.inventoryCapacity >= 0,
      'INVALID_ALTAR',
    );
  const stock = kind === '物品祭坛' ? data.get('库存') : null;
  if (stock)
    requireValue(
      Array.isArray(stock) &&
        Object.getPrototypeOf(stock) === Array.prototype &&
        stock.shift === Array.prototype.shift &&
        stock.unshift === Array.prototype.unshift &&
        stock.length <= 4096 &&
        stock.every(
          (item) =>
            nativeMap(field(item, '自定义数据')) &&
            quantity(item) > 0 &&
            field(item, '是否正常物品') === true &&
            (!getItemOwner(item) || getItemOwner(item) === actor),
        ),
      'INVALID_STOCK',
    );
  if (kind === '物品祭坛') requireValue(stock, 'INVALID_STOCK');
  const position = actor.position,
    attributes = actor.attributes,
    inventory = actor.inventory,
    equipment = actor.equipment;
  const statuses = actor.statuses,
    statusToken = captureStatusContainer(statuses),
    initial = actor.initialAttributes,
    permanent = actor.permanentBuffs;
  const initialHash = permanentFingerprint(initial),
    permanentHash = permanentFingerprint(permanent);
  requireValue(initialHash !== null && permanentHash !== null, 'INVALID_PRIVATE_STATE');
  const page = actor.equipmentPage,
    pageSize = actor.equipmentPageSize;
  const inventoryCapacity = actor.inventoryCapacity,
    equipmentCapacity = actor.equipmentCapacity,
    domains = actor === getLocalActor(runtime) ? null : itemDomainsFor(runtime, actor);
  const origin = { x: position.x, y: position.y },
    prng = game.prng;
  const sourceMethods = methods.map((name) => altar[name]);
  const record = {
    runtime,
    actor,
    altar,
    state,
    world,
    directory,
    types,
    game,
    dungeon,
    floor,
    row,
    cell,
    data,
    condition,
    kind,
    x,
    y,
    inventory,
    equipment,
    attributes,
    initial,
    permanent,
    position,
    origin,
    stock,
    locked: false,
    dialog: null,
    cancelled: false,
    activationAllowed: false,
    rewardReceipt: null,
    progress: data.get('当前承受伤害') || 0,
    expectedProgress: null,
    paidReceipt: null,
    expectedCapacity: inventoryCapacity,
    stockItems: stock ? [...stock] : null,
    rewardActive: false,
  };
  record.check = ({ readonly = false } = {}) => {
    requireValue(
      !record.cancelled &&
        !disposed.has(runtime) &&
        member(runtime, actor) &&
        runtime.players === directory &&
        !runtime.state.network?.联机模式 &&
        runtime.state === runtimeState &&
        runtime.data === runtimeData &&
        runtime.state.world === world &&
        runtime.state.game === game &&
        runtime.types === types &&
        actor.id === actorId &&
        (domains === null || itemDomainsFor(runtime, actor) === domains) &&
        game.prng === prng &&
        world.地牢 === dungeon &&
        world.当前层数 === floor &&
        world.地牢大小 === size &&
        dungeon[y] === row &&
        row[x] === cell &&
        cell.关联物品 === altar &&
        altar.x === x &&
        altar.y === y &&
        altar.唯一标识 === id &&
        isNativeAltar(runtime, altar) &&
        altar.自定义数据 === data &&
        sources.get(altar) === state &&
        !state.blocked &&
        methods.every((name, index) => altar[name] === sourceMethods[index]) &&
        configKeys.every((key, index) => Object.is(data.get(key), config[index])) &&
        actor.position === position &&
        position.x === origin.x &&
        position.y === origin.y &&
        actor.attributes === attributes &&
        attributes.当前生命值 > 0 &&
        actor.inventory === inventory &&
        actor.equipment === equipment &&
        actor.equipmentPage === page &&
        actor.equipmentPageSize === pageSize &&
        actor.inventoryCapacity === record.expectedCapacity &&
        actor.equipmentCapacity === equipmentCapacity &&
        isCurrentStatusContainer(statusToken, statuses, actor.statuses) &&
        actor.initialAttributes === initial &&
        actor.permanentBuffs === permanent &&
        permanentFingerprint(initial) === initialHash &&
        permanentFingerprint(permanent) === permanentHash &&
        (!stock || data.get('库存') === stock),
    );
    if (stock) {
      const expected = record.rewardReceipt?.complete ? record.stockItems.slice(1) : record.stockItems;
      const matches = (items) =>
        stock.length === items.length && stock.every((item, index) => item === items[index]);
      requireValue(
        matches(expected) || (record.rewardActive && matches(record.stockItems.slice(1))),
        'INVALID_STOCK',
      );
    }
    if (record.locked)
      requireValue(
        actor.attributes === record.lockAttributes &&
          Number.isSafeInteger(actor.attributes.允许移动) &&
          actor.attributes.允许移动 > 0,
      );
    if (data.get('已激活') === true) {
      requireValue(state.used || record.activationAllowed, 'ALTAR_SPENT');
      requireValue(
        data.get('奖励领取者') === String(actor.id) && typeof data.get('奖励已领取') === 'boolean',
      );
      if (!state.used) {
        // A publication reader must not adopt an activation or its reward ownership.
        requireValue(!readonly, 'ALTAR_SPENT');
        state.used = true;
        state.owner = actor;
        state.ownerId = String(actor.id);
      }
      requireValue(state.owner === actor && state.ownerId === String(actor.id), 'REWARD_OWNER');
      if (data.get('奖励已领取') === true) {
        requireValue(state.claimed || record.rewardReceipt?.complete, 'REWARD_NOT_COMMITTED');
        if (!readonly) state.claimed = true;
      } else requireValue(!state.claimed, 'ALTAR_SPENT');
    } else requireValue(!state.used, 'ALTAR_SPENT');
    if (condition === '力量考验') {
      const value = data.get('当前承受伤害') || 0;
      requireValue(
        Number.isFinite(value) &&
          value >= 0 &&
          (Object.is(value, record.progress) || Object.is(value, record.expectedProgress)),
      );
    }
    return true;
  };
  record.call = (operation) => {
    record.check();
    const result = operation();
    record.check();
    return result;
  };
  record.random = () => {
    const value = record.call(() => prng.call(void 0));
    requireValue(Number.isFinite(value) && value >= 0 && value < 1, 'INVALID_RANDOM');
    return value;
  };
  record.check();
  return record;
}

function portsFor(record) {
  const { runtime, actor, altar, data } = record;
  return {
    trackReward: true,
    assertActor(selected) {
      requireValue(selected === actor);
      record.check();
    },
    random: record.random,
    data: {
      get colorTableLength() {
        record.check();
        return runtime.data.颜色表.length;
      },
    },
    types: {
      getItemAltar: () => runtime.types.物品祭坛,
      getDurabilityAltar: () => runtime.types.耐久祭坛,
      getCapacityAltar: () => runtime.types.背包扩容祭坛,
    },
    effects: {
      notify: (selected, message, level) => {
        requireValue(selected === actor);
        return notify(record, message, level);
      },
      planCellEffect: (selected, ...args) => {
        requireValue(selected === actor);
        return record.call(() => runtime.rules.effects.计划显示格子特效.call(void 0, ...args));
      },
      damageActor: (selected, victim, amount, source) => {
        requireValue(selected === actor && victim === actor && amount === 75);
        const before = actor.attributes.当前生命值;
        // Mark the attempted irreversible boundary before native damage's later UI callbacks.
        record.paidReceipt = { kind: 'life', before, attempted: true, complete: false };
        const accepted = record.call(() => runtime.rules.combat.伤害玩家.call(void 0, amount, source, actor));
        // Keep native armor/dodge/invulnerability rules; the 75-point damage request is the cost.
        requireValue(
          accepted !== false &&
            Number.isFinite(actor.attributes.当前生命值) &&
            actor.attributes.当前生命值 <= before,
          'SACRIFICE_NOT_COMMITTED',
        );
        record.paidReceipt = { kind: 'life', before, after: actor.attributes.当前生命值, complete: true };
        record.activationAllowed = true;
      },
      spendEnergy: (selected, amount) => {
        requireValue(selected === actor && positive(amount));
        const before = actor.attributes.当前能量值;
        const infinite = actor.attributes.开发者模式 === true && actor.attributes.调试无限能量 === true;
        if (!Number.isFinite(before) || (!infinite && before < amount)) return false;
        record.paidReceipt = { kind: 'energy', before, attempted: true, complete: false };
        const accepted = record.call(() =>
          spendEnergy(actor, amount, false, {
            getInfiniteEnergy: () => infinite,
            getInitialEnergy: () => runtime.state.game.自定义全局设置.初始能量值,
            getRefreshEquipment: () => () => {},
            getNotify: () => () => {},
          }),
        );
        requireValue(
          accepted === true && actor.attributes.当前能量值 === (infinite ? before : before - amount),
          'ENERGY_NOT_COMMITTED',
        );
        record.paidReceipt = { kind: 'energy', before, after: actor.attributes.当前能量值, complete: true };
        record.activationAllowed = true;
        return true;
      },
      getItemName: (selected, item) => {
        requireValue(
          selected === actor &&
            actor.inventory.get(item.唯一标识) === item &&
            (!getItemOwner(item) || getItemOwner(item) === actor),
        );
        return record.call(() => Reflect.apply(item.获取名称, item, []));
      },
      destroyItem: (selected, id, direct) => {
        requireValue(selected === actor && direct === true);
        const item = actor.inventory.get(id);
        requireValue(
          item && (!getItemOwner(item) || getItemOwner(item) === actor),
          'SACRIFICE_NOT_COMMITTED',
        );
        record.paidReceipt = { kind: 'item', id, attempted: true, complete: false };
        const accepted = record.call(() =>
          runActorInventoryOperation(runtime, actor, 'destroyItem', id, true),
        );
        requireValue(
          accepted === true &&
            actor.inventory.get(id) !== item &&
            ![...actor.equipment.values()].includes(item),
          'SACRIFICE_NOT_COMMITTED',
        );
        record.paidReceipt = { kind: 'item', id, complete: true };
        record.activationAllowed = true;
        return true;
      },
      collectItem: (selected, item, direct) => {
        requireValue(
          selected === actor && quantity(item) > 0 && (!getItemOwner(item) || getItemOwner(item) === actor),
        );
        record.check();
        requireValue(
          record.rewardActive &&
            item === record.stockItems[0] &&
            record.stock.length === record.stockItems.length - 1,
          'REWARD_NOT_COMMITTED',
        );
        const inventory = actor.inventory,
          id = field(item, '唯一标识'),
          incoming = quantity(item),
          incomingData = field(item, '自定义数据');
        const before = [...inventory.values()].reduce((total, entry) => total + quantity(entry), 0);
        let accepted, failure;
        try {
          accepted = runActorInventoryOperation(runtime, actor, 'collectItem', item, direct);
        } catch (error) {
          failure = error;
        }
        record.check();
        requireValue(
          field(item, '唯一标识') === id &&
            field(item, '自定义数据') === incomingData &&
            nativeMap(incomingData),
          'REWARD_NOT_COMMITTED',
        );
        const after = [...inventory.values()].reduce((total, entry) => total + quantity(entry), 0);
        const gained = after - before;
        // Native complete merges may leave the incoming object's quantity unchanged.
        const complete = gained === incoming;
        const remainder = complete ? 0 : quantity(item);
        requireValue(
          Number.isSafeInteger(gained) && gained >= 0 && gained + remainder === incoming,
          'REWARD_NOT_COMMITTED',
        );
        requireValue(
          complete ||
            (![...inventory.values()].includes(item) && ![...actor.equipment.values()].includes(item)),
          'REWARD_NOT_COMMITTED',
        );
        if (complete) {
          record.rewardReceipt = {
            kind: 'item',
            complete: true,
            gained,
            id,
            acknowledged: accepted === true,
          };
          return true; // A committed native pickup may already have succeeded before presentation failed.
        }
        if (failure) record.collectionFailure = failure;
        requireValue(
          accepted !== true && (!getItemOwner(item) || getItemOwner(item) === actor),
          'REWARD_NOT_COMMITTED',
        );
        return false; // Native partial stacks keep only the uncollected quantity in shared stock.
      },
      getActiveEquipment: (selected) => {
        requireValue(selected === actor);
        record.check();
        const active = getActiveEquipment(actor).filter((item) => item != null);
        requireValue(new Set(active).size === active.length, 'INVALID_EQUIPMENT');
        record.repairs = active
          .map((item) => {
            const id = field(item, '唯一标识'),
              itemData = field(item, '自定义数据');
            requireValue(
              nativeMap(itemData) &&
                actor.inventory.get(id) === item &&
                (!getItemOwner(item) || getItemOwner(item) === actor),
              'INVALID_EQUIPMENT',
            );
            return {
              item,
              id,
              data: itemData,
              before: itemData.get('耐久'),
              maximum: itemData.get('原耐久'),
              committed: false,
            };
          })
          .filter((entry) => entry.maximum);
        requireValue(
          record.repairs.every((entry) => positive(entry.maximum) && Number.isFinite(entry.before)),
          'INVALID_EQUIPMENT',
        );
        if (!record.repairs.length) record.rewardReceipt = { kind: 'repair', complete: true, items: 0 };
        return active;
      },
      commitDurability: (selected, item, before, maximum) => {
        requireValue(selected === actor);
        record.check();
        const entry = record.repairs?.find((value) => value.item === item);
        if (
          !entry ||
          entry.committed ||
          entry.before !== before ||
          entry.maximum !== maximum ||
          actor.inventory.get(entry.id) !== item ||
          item.自定义数据 !== entry.data ||
          entry.data.get('耐久') !== before ||
          (getItemOwner(item) && getItemOwner(item) !== actor)
        )
          return false;
        Map.prototype.set.call(entry.data, '耐久', maximum);
        // Only the exact native torch derives durability from this countdown on its next turn.
        if (Object.getPrototypeOf(item) === runtime.types.火把?.prototype)
          Map.prototype.set.call(entry.data, '倒计时', maximum);
        entry.committed =
          entry.data.get('耐久') === maximum &&
          (Object.getPrototypeOf(item) !== runtime.types.火把?.prototype ||
            entry.data.get('倒计时') === maximum);
        if (record.repairs.every((value) => value.committed))
          record.rewardReceipt = { kind: 'repair', complete: true, items: record.repairs.length };
        record.check();
        return entry.committed;
      },
      refreshEquipment: (selected) => {
        requireValue(selected === actor);
        if (actor === getLocalActor(runtime))
          return record.call(() => runtime.rules.equipment.更新装备显示.call(void 0));
        record.check();
      },
      setInventoryCapacity: (selected, value) => {
        requireValue(selected === actor);
        record.check();
        const before = actor.inventoryCapacity;
        requireValue(
          value === Math.min(data.get('最大扩展至'), before + data.get('扩容量')) &&
            Number.isSafeInteger(value),
          'CAPACITY_NOT_COMMITTED',
        );
        record.expectedCapacity = value;
        actor.inventoryCapacity = value;
        requireValue(actor.inventoryCapacity === value, 'CAPACITY_NOT_COMMITTED');
        record.rewardReceipt = { kind: 'capacity', complete: true, before, after: value };
        record.check();
      },
      refreshInventory: (selected) => {
        requireValue(selected === actor);
        if (actor === getLocalActor(runtime))
          return record.call(() => runtime.rules.inventory.更新背包显示.call(void 0));
        record.check();
      },
      giveReward: (selected, source) => {
        requireValue(selected === actor && source === altar);
        record.check();
        if (record.kind === '祭坛类') {
          record.rewardReceipt = { kind: 'empty', complete: true };
          data.set('奖励已领取', true);
          record.check();
          return true;
        }
        if (record.kind === '物品祭坛' && record.stock.length === 0)
          record.rewardReceipt = { kind: 'empty', complete: true };
        if (record.kind === '背包扩容祭坛' && actor.inventoryCapacity >= data.get('最大扩展至'))
          record.rewardReceipt = { kind: 'capacity', complete: true, unchanged: true };
        record.rewardActive = true;
        try {
          const result = giveAltarReward(actor, altar, record.ports);
          record.rewardActive = false;
          record.check();
          return result;
        } finally {
          record.rewardActive = false;
        }
      },
    },
  };
}

function run(record, operation) {
  const { runtime, state, actor } = record;
  if (isWorldAltarBusy(runtime) || state.running) return { used: false, code: 'BUSY' };
  state.running = record;
  busy.set(runtime, (busy.get(runtime) ?? 0) + 1);
  try {
    record.check();
    record.ports = portsFor(record);
    const value = operation(record.ports);
    record.check();
    return {
      used:
        value === true ||
        state.used ||
        (record.expectedProgress !== null && record.data.get('当前承受伤害') === record.expectedProgress),
      activated: state.used,
      rewardReceived: state.claimed,
      progress: record.data.get('当前承受伤害') ?? null,
    };
  } catch (error) {
    const pendingItem = record.kind === '物品祭坛' && record.data.get('奖励已领取') === false;
    if (
      (record.rewardReceipt?.complete || pendingItem) &&
      record.data.get('已激活') === true &&
      (!record.requiresWear || record.wearReceipt?.complete)
    ) {
      try {
        record.check();
        if (record.rewardReceipt?.complete) {
          record.data.set('奖励已领取', true);
          state.claimed = true;
        }
        return { used: true, activated: true, rewardReceived: state.claimed, presentationFailed: true };
      } catch {
        state.blocked = true;
      }
    }
    if (record.paidReceipt || state.used || record.expectedProgress !== null) {
      state.blocked = true;
      state.owner = null;
      rememberUnsettled(record);
    }
    return { used: false, code: error.code ?? 'ALTAR_ERROR', partial: !!record.paidReceipt || state.used };
  } finally {
    state.running = null;
    if (record.abandonOnDown) settleDownedAltar(record);
    if (state.claimed) state.owner = null; // A spent source must not keep a departed player body alive.
    busy.set(runtime, Math.max(0, (busy.get(runtime) ?? 1) - 1));
    markLocalIlluminationStale(runtime);
  }
}

function atReach(record, strength = false) {
  const distance = Math.abs(record.origin.x - record.x) + Math.abs(record.origin.y - record.y);
  if (strength) return distance === 1; // Native strength strikes precede the normal adjacent LOS gate.
  if (distance > 1) return false;
  return (
    distance === 0 ||
    record.runtime.rules.pathfinding.快速直线检查.call(
      void 0,
      record.origin.x,
      record.origin.y,
      record.x,
      record.y,
      1,
    )
  );
}

export function getWorldActorAltarInteraction(runtime, actor) {
  const record = sessions.get(actor);
  if (record?.runtime !== runtime) return null;
  try {
    record.check();
    return record.view;
  } catch {
    finish(record);
    return null;
  }
}

/** Consent publication reads one existing lease; it cannot capture, synchronize or finish it. */
export function peekWorldActorAltarInteraction(runtime, actor) {
  const record = sessions.get(actor);
  if (
    record?.runtime !== runtime ||
    isWorldAltarBusy(runtime) ||
    record.state.running ||
    record.state.blocked ||
    record.state.used ||
    record.cancelled ||
    !record.locked ||
    record.state.pending !== record ||
    !record.view
  )
    return null;
  try {
    record.check({ readonly: true });
    return record.data.get('已激活') === true ? null : record.view;
  } catch {
    return null;
  }
}

export function sweepWorldActorAltars(runtime, actor = null) {
  for (const record of [...(pending.get(runtime) ?? [])])
    if (!actor || actor === record.actor) {
      try {
        record.check();
      } catch {
        finish(record);
      }
    }
}
export function beginWorldActorAltar(runtime, actor, altar, render = createAltarDialog) {
  if (isWorldAltarBusy(runtime) || isWorldShrineBusy(runtime) || isWorldCleansingBusy(runtime)) return false;
  let record;
  try {
    const existing = sessions.get(actor);
    if (existing?.runtime === runtime) return !!getWorldActorAltarInteraction(runtime, actor);
    record = capture(runtime, actor, altar);
    requireValue(
      atReach(record) &&
        Number.isSafeInteger(actor.attributes.允许移动) &&
        actor.attributes.允许移动 === 0 &&
        !actor.itemTargetHandler &&
        !actor.isGrappling &&
        !actor.isTeleporting &&
        !actor.activeScrolls.size &&
        !hasWorldActorShrine(runtime, actor) &&
        !hasWorldActorCleansing(runtime, actor) &&
        !hasWorldActorShop(runtime, actor) &&
        !hasWorldActorFusion(runtime, actor) &&
        !hasWorldActorRepair(runtime, actor) &&
        !hasWorldActorWish(runtime, actor) &&
        !hasWorldUpgrade(runtime, actor),
      'INVALID_ACTOR',
    );
    if (record.state.used) {
      requireValue(
        !record.state.claimed && record.state.owner === actor && record.kind === '物品祭坛',
        'ALTAR_SPENT',
      );
      const result = run(record, (ports) => ports.effects.giveReward(actor, altar));
      return result.used;
    }
    if (!manual.has(record.condition)) {
      if (record.condition === '力量考验' && atReach(record, true))
        return strikeWorldActorAltar(runtime, actor, altar).used;
      notify(record, getAltarInteractionPrompt(altar).replace(/<br>/g, '\n'));
      return true;
    }
    requireValue(!record.state.pending, 'ALTAR_IN_USE');
    watch(runtime);
    const next = (sequences.get(runtime) ?? 0) + 1;
    requireValue(Number.isSafeInteger(next), 'SESSION_EXHAUSTED');
    sequences.set(runtime, next);
    record.sessionId = 'altar-' + next;
    record.view = Object.freeze({
      type: 'altar',
      sessionId: record.sessionId,
      id: String(altar.唯一标识),
      floor: record.floor,
      x: record.x,
      y: record.y,
      condition: record.condition,
      title: altar.名称,
      message: getAltarInteractionPrompt(altar).replace(/<br>/g, '\n'),
    });
    requireValue(isItemInteractionView(record.view), 'INVALID_ALTAR_VIEW');
    record.lockAttributes = actor.attributes;
    actor.attributes.允许移动++;
    record.locked = true;
    record.state.pending = record;
    sessions.set(actor, record);
    pending.get(runtime).add(record);
    record.check();
    if (actor === getLocalActor(runtime)) {
      record.dialog = render(
        runtime.platform.document,
        record.view,
        (accept) => settleWorldActorAltar(runtime, actor, { sessionId: record.sessionId, accept }).used,
      );
      record.check();
    } else publish(record, record.view);
    return true;
  } catch {
    if (record && sessions.get(actor) === record) finish(record);
    return false;
  }
}
export function settleWorldActorAltar(runtime, actor, request) {
  const record = sessions.get(actor);
  const descriptors =
    request && typeof request === 'object' ? Object.getOwnPropertyDescriptors(request) : null;
  if (
    record?.runtime !== runtime ||
    !descriptors ||
    ![Object.prototype, null].includes(Object.getPrototypeOf(request)) ||
    Reflect.ownKeys(descriptors).length !== 2 ||
    !['sessionId', 'accept'].every((key) => descriptors[key] && Object.hasOwn(descriptors[key], 'value')) ||
    descriptors.sessionId.value !== record.sessionId ||
    typeof descriptors.accept.value !== 'boolean'
  )
    return { used: false, code: 'INVALID_ALTAR_SESSION' };
  if (isWorldAltarBusy(runtime)) return { used: false, code: 'BUSY' };
  try {
    record.check();
  } catch {
    finish(record);
    return { used: false, code: 'ALTAR_STALE' };
  }
  if (!descriptors.accept.value) {
    finish(record);
    return { used: true, cancelled: true };
  }
  const result = run(record, (ports) => activateAltar(actor, record.altar, ports));
  if (result.activated || result.partial || record.state.blocked) finish(record);
  else record.dialog?.pending(false);
  return result;
}
export function strikeWorldActorAltar(runtime, actor, altar) {
  let record;
  try {
    record = capture(runtime, actor, altar);
    requireValue(
      !record.state.used &&
        record.condition === '力量考验' &&
        atReach(record, true) &&
        actor.attributes.允许移动 === 0,
      'INVALID_ALTAR',
    );
    const weapon = getActiveEquipment(actor).find(
      (item) => item?.类型 === '武器' && quantity(item) > 0 && item.自定义数据.get('冷却剩余') == 0,
    );
    requireValue(
      weapon &&
        actor.inventory.get(weapon.唯一标识) === weapon &&
        (!getItemOwner(weapon) || getItemOwner(weapon) === actor) &&
        nativeMap(weapon.自定义数据),
      'NO_READY_WEAPON',
    );
    const damage = weapon.攻击力,
      weaponData = weapon.自定义数据,
      weaponId = weapon.唯一标识;
    requireValue(positive(damage) && Number.isFinite(record.progress + damage), 'INVALID_DAMAGE');
    record.expectedProgress = record.progress + damage;
    record.activationAllowed = record.expectedProgress >= record.data.get('需求伤害');
    record.requiresWear = true;
    return run(record, (ports) => {
      let presentationFailure;
      try {
        damageAltar(actor, altar, damage, actor.position, ports);
      } catch (error) {
        // A reward-side UI exception cannot skip a still-owed native weapon settlement.
        record.check();
        requireValue(
          record.data.get('已激活') === true &&
            (record.rewardReceipt?.complete ||
              (record.kind === '物品祭坛' && record.data.get('奖励已领取') === false)),
        );
        presentationFailure = error;
      }
      record.check();
      requireValue(
        actor.inventory.get(weaponId) === weapon &&
          weapon.自定义数据 === weaponData &&
          (!getItemOwner(weapon) || getItemOwner(weapon) === actor),
      );
      // Keep native reward-before-wear order; a durability reward can repair this same weapon.
      const wear = weapon.耐久消耗,
        cooldown = weapon.最终冷却回合;
      requireValue(Number.isFinite(wear) && wear >= 0 && Number.isFinite(cooldown), 'INVALID_WEAPON');
      const before = weaponData.get('耐久'),
        after = roundDurability(before - wear);
      requireValue(Number.isFinite(before) && before > 0 && Number.isFinite(after), 'INVALID_WEAPON');
      weaponData.set('耐久', after);
      if (after <= 0) {
        requireValue(
          runActorInventoryOperation(runtime, actor, 'destroyItem', weaponId, true) === true &&
            actor.inventory.get(weaponId) !== weapon &&
            ![...actor.equipment.values()].includes(weapon),
          'WEAPON_WEAR_NOT_COMMITTED',
        );
        record.wearReceipt = { complete: true, before, after, destroyed: true };
      } else {
        weaponData.set('冷却剩余', cooldown);
        requireValue(
          weaponData.get('耐久') === after && weaponData.get('冷却剩余') === cooldown,
          'WEAPON_WEAR_NOT_COMMITTED',
        );
        record.wearReceipt = { complete: true, before, after, cooldown };
      }
      if (actor === getLocalActor(runtime)) runtime.rules.equipment.更新装备显示.call(void 0);
      if (presentationFailure) throw presentationFailure;
      return true;
    });
  } catch (error) {
    return { used: false, code: error.code ?? 'ALTAR_ERROR' };
  }
}
export function activateWorldActorFireAltar(runtime, actor, altar) {
  try {
    const record = capture(runtime, actor, altar);
    requireValue(automatic.has(record.condition) && !record.state.used, 'INVALID_ALTAR');
    record.activationAllowed = true;
    return run(record, (ports) => activateAltar(actor, altar, ports)).activated === true;
  } catch {
    return false;
  }
}
export function claimWorldActorAltarReward(runtime, actor, altar) {
  try {
    const record = capture(runtime, actor, altar);
    requireValue(
      record.state.used &&
        !record.state.claimed &&
        record.state.owner === actor &&
        record.kind === '物品祭坛' &&
        atReach(record),
      'ALTAR_SPENT',
    );
    return run(record, (ports) => ports.effects.giveReward(actor, altar));
  } catch (error) {
    return { used: false, code: error.code ?? 'ALTAR_ERROR' };
  }
}

/** Capture the real origin when native weapons resolve their world-entity method, not on a
 * later retained callback. Permanent bomb ownership is preserved by its own trigger bridge. */
export function getWorldActorWeaponEntityMethod(runtime, actor, entity, name) {
  if (name === '触发爆炸' && runtime.types.炸弹 && entity instanceof runtime.types.炸弹) {
    if (disposed.has(runtime) || !member(runtime, actor)) return () => false;
    watch(runtime);
    const state = runtime.state,
      world = state.world,
      dungeon = world.地牢,
      game = state.game,
      random = game.prng,
      size = world.地牢大小,
      floor = world.当前层数,
      types = runtime.types,
      directory = runtime.players,
      actorId = actor.id,
      domains = itemDomainsFor(runtime, actor),
      x = field(entity, 'x'),
      y = field(entity, 'y'),
      row = dungeon?.[y],
      cell = row?.[x],
      data = field(entity, '自定义数据'),
      id = field(entity, '唯一标识'),
      prototype = Object.getPrototypeOf(entity),
      method = prototype[name],
      owner = getItemOwner(entity),
      roots = ['attributes', 'inventory', 'equipment', 'position', 'initialAttributes', 'permanentBuffs'].map(
        (key) => [key, actor[key]],
      );
    const sourceMethod = () => {
      const own = Object.getOwnPropertyDescriptor(entity, name);
      return (
        Object.getPrototypeOf(entity) === prototype &&
        prototype[name] === method &&
        (!own || (Object.hasOwn(own, 'value') && own.value === method))
      );
    };
    return function () {
      if (
        this !== entity ||
        disposed.has(runtime) ||
        runtime.state !== state ||
        runtime.state.game !== game ||
        game.prng !== random ||
        runtime.state.world !== world ||
        world.地牢 !== dungeon ||
        world.地牢大小 !== size ||
        world.当前层数 !== floor ||
        runtime.types !== types ||
        runtime.players !== directory ||
        actor.id !== actorId ||
        !member(runtime, actor) ||
        itemDomainsFor(runtime, actor) !== domains ||
        dungeon?.[y] !== row ||
        row?.[x] !== cell ||
        cell?.关联物品 !== entity ||
        field(entity, 'x') !== x ||
        field(entity, 'y') !== y ||
        field(entity, '自定义数据') !== data ||
        typeof id !== 'symbol' ||
        field(entity, '唯一标识') !== id ||
        !sourceMethod() ||
        getItemOwner(entity) !== owner ||
        roots.some(([key, root]) => actor[key] !== root)
      )
        return false;
      return triggerWorldActorEnvironmentalBomb(runtime, actor, entity);
    };
  }
  if (name === '激活' && isNativeAltar(runtime, entity)) {
    let lease;
    try {
      lease = capture(runtime, actor, entity);
    } catch {
      return () => false;
    }
    return function (selected) {
      if (this !== entity || selected !== actor) return false;
      try {
        lease.check();
        requireValue(automatic.has(lease.condition) && !lease.state.used);
        lease.activationAllowed = true;
        return run(lease, (ports) => activateAltar(actor, entity, ports)).activated === true;
      } catch {
        return false;
      }
    };
  }
  return entity[name];
}
