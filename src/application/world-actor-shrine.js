import { ActorDirectory } from '../core/player-directory.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';
import { getItemOwner } from '../features/items/ownership.js';
import { applyWorldActorPermanentBuffs } from './world-actor-exploration-lifetime.js';
import { UPGRADE_HISTORY } from '../features/player/bonus-summary.js';
import {
  executeShrineWish,
  isShrineView,
  isNativeShrineCatalog,
  isSpentShrine,
} from '../features/items/shrine.js';
import {
  captureCleansingPriceSource,
  CLEANSING_PRICE_SOURCE,
} from '../features/items/cleansing-permanent-buffs.js';
import { captureStatusContainer, isCurrentStatusContainer } from '../features/player/actor-status-effect.js';
import { createShrineDialog } from '../ui/items/shrine-dialog.js';
import { createWorldActorMobilityTraversal } from './world-actor-mobility-traversal.js';
import { isWorldSwitchBusy } from './world-actor-switches.js';
import { isWorldTimerBusy } from './world-timer-context.js';
import { isWorldObstacleBusy, hasActorObstaclePlacement } from './world-actor-obstacles.js';
import { isWorldBombBusy } from './world-actor-bombs.js';
import { isWorldConsumableBusy } from './world-actor-consumables.js';
import { isWorldSeedBusy } from './world-actor-seeds.js';
import { isWorldCleansingBusy, hasWorldActorCleansing } from './world-actor-cleansing-stone.js';
import { hasWorldActorShop } from './world-actor-shop.js';
import { hasWorldActorFusion } from './world-actor-fusion.js';
import { hasWorldActorRepair } from './world-actor-repair.js';
import { hasWorldActorWish } from './world-actor-wishing-well.js';
import { hasWorldUpgrade } from './world-actor-upgrade.js';
import { isItemInteractionView } from '../features/network/item-interaction-state.js';

const sessions = new WeakMap(),
  indexes = new WeakMap(),
  sequences = new WeakMap();
const busy = new WeakMap(),
  busyShrines = new WeakSet(),
  watched = new WeakSet(),
  disposed = new WeakSet();
const usedDescription = '神龛的力量已经与你的命运交织在了一起。';
const member = (runtime, actor) =>
  runtime.players instanceof ActorDirectory &&
  actor != null &&
  (actor === getLocalActor(runtime) || isWorldActor(runtime, actor)) &&
  runtime.players.has(actor.id) &&
  runtime.players.require(actor.id) === actor;
const nativeMap = (value) =>
  value instanceof Map &&
  Object.getPrototypeOf(value) === Map.prototype &&
  value.get === Map.prototype.get &&
  value.set === Map.prototype.set &&
  value.has === Map.prototype.has &&
  value.entries === Map.prototype.entries &&
  value.values === Map.prototype.values;
const nativeSet = (value) =>
  value instanceof Set &&
  Object.getPrototypeOf(value) === Set.prototype &&
  value.add === Set.prototype.add &&
  value.has === Set.prototype.has &&
  value.values === Set.prototype.values;

function plainData(value, seen = new Set()) {
  if (value == null || typeof value === 'boolean' || typeof value === 'string') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value !== 'object' || seen.has(value)) return false;
  seen.add(value);
  if (value instanceof Set)
    return nativeSet(value) && value.size <= 4096 && [...value].every((id) => typeof id === 'string');
  if (!Array.isArray(value) && ![Object.prototype, null].includes(Object.getPrototypeOf(value))) return false;
  return Reflect.ownKeys(value).every((key) => {
    const field = Object.getOwnPropertyDescriptor(value, key);
    return (
      typeof key === 'string' &&
      !['__proto__', 'constructor', 'prototype'].includes(key) &&
      Object.hasOwn(field, 'value') &&
      plainData(field.value, seen)
    );
  });
}
const sameData = (value, expected) =>
  plainData(value) &&
  JSON.stringify(value, (_key, entry) => (entry instanceof Set ? [...entry] : entry)) ===
    JSON.stringify(expected, (_key, entry) => (entry instanceof Set ? [...entry] : entry));
