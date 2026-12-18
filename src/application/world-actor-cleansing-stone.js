import { ActorDirectory } from '../core/player-directory.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';
import { getItemOwner } from '../features/items/ownership.js';
import { applyWorldActorPermanentBuffs } from './world-actor-exploration-lifetime.js';
import { useCleansingStone, isCleansingStoneView } from '../features/items/cleansing-stone.js';
import { UPGRADE_HISTORY } from '../features/player/bonus-summary.js';
import {
  prepareCleansingPermanentBuffs,
  CLEANSING_PRICE_SOURCE,
} from '../features/items/cleansing-permanent-buffs.js';
import {
  ActorStatusEffect,
  getStatusContext,
  captureStatusContainer,
  isCurrentStatusContainer,
  retireActorStatusEffect,
  detachRetiredActorBodyStatus,
} from '../features/player/actor-status-effect.js';
import { createCleansingStoneDialog } from '../ui/items/cleansing-stone-dialog.js';
import { createWorldActorMobilityTraversal } from './world-actor-mobility-traversal.js';
import { isWorldSwitchBusy } from './world-actor-switches.js';
import { isWorldTimerBusy } from './world-timer-context.js';
import { isWorldObstacleBusy, hasActorObstaclePlacement } from './world-actor-obstacles.js';
import { isWorldBombBusy } from './world-actor-bombs.js';
import { isWorldConsumableBusy } from './world-actor-consumables.js';
import { isWorldSeedBusy } from './world-actor-seeds.js';
import { hasWorldActorShop } from './world-actor-shop.js';
import { hasWorldActorFusion } from './world-actor-fusion.js';
import { hasWorldActorRepair } from './world-actor-repair.js';
import { hasWorldActorWish } from './world-actor-wishing-well.js';
import { hasWorldUpgrade } from './world-actor-upgrade.js';
import { isWorldShrineBusy, hasWorldActorShrine } from './world-actor-shrine.js';
import { isItemInteractionView } from '../features/network/item-interaction-state.js';

const sessions = new WeakMap(),
  indexes = new WeakMap(),
  sequences = new WeakMap();
const busy = new WeakMap(),
  busyStones = new WeakSet(),
  spent = new WeakSet(),
  watched = new WeakSet(),
  disposed = new WeakSet();
const negative = new Set(['中毒', '缓慢', '腐蚀', '眩晕', '火焰', '恐惧', '牵制']);
const catalogIds = new Set([
  '祝福_最大生命值',
  '祝福_挖掘墙壁',
  '祝福_永久攻击',
  '祝福_初始能量',
  '祝福_装备耐久',
  '诅咒_随机掉落',
  '诅咒_挑战增加',
  '诅咒_怪物反伤',
  '诅咒_能量流失',
  '诅咒_商店涨价',
  '诅咒_耐久减半',
]);
const usedDescription = '石砚中的清水已经浑浊，失去了力量。';
const member = (runtime, actor) =>
  runtime.players instanceof ActorDirectory &&
  actor != null &&
  (actor === getLocalActor(runtime) || isWorldActor(runtime, actor)) &&
  runtime.players.has(actor.id) &&
  runtime.players.require(actor.id) === actor;
const mapData = (value) =>
  value instanceof Map &&
  Object.getPrototypeOf(value) === Map.prototype &&
  value.get === Map.prototype.get &&
  value.set === Map.prototype.set &&
  value.entries === Map.prototype.entries;

function plainData(value, seen = new Set()) {
  if (value == null || typeof value === 'boolean' || typeof value === 'string') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value !== 'object' || seen.has(value)) return false;
  seen.add(value);
  if (value instanceof Set) {
    return (
      Object.getPrototypeOf(value) === Set.prototype &&
      value.size <= 4096 &&
      [...value].every((item) => typeof item === 'string')
    );
  }
  if (
    Object.getPrototypeOf(value) !== Object.prototype &&
    Object.getPrototypeOf(value) !== null &&
    !Array.isArray(value)
  )
    return false;
  return Reflect.ownKeys(value).every((key) => {
    if (typeof key !== 'string' || ['__proto__', 'constructor', 'prototype'].includes(key)) return false;
    const field = Object.getOwnPropertyDescriptor(value, key);
    return Object.hasOwn(field, 'value') && plainData(field.value, seen);
  });
}
function sameData(value, snapshot) {
  return (
    plainData(value) &&
    JSON.stringify(value, (_key, field) => (field instanceof Set ? [...field] : field)) ===
      JSON.stringify(snapshot, (_key, field) => (field instanceof Set ? [...field] : field))
  );
}
function flags(stone) {
  return ['名称', '类型', '能否拾起', '是否正常物品', '是否隐藏', '阻碍怪物', '强化'].map((key) => [
    key,
    stone[key],
  ]);
}
export function isNativeCleansingStone(runtime, stone) {
  const prototype = runtime.types.洗身砚?.prototype;
  return (
    !!stone &&
    !!prototype &&
    Object.getPrototypeOf(stone) === prototype &&
    stone.尝试互动 === prototype.尝试互动 &&
    stone.使用 === prototype.使用 &&
    mapData(stone.自定义数据)
  );
}
export function isWorldCleansingBusy(runtime) {
  return (busy.get(runtime) ?? 0) > 0;
}
export function hasWorldActorCleansing(runtime, actor) {
  return sessions.get(actor)?.runtime === runtime;
}

