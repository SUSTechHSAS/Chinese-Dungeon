import {
  assertItemOwner,
  getItemOwner,
  resolveItemDomain,
  bindItemContext,
  releaseItemContext,
  hasItemContextDomains,
} from '../features/items/ownership.js';
import { getActiveEquipment } from '../features/player/equipment-query.js';
import { failWorldActorRoomChallenge } from './room-challenges.js';
import { isWorldActorPresent } from './world-actor-presence.js';
import { isWorldActor, itemDomainsFor } from './actor-rules.js';
import { runActorInventoryOperation } from './player-items.js';
import { invokeWorldActorMonsterDamage } from './monster-damage-credit.js';
import { isWorldWeaponTarget } from './world-actor-targeting.js';
import { getStatusContext } from '../features/player/actor-status-effect.js';
import { PASSIVE_SCROLL_NAMES } from '../features/items/scroll-lifecycle.js';

const bindings = new WeakMap();
const frames = new WeakMap();
const runtimes = new WeakMap();
const solarRooms = new WeakSet();
const noop = () => undefined;
class ExpiredScrollOperation extends Error {}
export const isExpiredScrollOperation = (error) => error instanceof ExpiredScrollOperation;
export const hasWorldActorScrollBinding = (runtime, item) => bindings.get(item)?.runtime === runtime;

export const supportedWorldActorScrolls = Object.freeze([
  '神秘卷轴',
  '时间卷轴',
  '迅捷卷轴',
  '贪婪卷轴',
  '清净卷轴',
  '真言卷轴',
  '太阳卷轴',
  '湮灭卷轴',
  '跃迁卷轴',
  '附魔卷轴',
  '大师附魔卷轴',
  '易位卷轴',
]);

export function isSupportedWorldActorScroll(runtime, item) {
  return supportedWorldActorScrolls.some(
    (name) => Object.getPrototypeOf(item) === runtime.types[name]?.prototype,
  );
}

function actorRecords(runtime) {
  if (!runtimes.has(runtime)) {
    const records = new Set();
    runtimes.set(runtime, records);
    const off = runtime.players.onRemove((actor) => cancelWorldActorScrolls(runtime, actor));
    const offDown = runtime.events?.on?.('actor:down', ({ id }) => {
      for (const record of records)
        if (record.actor.id === id) {
          deactivateScroll(record);
          record.cancelInteraction?.();
        }
    });
    runtime.onDispose?.(() => {
      for (const record of records) retireScroll(record);
      records.clear();
      off();
      offDown?.();
      runtimes.delete(runtime);
    });
  }
  return runtimes.get(runtime);
}

function deactivateScroll(record) {
  const { actor, attributes, initialAttributes, activeScrolls, item, bonus } = record;
  if (!activeScrolls.delete(item) || !bonus) return;
  // A replacement graph may deliberately reuse the attributes object. Never write through it.
  if (
    actor.attributes === attributes &&
    (actor.initialAttributes !== initialAttributes || actor.activeScrolls !== activeScrolls)
  )
    return;
  let count = 0;
  for (const other of activeScrolls)
    if (getItemOwner(other) === actor && Object.getPrototypeOf(other) === Object.getPrototypeOf(item))
      count++;
  attributes[bonus.attribute] = initialAttributes[bonus.attribute] + bonus.multiplier * count;
}

function retireScroll(record) {
  if (record.retired) return;
  record.retired = true;
  deactivateScroll(record);
  record.onRetire?.();
  runtimes.get(record.runtime)?.delete(record);
}

export function cancelWorldActorScrolls(runtime, actor, item) {
  for (const record of [...(runtimes.get(runtime) ?? [])])
    if ((!actor || record.actor === actor) && (!item || record.item === item)) retireScroll(record);
}

/** Observe raw inventory/state replacements too, not just explicit drop and remove commands. */
export function sweepWorldActorScrolls(runtime, actor) {
  for (const record of [...(runtimes.get(runtime) ?? [])]) {
    if (record.actor !== actor) continue;
    if (
      !currentBinding(record) ||
      record.item.唯一标识 !== record.id ||
      record.inventory.get(record.id) !== record.item
    )
      retireScroll(record);
    else if (
      record.activeScrolls.has(record.item) &&
      (!(actor.attributes.当前生命值 > 0) || !getActiveEquipment(actor).includes(record.item))
    )
      deactivateScroll(record);
    record.refreshInteraction?.();
  }
  for (const item of actor.activeScrolls) {
    const record = bindings.get(item);
    if (!record || record.actor !== actor || record.retired) actor.activeScrolls.delete(item);
  }
}