const flags = (shrine) =>
  ['名称', '类型', '能否拾起', '是否正常物品', '是否隐藏', '阻碍怪物', '强化'].map((key) => [
    key,
    shrine[key],
  ]);

export function isNativeShrine(runtime, shrine) {
  const prototype = runtime.types.神龛?.prototype;
  return (
    !!shrine &&
    !!prototype &&
    Object.getPrototypeOf(shrine) === prototype &&
    shrine.尝试互动 === prototype.尝试互动 &&
    shrine.执行许愿 === prototype.执行许愿 &&
    nativeMap(shrine.自定义数据)
  );
}
export function isWorldShrineBusy(runtime) {
  return (busy.get(runtime) ?? 0) > 0;
}
export function hasWorldActorShrine(runtime, actor) {
  return sessions.get(actor)?.runtime === runtime;
}

function notify(record, data) {
  try {
    record.runtime.events?.emit?.('actor:interaction', { id: record.actor.id, data });
  } catch (error) {
    record.runtime.platform?.console?.warn?.('Shrine presentation failed', error);
  }
}
function notice(record, message, level, ...args) {
  const { runtime, actor } = record;
  runtime.events?.emit?.('actor:notification', { id: actor.id, message, level });
  check(record);
  if (actor === getLocalActor(runtime))
    runtime.rules.notifications?.显示通知?.call(void 0, message, level, ...args);
  check(record);
}
function release(record) {
  if (!record.locked) return;
  record.locked = false;
  const attributes = record.lockAttributes;
  const field = Object.getOwnPropertyDescriptor(attributes, '允许移动');
  if (
    field &&
    Object.hasOwn(field, 'value') &&
    field.writable &&
    Number.isSafeInteger(field.value) &&
    field.value > 0
  )
    attributes.允许移动 = field.value - 1;
}
function finish(record) {
  if (sessions.get(record.actor) !== record) {
    const late = record.dialog;
    record.dialog = null;
    late?.remove();
    return;
  }
  sessions.delete(record.actor);
  indexes.get(record.runtime)?.delete(record);
  release(record);
  const dialog = record.dialog;
  record.dialog = null;
  try {
    dialog?.remove();
  } finally {
    notify(record, { type: 'shrine', sessionId: record.sessionId, closed: true });
  }
}
export function cancelWorldActorShrine(runtime, actor) {
  const record = sessions.get(actor);
  if (record?.runtime === runtime) finish(record);
}

/** Inventory identities are captured once. Shrine effects never invoke item methods or decode
 * arbitrary item data; only the native durability/indestructible fields need write receipts. */