function notify(record, data) {
  try {
    record.runtime.events?.emit?.('actor:interaction', { id: record.actor.id, data });
  } catch (error) {
    record.runtime.platform?.console?.warn?.('Cleansing-stone presentation failed', error);
  }
}
function notice(runtime, actor, message, level = '错误') {
  runtime.events?.emit?.('actor:notification', { id: actor.id, message, level });
  if (actor === getLocalActor(runtime)) runtime.rules.notifications?.显示通知?.call(void 0, message, level);
}
function release(record) {
  if (!record.locked) return;
  record.locked = false;
  const attributes = record.lockAttributes;
  if (Number.isSafeInteger(attributes.允许移动) && attributes.允许移动 > 0) attributes.允许移动--;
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
  dialog?.remove();
  notify(record, { type: 'cleansingStone', sessionId: record.sessionId, closed: true });
}
export function cancelWorldActorCleansing(runtime, actor) {
  const record = sessions.get(actor);
  if (record?.runtime === runtime) finish(record);
}
function graphCurrent(record) {
  const { runtime, actor, stone, world } = record;
  return (
    sessions.get(actor) === record &&
    !disposed.has(runtime) &&
    member(runtime, actor) &&
    !runtime.state.network?.联机模式 &&
    runtime.state === record.state &&
    runtime.state.world === world &&
    runtime.data === record.runtimeData &&
    world.地牢 === record.dungeon &&
    world.当前层数 === record.floor &&
    world.地牢大小 === record.size &&
    world.房间地图 === record.roomMap &&
    record.dungeon[record.y] === record.row &&
    record.row[record.x] === record.cell &&
    record.cell.关联物品 === stone &&
    actor.position === record.position &&
    actor.position.x === record.origin.x &&
    actor.position.y === record.origin.y &&
    actor.inventory === record.inventory &&
    actor.equipment === record.equipment &&
    actor.attributes === record.attributes &&
    actor.initialAttributes === record.initial &&
    sameData(record.initial, record.initialValues) &&
    actor.permanentBuffs === record.permanent &&
    sameData(record.permanent, record.permanentValues) &&
    Number.isFinite(actor.attributes.当前生命值) &&
    actor.attributes.当前生命值 > 0 &&
    Number.isSafeInteger(actor.attributes.允许移动) &&
    (!record.locked || actor.attributes.允许移动 > 0) &&
    isCurrentStatusContainer(record.statusToken, record.statuses, actor.statuses) &&
    isNativeCleansingStone(runtime, stone) &&
    stone.自定义数据 === record.data &&
    stone.唯一标识 === record.id &&
    stone.x === record.x &&
    stone.y === record.y &&
    record.flags.every(([key, value]) => Object.is(stone[key], value)) &&
    (getItemOwner(stone) == null || getItemOwner(stone) === actor) &&
    sameData(
      [...record.data].filter(([key]) => key !== '已使用'),
      record.config,
    ) &&
    record.data.get('已使用') === record.paid &&
    (stone.效果描述 === record.description || (record.paid && stone.效果描述 === usedDescription)) &&
    (stone.颜色索引 === record.color || (record.paid && stone.颜色索引 === record.colorCount)) &&
    runtime.data.神龛效果列表 === record.catalog &&
    record.catalog.length === record.effects.length &&
    record.effects.every(
      (entry, index) =>
        record.catalog[index] === entry.effect &&
        entry.effect.id === entry.id &&
        entry.effect.类型 === entry.type &&
        entry.effect.apply === entry.apply &&
        entry.effect.deapply === entry.deapply,
    ) &&
    runtime.data.颜色表 === record.colors &&
    record.colors.length === record.colorCount
  );
}
function current(record) {
  const valid = graphCurrent(record) && (!record.paid || record.busy);
  if (!valid && !record.busy) finish(record);
  return valid;
}
function check(record) {
  if (!graphCurrent(record)) throw new TypeError('Cleansing-stone execution owner expired');
}
function view(record) {
  return {
    type: 'cleansingStone',
    sessionId: record.sessionId,
    id: String(record.id),
    floor: record.floor,
    x: record.x,
    y: record.y,
    title: '洗身砚净化',
    message: '你确定要用这方石砚洗涤自身吗？\n这会移除神龛和药水带来的负面效果，并保留已有祝福与升级。',
  };
}
export function getWorldActorCleansingInteraction(runtime, actor) {
  const record = sessions.get(actor);
  return record?.runtime === runtime && !record.busy && current(record) ? view(record) : null;
}