/** v1535 charges successful movement steps, never idle turns or interrupted landings. */
export function consumeWorldActorScrollStep(runtime, actor) {
  sweepWorldActorScrolls(runtime, actor);
  const inventory = actor.inventory,
    attributes = actor.attributes,
    active = actor.activeScrolls;
  const world = runtime.state.world,
    dungeon = world.地牢;
  for (const item of [...active]) {
    if (
      !isWorldActor(runtime, actor) ||
      actor.inventory !== inventory ||
      actor.attributes !== attributes ||
      actor.activeScrolls !== active ||
      runtime.state.world !== world ||
      world.地牢 !== dungeon
    )
      break;
    if (active.has(item)) item.消耗能量();
  }
}

function currentBinding(record) {
  const { runtime, actor, item } = record;
  return (
    bindings.get(item) === record &&
    isWorldActor(runtime, actor) &&
    itemDomainsFor(runtime, actor) === record.domains &&
    getItemOwner(item) === actor &&
    resolveItemDomain(item, 'scroll', noop).ports === record.domain &&
    actor.inventory === record.inventory &&
    actor.attributes === record.attributes &&
    actor.initialAttributes === record.initialAttributes &&
    actor.activeScrolls === record.activeScrolls &&
    item.自定义数据 === record.data
  );
}

const checkpointFailure = () => {
  throw Object.assign(new TypeError('Host checkpoint: active scroll has no stable native binding'), {
    code: 'CHECKPOINT_SCROLL_STATE',
  });
};

function checkpointScroll(runtime, actor, item) {
  const record = bindings.get(item),
    kind = PASSIVE_SCROLL_NAMES.find(
      (name) => Object.getPrototypeOf(item) === runtime.types[name]?.prototype,
    );
  if (
    !kind ||
    !record ||
    record.runtime !== runtime ||
    record.actor !== actor ||
    record.retired ||
    record.busy ||
    record.using ||
    record.destroying ||
    record.cancelInteraction ||
    record.onRetire ||
    record.refreshInteraction ||
    frames.has(actor) ||
    !currentBinding(record) ||
    record.id !== item.唯一标识 ||
    !actorReady(record) ||
    item.使用 !== runtime.types[kind].prototype.使用 ||
    item.卸下 !== runtime.types[kind].prototype.卸下 ||
    !runtimes.get(runtime)?.has(record)
  )
    return checkpointFailure();
  const bonus =
    kind === '迅捷卷轴'
      ? { attribute: '移动步数', multiplier: 2 }
      : kind === '贪婪卷轴'
        ? { attribute: '掉落倍率', multiplier: 1 }
        : null;
  if (kind === '迅捷卷轴' && item.速度加成值 !== 2) return checkpointFailure();
  return { record, bonus };
}

/** Capture settled passive membership without toggling, paying energy or clearing away bodies.
 * Constructor-native bonuses are reattached on cold restore, never replayed onto saved stats. */
export function snapshotWorldActorScrolls(runtime, actor) {
  return [...actor.activeScrolls].map((item) => {
    const { record, bonus } = checkpointScroll(runtime, actor, item);
    if (
      bonus
        ? record.bonus?.attribute !== bonus.attribute || record.bonus?.multiplier !== bonus.multiplier
        : record.bonus !== undefined
    )
      return checkpointFailure();
    return String(record.id);
  });
}

/** Only called during isolated checkpoint hydration, after the exact private item graph is bound. */
export function restoreWorldActorCheckpointScrolls(runtime, actor, ids) {
  if (!Array.isArray(ids)) return checkpointFailure();
  const plans = ids.map((id) => {
    const item = [...actor.inventory.values()].find((entry) => String(entry.唯一标识) === id);
    if (!item) return checkpointFailure();
    return { item, ...checkpointScroll(runtime, actor, item) };
  });
  if (
    new Set(plans.map(({ item }) => item)).size !== ids.length ||
    actor.activeScrolls.size !== ids.length ||
    plans.some(({ item }) => !actor.activeScrolls.has(item))
  )
    return checkpointFailure();
  for (const { item, record, bonus } of plans) {
    if (bonus) record.bonus = bonus;
    actor.activeScrolls.add(item);
  }
}