function captureItems(actor) {
  if (!nativeMap(actor.inventory) || !nativeMap(actor.equipment)) return null;
  const inventory = [...actor.inventory],
    equipment = [...actor.equipment];
  const items = [],
    dataOwners = new Map();
  for (const item of new Set([...inventory, ...equipment].map(([, item]) => item))) {
    if (item == null) continue;
    const descriptor = Object.getOwnPropertyDescriptor(item, '自定义数据');
    if (!descriptor || !Object.hasOwn(descriptor, 'value') || !nativeMap(descriptor.value)) return null;
    const data = descriptor.value,
      owner = getItemOwner(item);
    if (owner != null && owner !== actor) return null;
    if (dataOwners.has(data) && dataOwners.get(data) !== item) return null;
    dataOwners.set(data, item);
    const durable = data.has('耐久'),
      durability = data.get('耐久'),
      unbreakable = data.get('不可破坏');
    if (durable && (!Number.isFinite(durability) || durability < 0)) return null;
    if (unbreakable != null && typeof unbreakable !== 'boolean') return null;
    items.push({ item, data, id: item.唯一标识, owner, durable, durability, unbreakable });
  }
  return { inventory, equipment, items };
}
function sameEntries(map, snapshot) {
  return (
    nativeMap(map) &&
    map.size === snapshot.length &&
    [...map].every(
      ([key, value], index) => Object.is(key, snapshot[index][0]) && value === snapshot[index][1],
    )
  );
}
function itemsCurrent(record) {
  return (
    sameEntries(record.inventory, record.privateItems.inventory) &&
    sameEntries(record.equipment, record.privateItems.equipment) &&
    record.privateItems.items.every(
      (entry) =>
        entry.item.自定义数据 === entry.data &&
        nativeMap(entry.data) &&
        entry.item.唯一标识 === entry.id &&
        getItemOwner(entry.item) === entry.owner &&
        entry.data.has('耐久') === entry.durable &&
        Object.is(entry.data.get('耐久'), entry.durability) &&
        Object.is(entry.data.get('不可破坏'), entry.unbreakable),
    )
  );
}
function graphCurrent(record, comparePermanent = true) {
  const { runtime, actor, shrine, world } = record;
  return (
    sessions.get(actor) === record &&
    !disposed.has(runtime) &&
    member(runtime, actor) &&
    runtime.players === record.directory &&
    !runtime.state.network?.联机模式 &&
    runtime.state === record.state &&
    runtime.state.game === record.game &&
    record.game.prng === record.random &&
    runtime.state.world === world &&
    runtime.data === record.runtimeData &&
    runtime.types === record.types &&
    world.地牢 === record.dungeon &&
    world.当前层数 === record.floor &&
    world.地牢大小 === record.size &&
    world.房间地图 === record.roomMap &&
    record.dungeon[record.y] === record.row &&
    record.row[record.x] === record.cell &&
    record.cell.关联物品 === shrine &&
    actor.position === record.position &&
    plainData(record.position) &&
    actor.position.x === record.origin.x &&
    actor.position.y === record.origin.y &&
    actor.inventory === record.inventory &&
    actor.equipment === record.equipment &&
    itemsCurrent(record) &&
    actor.attributes === record.attributes &&
    plainData(record.attributes) &&
    actor.initialAttributes === record.initial &&
    sameData(record.initial, record.initialValues) &&
    actor.permanentBuffs === record.permanent &&
    actor.permanentBuffs.已获得效果 === record.ids &&
    nativeSet(record.ids) &&
    (!comparePermanent || sameData(record.permanent, record.permanentValues)) &&
    Number.isFinite(actor.attributes.当前生命值) &&
    actor.attributes.当前生命值 > 0 &&
    Number.isSafeInteger(actor.attributes.允许移动) &&
    (!record.locked || actor.attributes.允许移动 > 0) &&
    isCurrentStatusContainer(record.statusToken, record.statuses, actor.statuses) &&
    isNativeShrine(runtime, shrine) &&
    Object.getPrototypeOf(shrine) === record.prototype &&
    shrine.自定义数据 === record.data &&
    shrine.唯一标识 === record.id &&
    shrine.x === record.x &&
    shrine.y === record.y &&
    record.flags.every(([key, value]) => Object.is(shrine[key], value)) &&
    (getItemOwner(shrine) == null || getItemOwner(shrine) === actor) &&
    sameData(
      [...record.data].filter(([key]) => key !== '已许愿'),
      record.config,
    ) &&
    record.data.get('已许愿') === record.paid &&
    (shrine.效果描述 === record.description || (record.paid && shrine.效果描述 === usedDescription)) &&
    runtime.data.神龛效果列表 === record.catalog &&
    isNativeShrineCatalog(record.catalog)
  );
}
function current(record) {
  const valid = graphCurrent(record) && (!isSpentShrine(record.shrine) || record.busy);
  if (!valid && !record.busy) finish(record);
  return valid;
}
function check(record) {
  if (!graphCurrent(record)) throw new TypeError('Shrine execution owner expired');
}
function view(record) {
  return {
    type: 'shrine',
    sessionId: record.sessionId,
    id: String(record.id),
    floor: record.floor,
    x: record.x,
    y: record.y,
    title: '神龛祈愿',
    message:
      '你感觉到神龛正在呼唤你。\n是否献上你的一部分命运，换取一个永久的祝福……或诅咒？\n结果由神龛在确认后决定，这座神龛只回应一次。',
  };
}
export function getWorldActorShrineInteraction(runtime, actor) {
  const record = sessions.get(actor);
  return record?.runtime === runtime && !record.busy && current(record) ? view(record) : null;
}