/** Read consent only: expiry, exceptions and busy executions never retire through projection. */
export function peekWorldActorCleansingInteraction(runtime, actor) {
  try {
    const record = sessions.get(actor);
    const publishable = () =>
      record?.runtime === runtime && !record.busy && !record.paid && graphCurrent(record);
    if (!publishable()) return null;
    const result = view(record);
    return publishable() ? result : null;
  } catch {
    return null;
  }
}
export function sweepWorldActorCleansing(runtime, actor) {
  const record = sessions.get(actor);
  if (record?.runtime === runtime && !record.busy) current(record);
}
export function sweepWorldCleansing(runtime) {
  for (const record of indexes.get(runtime) ?? []) if (!record.busy) current(record);
}
function watch(runtime) {
  if (watched.has(runtime)) return;
  watched.add(runtime);
  const off = runtime.players.onRemove((actor) => cancelWorldActorCleansing(runtime, actor));
  const down = runtime.events?.on?.('actor:down', ({ id }) => {
    if (runtime.players.has(id)) cancelWorldActorCleansing(runtime, runtime.players.require(id));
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
    isWorldShrineBusy(runtime) ||
    hasActorObstaclePlacement(runtime, actor) ||
    hasWorldActorShop(runtime, actor) ||
    hasWorldActorFusion(runtime, actor) ||
    hasWorldActorRepair(runtime, actor) ||
    hasWorldActorWish(runtime, actor) ||
    hasWorldUpgrade(runtime, actor) ||
    hasWorldActorShrine(runtime, actor) ||
    actor.isGrappling ||
    actor.isTeleporting ||
    actor.isPlacingObstacle ||
    actor.itemTargetHandler ||
    actor.playerAnimation?.正在动画
  );
}
function ownedStatuses(actor) {
  return (
    Array.isArray(actor.statuses) &&
    actor.statuses
      .filter((status) => negative.has(status?.类型))
      .every((status) => {
        const context = getStatusContext(status);
        return (
          status instanceof ActorStatusEffect &&
          context?.actor === actor &&
          !context.authoritative &&
          status.关联怪物 == null &&
          typeof status.移除状态 === 'function'
        );
      })
  );
}
export function beginWorldActorCleansing(runtime, actor, stone, render = createCleansingStoneDialog) {
  if (
    !member(runtime, actor) ||
    disposed.has(runtime) ||
    runtime.state.network?.联机模式 ||
    !isNativeCleansingStone(runtime, stone) ||
    isWorldCleansingBusy(runtime) ||
    isWorldShrineBusy(runtime) ||
    busyStones.has(stone) ||
    spent.has(stone) ||
    actor.attributes.当前生命值 <= 0
  )
    return false;
  const old = sessions.get(actor);
  if (old && current(old)) {
    if (old.stone !== stone || old.busy) return false;
    notify(old, view(old));
    return true;
  }
  const world = runtime.state.world,
    x = stone.x,
    y = stone.y;
  if (
    actor.attributes.允许移动 !== 0 ||
    otherAction(runtime, actor) ||
    stone.自定义数据.get('已使用') !== false ||
    !Number.isSafeInteger(world.当前层数) ||
    !Number.isSafeInteger(x) ||
    !Number.isSafeInteger(y) ||
    x < 0 ||
    y < 0 ||
    x >= world.地牢大小 ||
    y >= world.地牢大小 ||
    world.地牢?.[y]?.[x]?.关联物品 !== stone ||
    stone.唯一标识 == null ||
    Math.abs(actor.position.x - x) + Math.abs(actor.position.y - y) > 1 ||
    (getItemOwner(stone) != null && getItemOwner(stone) !== actor) ||
    !plainData(actor.attributes) ||
    !plainData(actor.permanentBuffs) ||
    !plainData(actor.initialAttributes) ||
    stone.名称 !== '洗身砚' ||
    stone.能否拾起 !== false ||
    stone.是否正常物品 !== false ||
    !Array.isArray(runtime.data.神龛效果列表) ||
    runtime.data.神龛效果列表.length !== catalogIds.size ||
    new Set(runtime.data.神龛效果列表.map((effect) => effect?.id)).size !== catalogIds.size ||
    runtime.data.神龛效果列表.some(
      (effect) =>
        !catalogIds.has(effect?.id) ||
        effect.类型 !== (effect.id.startsWith('祝福_') ? '祝福' : '诅咒') ||
        typeof effect.apply !== 'function',
    ) ||
    !Array.isArray(runtime.data.颜色表) ||
    !ownedStatuses(actor)
  )
    return false;
  if (actor === getLocalActor(runtime) && runtime.platform.document?.querySelector?.('.确认对话框遮罩'))
    return false;
  try {
    prepareCleansingPermanentBuffs(actor, runtime.data.神龛效果列表);
  } catch (error) {
    if (error.code !== 'UNTRACKED_PRICE_CURSE') throw error;
    notice(runtime, actor, '旧记录缺少可核验的商店诅咒来源，暂时无法安全净化；石砚未消耗。');
    return false;
  }
  const sequence = (sequences.get(runtime) ?? 0) + 1;
  if (!Number.isSafeInteger(sequence)) return false;
  sequences.set(runtime, sequence);
  const record = {
    runtime,
    actor,
    stone,
    world,
    state: runtime.state,
    runtimeData: runtime.data,
    dungeon: world.地牢,
    size: world.地牢大小,
    roomMap: world.房间地图,
    row: world.地牢[y],
    cell: world.地牢[y][x],
    floor: world.当前层数,
    x,
    y,
    id: stone.唯一标识,
    data: stone.自定义数据,
    config: structuredClone([...stone.自定义数据].filter(([key]) => key !== '已使用')),
    flags: flags(stone),
    description: stone.效果描述,
    color: stone.颜色索引,
    colors: runtime.data.颜色表,
    colorCount: runtime.data.颜色表.length,
    catalog: runtime.data.神龛效果列表,
    effects: runtime.data.神龛效果列表.map((effect) => ({
      effect,
      id: effect.id,
      type: effect.类型,
      apply: effect.apply,
      deapply: effect.deapply,
    })),
    inventory: actor.inventory,
    equipment: actor.equipment,
    position: actor.position,
    origin: { ...actor.position },
    attributes: actor.attributes,
    initial: actor.initialAttributes,
    initialValues: structuredClone(actor.initialAttributes),
    permanent: actor.permanentBuffs,
    permanentValues: structuredClone(actor.permanentBuffs),
    statuses: actor.statuses,
    statusToken: captureStatusContainer(actor.statuses),
    sessionId: 'cleansing:' + sequence,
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
  busyStones.add(stone);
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
    if (!isCleansingStoneView(view(record))) return false;
    notify(record, view(record));
    check(record);
    if (actor === getLocalActor(runtime)) {
      record.dialog = render(
        runtime.platform.document,
        view(record),
        (accept) =>
          settleWorldActorCleansing(runtime, actor, { sessionId: record.sessionId, accept }).used === true,
      );
      check(record);
    }
    opened = true;
    return true;
  } finally {
    record.busy = false;
    busy.set(runtime, Math.max(0, (busy.get(runtime) ?? 1) - 1));
    busyStones.delete(stone);
    if (!opened) finish(record);
  }
}
function portsFor(record) {
  const { runtime, actor, stone } = record;
  const assertActor = (selected) => {
    if (selected !== actor) throw new TypeError('Invalid cleansing-stone actor');
    check(record);
  };
  return {
    assertActor,
    capture: () => () => graphCurrent(record),
    data: { getShrineEffects: () => record.catalog, getColorTableLength: () => record.colorCount },
    effects: {
      consumeStone(selected, item) {
        assertActor(selected);
        if (item !== stone || record.paid || record.data.get('已使用') !== false) return false;
        record.data.set('已使用', true);
        record.paid = true;
        spent.add(stone);
        check(record);
        return true;
      },
      removeStatus(selected, status) {
        assertActor(selected);
        const context = getStatusContext(status),
          method = status.移除状态;
        if (
          !negative.has(status.类型) ||
          context?.actor !== actor ||
          context.authoritative ||
          status.关联怪物 != null ||
          !actor.statuses.includes(status) ||
          typeof method !== 'function'
        )
          throw new TypeError('Invalid cleansing status owner');
        Reflect.apply(method, status, []);
        check(record);
        if (actor.statuses.includes(status) && !detachRetiredActorBodyStatus(actor, status))
          throw new TypeError('Cleansing status removal has no native receipt');
        check(record);
        const progress = status.进度条实例;
        if (
          progress &&
          Object.getPrototypeOf(progress) === runtime.types.进度条元素?.prototype &&
          typeof progress.销毁 === 'function' &&
          progress.销毁 === runtime.types.进度条元素.prototype.销毁
        ) {
          Reflect.apply(progress.销毁, progress, []);
          check(record);
          if (status.进度条实例 === progress) status.进度条实例 = null;
        }
        retireActorStatusEffect(status);
      },
      commitPermanentBuffs(selected, buffs) {
        assertActor(selected);
        if (!record.paid || !plainData(buffs)) return false;
        actor.permanentBuffs = buffs;
        record.permanent = buffs;
        record.permanentValues = structuredClone(buffs);
        check(record);
        return true;
      },
      applyPermanentBuffs(selected) {
        assertActor(selected);
        const oldAttributes = record.attributes;
        const expected = { ...actor.initialAttributes };
        for (const key of Object.keys(actor.permanentBuffs)) {
          if (key === '已获得效果' || key === CLEANSING_PRICE_SOURCE || key === UPGRADE_HISTORY) continue;
          const value = actor.permanentBuffs[key];
          expected[key] =
            typeof expected[key] === 'number' && typeof value === 'number'
              ? (expected[key] || 0) + value
              : value;
        }
        expected.已获得神龛效果 = [...actor.permanentBuffs.已获得效果];
        applyWorldActorPermanentBuffs(runtime, actor);
        const rebuilt = actor.attributes;
        if (rebuilt === oldAttributes || !sameData(rebuilt, expected))
          throw new TypeError('Cleansing native attribute rebuild has no receipt');
        record.attributes = rebuilt;
        release(record);
        rebuilt.允许移动 = (rebuilt.允许移动 ?? 0) + 1;
        record.lockAttributes = rebuilt;
        record.locked = true;
        check(record);
      },
      notify(selected, message, level) {
        assertActor(selected);
        notice(runtime, actor, message, level);
      },
      render(selected) {
        assertActor(selected);
        runtime.rules.renderer?.绘制?.call(void 0);
      },
    },
  };
}
export function settleWorldActorCleansing(runtime, actor, request) {
  const record = sessions.get(actor);
  if (
    record?.runtime !== runtime ||
    record.busy ||
    isWorldCleansingBusy(runtime) ||
    request?.sessionId !== record.sessionId ||
    typeof request.accept !== 'boolean'
  )
    return { used: false, code: 'INVALID_SESSION' };
  if (!current(record)) return { used: false, code: 'EXPIRED' };
  if (!request.accept) {
    finish(record);
    return { used: true, cancelled: true };
  }
  if (!ownedStatuses(actor)) {
    finish(record);
    return { used: false, code: 'INVALID_STATUS_OWNER' };
  }
  record.busy = true;
  busyStones.add(record.stone);
  busy.set(runtime, (busy.get(runtime) ?? 0) + 1);
  let result;
  try {
    const used = useCleansingStone(actor, record.stone, portsFor(record)) === true;
    result = { used, cleansed: used, paid: record.paid };
    return result;
  } catch (error) {
    if (error.code === 'UNTRACKED_PRICE_CURSE') {
      notice(runtime, actor, '商店诅咒来源已失效，石砚未消耗。');
      return { used: false, code: error.code };
    }
    throw error;
  } finally {
    record.busy = false;
    busyStones.delete(record.stone);
    busy.set(runtime, Math.max(0, (busy.get(runtime) ?? 1) - 1));
    if (record.paid || result?.used || !current(record)) finish(record);
    if (record.paid)
      for (const other of indexes.get(runtime) ?? []) if (other.stone === record.stone) finish(other);
  }
}