function createScrollRecord(runtime, actor, item, domains) {
  return {
    runtime,
    actor,
    item,
    domains,
    inventory: actor.inventory,
    attributes: actor.attributes,
    initialAttributes: actor.initialAttributes,
    activeScrolls: actor.activeScrolls,
    data: item.自定义数据,
    id: item.唯一标识,
    domain: Object.freeze({}),
    retired: false,
    busy: false,
    using: false,
    destroying: false,
  };
}

/** Only the registered rules host creates this domain; a copied item field is not authority. */
export function createWorldActorScrollDomain(runtime, actor, item, domains) {
  if (!isWorldActor(runtime, actor) || itemDomainsFor(runtime, actor) !== domains)
    throw new TypeError('Scroll requires its registered world actor');
  const previous = bindings.get(item);
  if (previous) retireScroll(previous);
  const record = createScrollRecord(runtime, actor, item, domains);
  bindings.set(item, record);
  actorRecords(runtime).add(record);
  return record.domain;
}

/** Retain the exact carried scrolls through one trusted native owner rebuild. */
export function captureWorldActorRespawnScrolls(runtime, actor) {
  if (!isWorldActor(runtime, actor) || frames.has(actor)) return null;
  const base = itemDomainsFor(runtime, actor),
    attributes = actor.attributes,
    inventory = actor.inventory,
    initialAttributes = actor.initialAttributes,
    activeScrolls = actor.activeScrolls;
  const selected = [];
  for (const item of new Set([...inventory.values(), ...actor.equipment.values()])) {
    if (!item || typeof runtime.types.卷轴类 !== 'function' || !(item instanceof runtime.types.卷轴类))
      continue;
    const record = bindings.get(item);
    if (
      !isSupportedWorldActorScroll(runtime, item) ||
      !record ||
      record.runtime !== runtime ||
      record.actor !== actor ||
      record.retired ||
      !currentBinding(record) ||
      record.busy ||
      record.using ||
      record.destroying ||
      inventory.get(record.id) !== item ||
      !hasItemContextDomains(item, actor, { inventory: base.inventory, scroll: record.domain })
    )
      return null;
    selected.push(record);
  }
  if ([...activeScrolls].some((item) => !selected.some((record) => record.item === item))) return null;
  let retired = false,
    renewed = false;
  const stable = (candidate) =>
    !runtime.disposed &&
    isWorldActor(runtime, actor) &&
    itemDomainsFor(runtime, actor) === base &&
    actor.inventory === inventory &&
    actor.attributes === candidate &&
    actor.initialAttributes === initialAttributes &&
    actor.activeScrolls === activeScrolls &&
    !frames.has(actor) &&
    selected.every(
      (record) =>
        bindings.get(record.item) === record &&
        record.item.自定义数据 === record.data &&
        record.item.唯一标识 === record.id &&
        inventory.get(record.id) === record.item &&
        !record.busy &&
        !record.using &&
        !record.destroying &&
        hasItemContextDomains(record.item, actor, { inventory: base.inventory, scroll: record.domain }),
    );
  const current = () =>
    !retired &&
    !renewed &&
    stable(attributes) &&
    selected.every((record) => !record.retired && currentBinding(record));
  if (!current()) return null;
  return Object.freeze({
    current,
    retire() {
      if (!current() || activeScrolls.size) throw new TypeError('Respawn scroll cleanup changed');
      retired = true;
      for (const record of selected) retireScroll(record);
    },
    renew() {
      if (
        !retired ||
        renewed ||
        actor.attributes === attributes ||
        activeScrolls.size ||
        !stable(actor.attributes)
      )
        throw new TypeError('Respawn scroll owner rebuild changed');
      renewed = true;
      for (const previous of selected) {
        const item = previous.item,
          domain = createWorldActorScrollDomain(runtime, actor, item, base);
        // No callbacks run between these exact native binding-generation changes.
        if (!releaseItemContext(item, actor)) throw new TypeError('Respawn scroll binding changed');
        bindItemContext(item, actor, Object.freeze({ inventory: base.inventory, scroll: domain }));
        const fresh = bindings.get(item);
        if (!fresh || fresh === previous || fresh.retired || !currentBinding(fresh))
          throw new TypeError('Respawn scroll renewal failed');
      }
    },
  });
}