/** Read consent only: expiry, exceptions and busy executions never retire through projection. */
export function peekWorldActorShrineInteraction(runtime, actor) {
  try {
    const record = sessions.get(actor);
    const publishable = () =>
      record?.runtime === runtime && !record.busy && graphCurrent(record) && !isSpentShrine(record.shrine);
    if (!publishable()) return null;
    const result = view(record);
    return publishable() ? result : null;
  } catch {
    return null;
  }
}
export function sweepWorldActorShrine(runtime, actor) {
  const record = sessions.get(actor);
  if (record?.runtime === runtime && !record.busy) current(record);
}
export function sweepWorldShrines(runtime) {
  for (const record of indexes.get(runtime) ?? []) if (!record.busy) current(record);
}
function watch(runtime) {
  if (watched.has(runtime)) return;
  watched.add(runtime);
  const off = runtime.players.onRemove((actor) => cancelWorldActorShrine(runtime, actor));
  const down = runtime.events?.on?.('actor:down', ({ id }) => {
    if (runtime.players.has(id)) cancelWorldActorShrine(runtime, runtime.players.require(id));
  });
  const floor = runtime.events?.on?.('team:arrived', () => {
    for (const record of indexes.get(runtime) ?? []) finish(record);
  });
  runtime.onDispose?.(() => {
    disposed.add(runtime);
    for (const record of indexes.get(runtime) ?? []) finish(record);
    off();
    down?.();
    floor?.();
    watched.delete(runtime);
  });
}
function otherAction(runtime, actor) {
  return (
    isWorldSwitchBusy(runtime) ||
    isWorldTimerBusy(runtime) ||
    isWorldObstacleBusy(runtime) ||
    isWorldBombBusy(runtime) ||
    isWorldConsumableBusy(runtime) ||
    isWorldSeedBusy(runtime) ||
    isWorldCleansingBusy(runtime) ||
    hasActorObstaclePlacement(runtime, actor) ||
    hasWorldActorShop(runtime, actor) ||
    hasWorldActorFusion(runtime, actor) ||
    hasWorldActorRepair(runtime, actor) ||
    hasWorldActorWish(runtime, actor) ||
    hasWorldActorCleansing(runtime, actor) ||
    hasWorldUpgrade(runtime, actor) ||
    actor.isGrappling ||
    actor.isTeleporting ||
    actor.isPlacingObstacle ||
    actor.itemTargetHandler ||
    actor.playerAnimation?.正在动画
  );
}
export function beginWorldActorShrine(runtime, actor, shrine, render = createShrineDialog) {
  if (
    !member(runtime, actor) ||
    disposed.has(runtime) ||
    runtime.state.network?.联机模式 ||
    !isNativeShrine(runtime, shrine) ||
    isWorldShrineBusy(runtime) ||
    busyShrines.has(shrine) ||
    isSpentShrine(shrine) ||
    !(actor.attributes.当前生命值 > 0)
  )
    return false;
  const old = sessions.get(actor);
  if (old && current(old)) {
    if (old.shrine !== shrine || old.busy) return false;
    notify(old, view(old));
    return true;
  }
  const world = runtime.state.world,
    x = shrine.x,
    y = shrine.y;
  if (
    actor.attributes.允许移动 !== 0 ||
    otherAction(runtime, actor) ||
    shrine.自定义数据.get('已许愿') !== false ||
    !Number.isSafeInteger(world.当前层数) ||
    !Number.isSafeInteger(x) ||
    !Number.isSafeInteger(y) ||
    x < 0 ||
    y < 0 ||
    x >= world.地牢大小 ||
    y >= world.地牢大小 ||
    world.地牢?.[y]?.[x]?.关联物品 !== shrine ||
    shrine.唯一标识 == null ||
    Math.abs(actor.position.x - x) + Math.abs(actor.position.y - y) > 1 ||
    (getItemOwner(shrine) != null && getItemOwner(shrine) !== actor) ||
    !plainData(actor.position) ||
    !plainData(actor.attributes) ||
    !plainData(actor.permanentBuffs) ||
    !plainData(actor.initialAttributes) ||
    !nativeSet(actor.permanentBuffs.已获得效果) ||
    !Array.isArray(actor.statuses) ||
    shrine.名称 !== '神龛' ||
    shrine.能否拾起 !== false ||
    shrine.是否正常物品 !== false ||
    !isNativeShrineCatalog(runtime.data.神龛效果列表) ||
    typeof runtime.state.game.prng !== 'function'
  )
    return false;
  const config = [...shrine.自定义数据].filter(([key]) => key !== '已许愿');
  if (!plainData(config)) return false;
  const privateItems = captureItems(actor);
  if (!privateItems) return false;
  if (actor === getLocalActor(runtime) && runtime.platform.document?.querySelector?.('.确认对话框遮罩'))
    return false;
  const sequence = (sequences.get(runtime) ?? 0) + 1;
  if (!Number.isSafeInteger(sequence)) return false;
  sequences.set(runtime, sequence);
  const record = {
    runtime,
    actor,
    shrine,
    world,
    directory: runtime.players,
    state: runtime.state,
    game: runtime.state.game,
    random: runtime.state.game.prng,
    runtimeData: runtime.data,
    types: runtime.types,
    prototype: Object.getPrototypeOf(shrine),
    dungeon: world.地牢,
    size: world.地牢大小,
    roomMap: world.房间地图,
    row: world.地牢[y],
    cell: world.地牢[y][x],
    floor: world.当前层数,
    x,
    y,
    id: shrine.唯一标识,
    data: shrine.自定义数据,
    config: structuredClone(config),
    flags: flags(shrine),
    description: shrine.效果描述,
    catalog: runtime.data.神龛效果列表,
    inventory: actor.inventory,
    equipment: actor.equipment,
    privateItems,
    position: actor.position,
    origin: { ...actor.position },
    attributes: actor.attributes,
    initial: actor.initialAttributes,
    initialValues: structuredClone(actor.initialAttributes),
    permanent: actor.permanentBuffs,
    ids: actor.permanentBuffs.已获得效果,
    beforePermanent: structuredClone(actor.permanentBuffs),
    permanentValues: structuredClone(actor.permanentBuffs),
    effect: null,
    phase: null,
    statuses: actor.statuses,
    statusToken: captureStatusContainer(actor.statuses),
    sessionId: 'shrine:' + sequence,
    paid: false,
    busy: true,
    locked: false,
    lockAttributes: actor.attributes,
    dialog: null,
  };
  if (!indexes.has(runtime)) indexes.set(runtime, new Set());
  sessions.set(actor, record);
  indexes.get(runtime).add(record);
  busy.set(runtime, (busy.get(runtime) ?? 0) + 1);
  busyShrines.add(shrine);
  let opened = false;
  try {
    if (!graphCurrent(record)) return false;
    if (
      (actor.position.x !== x || actor.position.y !== y) &&
      !createWorldActorMobilityTraversal(runtime, actor, () => check(record)).edge(
        actor.position.x,
        actor.position.y,
        x,
        y,
        false,
        true,
      )
    )
      return false;
    if (!isItemInteractionView(view(record))) return false;
    check(record);
    actor.attributes.允许移动++;
    record.locked = true;
    watch(runtime);
    if (!isShrineView(view(record))) return false;
    notify(record, view(record));
    check(record);
    if (actor === getLocalActor(runtime)) {
      record.dialog = render(
        runtime.platform.document,
        view(record),
        (accept) =>
          settleWorldActorShrine(runtime, actor, { sessionId: record.sessionId, accept }).used === true,
      );
      check(record);
    }
    opened = true;
    return true;
  } finally {
    record.busy = false;
    busyShrines.delete(shrine);
    busy.set(runtime, Math.max(0, (busy.get(runtime) ?? 1) - 1));
    if (!opened) finish(record);
  }
}