/** Read-only admission, followed by a separately prepared, effect-free registry handoff.
 * Existing registries already own their lifecycle hooks; a trade never installs host hooks.
 */
export function captureWorldActorScrollHandoff(runtime, from, item) {
  const previous = bindings.get(item),
    entries = runtimes.get(runtime),
    base = itemDomainsFor(runtime, from),
    owner = getItemOwner(item),
    inventory = from.inventory,
    attributes = from.attributes,
    initialAttributes = from.initialAttributes,
    activeScrolls = from.activeScrolls,
    data = item.自定义数据,
    id = item.唯一标识;
  const descriptors = previous && Object.getOwnPropertyDescriptors(previous);
  if (descriptors && Object.values(descriptors).some((descriptor) => !Object.hasOwn(descriptor, 'value')))
    return null;
  const recordUnchanged = () =>
    !previous ||
    (Reflect.ownKeys(previous).length === Reflect.ownKeys(descriptors).length &&
      Reflect.ownKeys(descriptors).every((key) => {
        const field = Object.getOwnPropertyDescriptor(previous, key),
          saved = descriptors[key];
        return (
          field &&
          Object.hasOwn(field, 'value') &&
          Object.is(field.value, saved.value) &&
          field.configurable === saved.configurable &&
          field.enumerable === saved.enumerable &&
          field.writable === saved.writable
        );
      }));
  const quiet = () =>
    runtimes.get(runtime) === entries &&
    bindings.get(item) === previous &&
    recordUnchanged() &&
    isWorldActor(runtime, from) &&
    itemDomainsFor(runtime, from) === base &&
    from.inventory === inventory &&
    from.attributes === attributes &&
    from.initialAttributes === initialAttributes &&
    from.activeScrolls === activeScrolls &&
    item.自定义数据 === data &&
    item.唯一标识 === id &&
    !frames.has(from) &&
    !activeScrolls.has(item) &&
    (!previous ||
      (previous.runtime === runtime &&
        previous.actor === from &&
        previous.item === item &&
        previous.domains === base &&
        previous.inventory === inventory &&
        previous.attributes === attributes &&
        previous.initialAttributes === initialAttributes &&
        previous.activeScrolls === activeScrolls &&
        previous.data === data &&
        previous.id === id &&
        !previous.retired &&
        !previous.busy &&
        !previous.using &&
        !previous.destroying &&
        !previous.cancelInteraction &&
        !previous.onRetire &&
        !previous.refreshInteraction &&
        entries.has(previous)));
  const current = () =>
    quiet() &&
    getItemOwner(item) === owner &&
    inventory.get(id) === item &&
    (!previous || currentBinding(previous));
  if (
    !entries ||
    !base ||
    !isSupportedWorldActorScroll(runtime, item) ||
    (previous ? owner !== from : owner !== undefined) ||
    !current()
  )
    return null;
  return Object.freeze({
    current,
    methods: new Map(),
    sourceDomains: previous && Object.freeze({ inventory: base.inventory, scroll: previous.domain }),
    canReceive: (to, domains) =>
      isWorldActor(runtime, to) &&
      itemDomainsFor(runtime, to) === domains &&
      !frames.has(to) &&
      !to.activeScrolls.has(item),
    prepare(to, domains) {
      if (
        !current() ||
        !isWorldActor(runtime, to) ||
        itemDomainsFor(runtime, to) !== domains ||
        frames.has(to)
      )
        return null;
      const fresh = createScrollRecord(runtime, to, item, domains);
      const receiverCurrent = () =>
        isWorldActor(runtime, to) &&
        itemDomainsFor(runtime, to) === domains &&
        to.inventory === fresh.inventory &&
        to.attributes === fresh.attributes &&
        to.initialAttributes === fresh.initialAttributes &&
        to.activeScrolls === fresh.activeScrolls &&
        !frames.has(to) &&
        !fresh.activeScrolls.has(item);
      let committed = false;
      return Object.freeze({
        domains: Object.freeze({ inventory: domains.inventory, scroll: fresh.domain }),
        current: () => !committed && current() && receiverCurrent(),
        commit() {
          if (
            committed ||
            !quiet() ||
            !receiverCurrent() ||
            inventory.get(id) === item ||
            fresh.inventory.get(id) !== item ||
            getItemOwner(item) !== to ||
            resolveItemDomain(item, 'scroll', noop).ports !== fresh.domain
          )
            throw new TypeError('Scroll handoff lifetime changed');
          committed = true;
          if (previous) {
            previous.retired = true;
            Set.prototype.delete.call(entries, previous);
          }
          WeakMap.prototype.set.call(bindings, item, fresh);
          Set.prototype.add.call(entries, fresh);
        },
      });
    },
  });
}

function captureFrame(record) {
  const { runtime, actor } = record;
  const world = runtime.state.world;
  const dungeon = world.地牢,
    rooms = world.房间列表,
    roomMap = world.房间地图;
  const floor = world.当前层数,
    statuses = world.怪物状态表;
  const position = actor.position,
    equipment = actor.equipment,
    page = actor.equipmentPage;
  return {
    current: () =>
      runtime.state.world === world &&
      world.地牢 === dungeon &&
      world.房间列表 === rooms &&
      world.房间地图 === roomMap &&
      world.当前层数 === floor &&
      world.怪物状态表 === statuses &&
      actor.position === position &&
      actor.equipment === equipment &&
      actor.equipmentPage === page,
    contexts: new WeakMap(),
    destroyed: new Set(),
  };
}

function contextFor(record, frame) {
  if (frame.contexts.has(record)) return frame.contexts.get(record);
  const { runtime, actor, item } = record;
  const check = () => {
    if (!currentBinding(record) || !frame.current())
      throw new ExpiredScrollOperation('Scroll actor or world changed');
    if (record.retired && !frame.destroyed.has(record))
      throw new ExpiredScrollOperation('Scroll binding retired');
    if (
      !record.destroying &&
      !frame.destroyed.has(record) &&
      (item.唯一标识 !== record.id || record.inventory.get(record.id) !== item)
    )
      throw new ExpiredScrollOperation('Scroll left its captured inventory');
  };
  const checkItem = (selected) => {
    check();
    assertItemOwner(actor, selected);
    const selectedRecord = bindings.get(selected);
    if (selectedRecord && frame.destroyed.has(selectedRecord)) return;
    if (selectedRecord && !currentBinding(selectedRecord))
      throw new ExpiredScrollOperation('Scroll target binding changed');
    if (selected && actor.inventory.get(selected.唯一标识) !== selected)
      throw new ExpiredScrollOperation('Scroll target left its inventory');
  };
  const guarded =
    (fn) =>
    (...args) => {
      check();
      const result = fn(...args);
      check();
      return result;
    };
  const method = (receiver, name) => {
    check();
    assertItemOwner(actor, receiver);
    const fn = receiver[name];
    check();
    return guarded((...args) => {
      assertItemOwner(actor, receiver);
      const result = Reflect.apply(fn, receiver, args);
      assertItemOwner(actor, receiver);
      return result;
    });
  };
  const world = {};
  for (const [name, group, key] of [
    ['weather', 'world', '当前天气效果'],
    ['roomMap', 'world', '房间地图'],
    ['rooms', 'world', '房间列表'],
    ['survivalChallenge', 'game', '生存挑战激活'],
    ['floor', 'world', '当前层数'],
    ['generation', 'world', '地牢生成方式'],
    ['size', 'world', '地牢大小'],
    ['dungeon', 'world', '地牢'],
    ['doors', 'world', '门实例列表'],
  ])
    Object.defineProperty(world, name, { get: guarded(() => runtime.state[group][key]) });
  Object.defineProperty(world, 'cellTypes', { get: guarded(() => runtime.data.单元格类型) });
  Object.defineProperty(world, 'monsters', {
    get: guarded(() =>
      runtime.state.world.所有怪物.filter(
        (monster) =>
          isWorldWeaponTarget(runtime, monster) &&
          runtime.state.world.地牢[monster.y]?.[monster.x]?.关联怪物 === monster,
      ),
    ),
  });
  const pay = guarded((amount) => {
    if (!Number.isFinite(amount) || amount < 0 || !Number.isFinite(actor.attributes.当前能量值)) return false;
    if (actor.attributes.开发者模式 === true && actor.attributes.调试无限能量 === true) return true;
    const remaining = actor.attributes.当前能量值 - amount;
    check();
    if (remaining < 0) {
      for (const scroll of [...record.activeScrolls]) {
        check();
        record.activeScrolls.delete(scroll);
        method(scroll, '卸下')();
      }
      return false;
    }
    actor.attributes.当前能量值 = remaining;
    return true;
  });
  const effects = {
    getUnload: (_actor, scroll) => method(scroll, '卸下'),
    getConsume: (_actor, scroll) => method(scroll, '消耗能量'),
    getName: (_actor, selected) => method(selected, '获取名称'),
    getUnequip: (_actor, selected) => method(selected, '取消装备'),
    getRemoveStatus: (_actor, status) => {
      if (getStatusContext(status)?.actor && getStatusContext(status).actor !== actor)
        throw new ExpiredScrollOperation('Status belongs to another actor');
      return method(status, '移除状态');
    },
    getDamageMonster: (_actor, monster) => {
      check();
      const damage = monster.受伤;
      check();
      return guarded((...args) =>
        invokeWorldActorMonsterDamage(runtime, actor, monster, damage, args, check),
      );
    },
    getScrollType: guarded(() => runtime.types.卷轴类),
    getSpendEnergy: () => pay,
    getNotify: () => guarded(noop),
    getDestroy: () =>
      guarded((id, direct) => {
        if (id == null) return false;
        const selected = actor.inventory.get(id);
        checkItem(selected);
        const result = runActorInventoryOperation(runtime, actor, 'destroyItem', id, direct);
        if (selected && actor.inventory.get(id) === selected)
          throw new Error('Scroll item destruction was not completed');
        return result;
      }),
    getRefreshInventory: () => guarded(noop),
    getRefreshEquipment: () => guarded(noop),
    getRender: () => guarded(() => runtime.rules.renderer.绘制.call(void 0)),
    getCellEffect: () => guarded((...args) => runtime.rules.effects.计划显示格子特效(...args)),
    getFailChallenge: () =>
      guarded((room) => {
        const failed = failWorldActorRoomChallenge(runtime, actor, room, () => {
          check();
          return true;
        });
        if (failed) effects.getRender()();
        return failed;
      }),
    getRandom: () => guarded(() => runtime.state.game.prng()),
    getUpdateViewport: () => guarded(noop),
    warn: guarded(noop),
    animateAnnihilation: guarded(noop),
  };
  const noteBonus = (attribute, amount) => {
    check();
    const count = [...actor.activeScrolls].filter(
      (entry) => Object.getPrototypeOf(entry) === Object.getPrototypeOf(item),
    ).length;
    if (count > 0 && Number.isFinite(amount)) record.bonus = { attribute, multiplier: amount / count };
  };
  const canTeleportTo = guarded((x, y) => {
    const cell = runtime.state.world.地牢[y]?.[x];
    return (
      !!cell &&
      cell.背景类型 !== runtime.data.单元格类型.墙壁 &&
      !runtime.players
        .list()
        .some(
          (body) =>
            body !== actor &&
            isWorldActorPresent(runtime, body) &&
            body.position.x === x &&
            body.position.y === y,
        )
    );
  });
  const roomDestination = guarded((room) => {
    const x = room.x + Math.floor(room.w / 2),
      y = room.y + Math.floor(room.h / 2);
    if (canTeleportTo(x, y)) return { x, y };
    const candidates = [];
    for (let cy = room.y; cy < room.y + room.h; cy++)
      for (let cx = room.x; cx < room.x + room.w; cx++)
        if (canTeleportTo(cx, cy)) candidates.push({ x: cx, y: cy });
    return candidates.sort(
      (a, b) => Math.abs(a.x - x) + Math.abs(a.y - y) - (Math.abs(b.x - x) + Math.abs(b.y - y)),
    )[0];
  });
  const context = {
    actor,
    ports: {
      world,
      effects,
      check,
      checkItem,
      noteBonus,
      canTeleportTo,
      roomDestination,
      onUnlockDoor: guarded((door) => {
        door.类型 = '门';
        door.是否上锁 = false;
      }),
    },
    check,
    record,
    frame,
  };
  frame.contexts.set(record, context);
  return context;
}