function expectedPermanent(record, effect, phase) {
  const expected = structuredClone(record.beforePermanent);
  switch (effect.id) {
    case '祝福_最大生命值':
      expected.最大生命值加成 = (expected.最大生命值加成 || 0) + 25;
      break;
    case '祝福_挖掘墙壁':
      expected.能挖掘墙壁 = true;
      break;
    case '祝福_永久攻击':
      expected.攻击加成 = (expected.攻击加成 || 0) + 2;
      break;
    case '祝福_初始能量':
      expected.初始能量加成 = (expected.初始能量加成 || 0) + 20;
      break;
    case '祝福_装备耐久': {
      const before = expected.耐久消耗减免 || 0;
      expected.耐久消耗减免 = before + Math.pow(1 - before, 2) / 4;
      break;
    }
    case '诅咒_随机掉落':
      expected.随机掉落 = true;
      break;
    case '诅咒_挑战增加':
      expected.挑战波数增加 = (expected.挑战波数增加 || 0) + 2;
      break;
    case '诅咒_怪物反伤':
      expected.怪物反伤 = (expected.怪物反伤 || 0) + 1;
      break;
    case '诅咒_能量流失':
      expected.能量流失 = (expected.能量流失 || 0) + 0.2;
      break;
    case '诅咒_商店涨价':
      captureCleansingPriceSource({ initialAttributes: record.initialValues, permanentBuffs: expected });
      expected.商店价格倍率 = (expected.商店价格倍率 || 0.2) * 1.5;
      break;
    case '诅咒_耐久减半':
      break;
    default:
      throw new TypeError('Unknown native shrine effect');
  }
  if (phase === 'id') expected.已获得效果.add(effect.id);
  return expected;
}
function rebuiltAttributes(record) {
  const expected = { ...record.initial };
  for (const key of Object.keys(record.permanent)) {
    if (key === '已获得效果' || key === CLEANSING_PRICE_SOURCE || key === UPGRADE_HISTORY) continue;
    const value = record.permanent[key];
    expected[key] =
      typeof expected[key] === 'number' && typeof value === 'number' ? (expected[key] || 0) + value : value;
  }
  expected.已获得神龛效果 = [...record.ids];
  return expected;
}
function portsFor(record) {
  const { runtime, actor, shrine } = record;
  const assertActor = (selected) => {
    if (selected !== actor) throw new TypeError('Invalid shrine actor');
    check(record);
  };
  return {
    assertActor,
    effects: {
      guard(selected) {
        assertActor(selected);
        return true;
      },
      getRandom(selected) {
        assertActor(selected);
        return record.random;
      },
      commitEffect(selected, effect, phase) {
        if (
          selected !== actor ||
          !['effect', 'id'].includes(phase) ||
          !record.catalog.includes(effect) ||
          (record.effect && record.effect !== effect) ||
          !graphCurrent(record, false)
        )
          return false;
        const expected = expectedPermanent(record, effect, phase);
        if (!sameData(record.permanent, expected)) return false;
        record.effect = effect;
        record.phase = phase;
        record.permanentValues = expected;
        check(record);
        return true;
      },
      commitDurability(selected, item, before, after) {
        assertActor(selected);
        const entry = record.privateItems.items.find((entry) => entry.item === item);
        if (
          !entry ||
          !entry.durable ||
          entry.unbreakable ||
          !Object.is(entry.durability, before) ||
          after !== Math.ceil(before / 2)
        )
          return false;
        if (record.effect && record.effect.id !== '诅咒_耐久减半') return false;
        record.effect = record.catalog.find((effect) => effect.id === '诅咒_耐久减半');
        Map.prototype.set.call(entry.data, '耐久', after);
        if (Map.prototype.get.call(entry.data, '耐久') !== after) return false;
        entry.durability = after;
        check(record);
        return true;
      },
      applyPermanentBuffs(selected) {
        assertActor(selected);
        const old = record.attributes,
          expected = rebuiltAttributes(record);
        applyWorldActorPermanentBuffs(runtime, actor);
        const rebuilt = actor.attributes;
        if (rebuilt === old || !sameData(rebuilt, expected))
          throw new TypeError('Shrine native attribute rebuild has no receipt');
        record.lastRebuild = { previous: old, attributes: rebuilt, expected };
        record.attributes = rebuilt;
        release(record);
        rebuilt.允许移动 = (rebuilt.允许移动 ?? 0) + 1;
        record.lockAttributes = rebuilt;
        record.locked = true;
        check(record);
      },
      acceptAttributeRebuild(selected, previous, attributes, expected) {
        const receipt = record.lastRebuild;
        return (
          selected === actor &&
          receipt?.previous === previous &&
          receipt.attributes === attributes &&
          record.attributes === attributes &&
          record.locked &&
          record.lockAttributes === attributes &&
          attributes.允许移动 === (receipt.expected.允许移动 ?? 0) + 1 &&
          sameData(receipt.expected, expected) &&
          sameData(attributes, { ...receipt.expected, 允许移动: (receipt.expected.允许移动 ?? 0) + 1 }) &&
          graphCurrent(record)
        );
      },
      refreshEquipment(selected) {
        assertActor(selected);
        if (actor === getLocalActor(runtime)) runtime.rules.equipment?.更新装备显示?.call(void 0);
        check(record);
      },
      refreshInventory(selected) {
        assertActor(selected);
        if (actor === getLocalActor(runtime)) runtime.rules.inventory?.更新背包显示?.call(void 0);
        check(record);
      },
      commitWish(selected, item) {
        assertActor(selected);
        if (item !== shrine || record.paid || record.phase !== 'id' || record.data.get('已许愿') !== false)
          return false;
        Map.prototype.set.call(record.data, '已许愿', true);
        record.paid = true;
        check(record);
        return true;
      },
      notify(selected, ...args) {
        assertActor(selected);
        notice(record, ...args);
      },
      log(selected, message, level) {
        assertActor(selected);
        runtime.events?.emit?.('actor:log', { id: actor.id, message, level });
        check(record);
        if (actor === getLocalActor(runtime))
          runtime.rules.notifications?.添加日志?.call(void 0, message, level);
        check(record);
      },
      render(selected) {
        assertActor(selected);
        runtime.rules.renderer?.绘制?.call(void 0);
        check(record);
      },
    },
  };
}
export function settleWorldActorShrine(runtime, actor, request) {
  const record = sessions.get(actor);
  const descriptors =
    request && typeof request === 'object' ? Object.getOwnPropertyDescriptors(request) : null;
  const validRequest =
    descriptors &&
    [Object.prototype, null].includes(Object.getPrototypeOf(request)) &&
    Reflect.ownKeys(descriptors).length === 2 &&
    ['sessionId', 'accept'].every((key) => descriptors[key] && Object.hasOwn(descriptors[key], 'value'));
  if (
    record?.runtime !== runtime ||
    record.busy ||
    isWorldShrineBusy(runtime) ||
    !validRequest ||
    descriptors.sessionId.value !== record.sessionId ||
    typeof descriptors.accept.value !== 'boolean'
  )
    return { used: false, code: 'INVALID_SESSION' };
  if (!current(record)) return { used: false, code: 'EXPIRED' };
  if (!descriptors.accept.value) {
    finish(record);
    return { used: true, cancelled: true };
  }
  record.busy = true;
  busyShrines.add(record.shrine);
  busy.set(runtime, (busy.get(runtime) ?? 0) + 1);
  try {
    const used = executeShrineWish(actor, record.shrine, record.catalog, portsFor(record)) === true;
    return {
      used,
      prayed: used,
      effectId: used ? (record.effect?.id ?? null) : null,
      paid: record.paid,
      ...(used ? {} : { code: 'UNSETTLED', attempted: isSpentShrine(record.shrine) }),
    };
  } catch (error) {
    if (error instanceof TypeError && error.message === 'Shrine execution owner expired')
      return {
        used: false,
        prayed: false,
        code: 'EXPIRED',
        paid: record.paid,
        attempted: isSpentShrine(record.shrine),
      };
    throw error;
  } finally {
    record.busy = false;
    busyShrines.delete(record.shrine);
    busy.set(runtime, Math.max(0, (busy.get(runtime) ?? 1) - 1));
    finish(record);
    if (record.paid || isSpentShrine(record.shrine))
      for (const other of indexes.get(runtime) ?? []) if (other.shrine === record.shrine) finish(other);
  }
}