export function resolveWorldActorScrollContext(item, runtime) {
  const record = bindings.get(item);
  if (!record || record.runtime !== runtime || !currentBinding(record))
    throw new TypeError('Scroll requires this runtime local actor or a registered world actor binding');
  const frame = frames.get(record.actor) ?? captureFrame(record);
  const context = contextFor(record, frame);
  context.check();
  return context;
}

/** Every native mutable scroll method enters here, including direct public calls and unloads. */
export function runWorldActorScrollOperation(item, runtime, operation, action) {
  const record = bindings.get(item);
  if (record?.runtime === runtime && record.retired) return false;
  if (record?.runtime === runtime && !currentBinding(record)) {
    retireScroll(record);
    return false;
  }
  if (!record || record.runtime !== runtime || !currentBinding(record))
    throw new TypeError('Scroll requires this runtime local actor or a registered world actor binding');
  if (record.retired || (operation === 'use' && record.using)) return false;
  const previous = frames.get(record.actor);
  const frame = previous ?? captureFrame(record);
  frames.set(record.actor, frame);
  const context = contextFor(record, frame);
  if (operation === 'use') record.using = true;
  const destroying = record.destroying;
  if (operation === 'destroy') record.destroying = true;
  let room;
  try {
    context.check();
    if (operation === 'unequip' || operation === 'unload') record.cancelInteraction?.();
    if (operation === 'use' || operation === 'consume') {
      const ready = actorReady(record);
      const cost = item.最终能量消耗;
      context.check();
      if (!ready || !Number.isFinite(cost) || cost < 0) return false;
      if (operation === 'use') {
        if (Object.getPrototypeOf(item) === runtime.types.太阳卷轴?.prototype) {
          const world = runtime.state.world,
            position = record.actor.position;
          const id = world.房间地图[position.y]?.[position.x];
          room = world.房间列表.find((entry) => entry.id === id);
          context.check();
          if (room && solarRooms.has(room)) {
            room = undefined;
            return false;
          }
          if (room) solarRooms.add(room);
        }
        record.activeScrolls.add(item);
      }
    }
    if (operation === 'destroy') deactivateScroll(record);
    const result = action(context);
    context.check();
    if (operation === 'destroy' && result === true) {
      frame.destroyed.add(record);
      retireScroll(record);
    }
    if (operation === 'use' && !result) deactivateScroll(record);
    return result;
  } catch (error) {
    if (error instanceof ExpiredScrollOperation) {
      retireScroll(record);
      return false;
    }
    if (operation === 'use') {
      deactivateScroll(record);
      record.cancelInteraction?.();
    }
    throw error;
  } finally {
    if (room) solarRooms.delete(room);
    record.destroying = destroying;
    if (operation === 'use') record.using = false;
    if (previous) frames.set(record.actor, previous);
    else frames.delete(record.actor);
  }
}

function actorReady(record) {
  const { actor, item } = record;
  return (
    actor.attributes.当前生命值 > 0 &&
    item.堆叠数量 > 0 &&
    record.inventory.get(record.id) === item &&
    item.已装备 === true &&
    getActiveEquipment(actor).includes(item)
  );
}

export function toggleWorldActorScroll(runtime, actor, item) {
  const record = bindings.get(item);
  if (!record || record.actor !== actor || record.busy || record.retired) return { used: false };
  if (!(actor.attributes.当前生命值 > 0) || !getActiveEquipment(actor).includes(item)) return { used: false };
  record.busy = true;
  try {
    const used = runWorldActorScrollOperation(item, runtime, 'toggle', ({ check }) => {
      check();
      if (actor.activeScrolls.has(item)) {
        actor.activeScrolls.delete(item);
        item.卸下();
        return true;
      }
      actor.activeScrolls.add(item);
      const result = item.使用();
      check();
      if (!result) deactivateScroll(record);
      return result === true;
    });
    return { used: used === true };
  } catch (error) {
    deactivateScroll(record);
    throw error;
  } finally {
    record.busy = false;
  }
}
