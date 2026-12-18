import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';
import { getItemOwner } from '../features/items/ownership.js';
import { getWorldFloorEpoch, onWorldFloorEpochChange } from './world-floor-lifetime.js';
import { showManagedCollectionEffect } from './collection-effects.js';
import { isLocalDungeonCellVisible } from './dungeon-visibility.js';
import {
  PICKUP_FEEDBACK_CAPABILITY,
  PICKUP_FEEDBACK_LIMITS,
  isPickupFeedback,
  recordPickupReceipt,
  capturePickupReceipts,
  forgetPickupReceipts,
} from '../features/network/pickup-receipts.js';

const captures = new WeakMap();
const controllers = new WeakMap();
const own = (value, key) => {
  const field = value && Object.getOwnPropertyDescriptor(value, key);
  return field && Object.hasOwn(field, 'value') ? field.value : undefined;
};
const counter = (value) => Number.isSafeInteger(value) && value >= 0;
const itemId = (item) => own(item, '唯一标识');
const quantity = (item) => own(item, '堆叠数量');

function realActor(runtime, actor) {
  return (
    !runtime.disposed &&
    !runtime.state.network?.联机模式 &&
    (isWorldActor(runtime, actor) ||
      (actor === getLocalActor(runtime) && runtime.players?.localIsObserver !== true))
  );
}

function pickupScope(runtime, actor) {
  const world = runtime.state.world;
  return {
    world,
    dungeon: world.地牢,
    size: world.地牢大小,
    floor: world.当前层数,
    mode: world.地牢生成方式,
    epoch: getWorldFloorEpoch(runtime),
    actorId: actor.id,
  };
}

function nativeItem(runtime, item) {
  if (!item || typeof item !== 'object') return false;
  const prototype = Object.getPrototypeOf(item);
  const constructor = own(prototype, 'constructor');
  return (
    typeof runtime.types.物品 === 'function' &&
    item instanceof runtime.types.物品 &&
    typeof constructor === 'function' &&
    runtime.types[constructor.name] === constructor &&
    Object.getPrototypeOf(item) === constructor.prototype
  );
}

function captureSource(runtime, actor, item) {
  if (!realActor(runtime, actor) || !nativeItem(runtime, item)) return null;
  const scope = pickupScope(runtime, actor);
  const x = own(item, 'x');
  const y = own(item, 'y');
  const id = itemId(item);
  const count = quantity(item);
  const cell = scope.dungeon[y]?.[x];
  const inventory = actor.inventory;
  const glyph = own(item, '图标');
  if (
    !counter(scope.size) ||
    scope.size < 1 ||
    scope.size > 512 ||
    !counter(scope.floor) ||
    !counter(x) ||
    !counter(y) ||
    x >= scope.size ||
    y >= scope.size ||
    !(cell instanceof runtime.types.单元格) ||
    cell.x !== x ||
    cell.y !== y ||
    cell.关联物品 !== item ||
    typeof id !== 'symbol' ||
    !(inventory instanceof Map) ||
    inventory.has(id) ||
    !counter(count) ||
    count < 1 ||
    own(item, '能否拾起') !== true ||
    own(item, '是否正常物品') === false ||
    ['NPC', '楼梯'].includes(own(item, '类型')) ||
    (getItemOwner(item) && getItemOwner(item) !== actor) ||
    typeof glyph !== 'string' ||
    glyph.length < 1 ||
    glyph.length > PICKUP_FEEDBACK_LIMITS.glyph
  )
    return null;
  const rawColor = runtime.data.颜色表?.[own(item, '类型') === '金币' ? 2 : own(item, '颜色索引')];
  return {
    runtime,
    actor,
    item,
    scope,
    cell,
    x,
    y,
    id,
    count,
    glyph,
    color: typeof rawColor === 'string' && /^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(rawColor) ? rawColor : '#FFF',
    state: runtime.state,
    directory: runtime.players,
    inventory,
    attributes: actor.attributes,
    prototype: Object.getPrototypeOf(item),
    targets: new Map(),
  };
}

function sourceCurrent(frame) {
  const { runtime, actor, scope, item } = frame;
  return (
    realActor(runtime, actor) &&
    runtime.state === frame.state &&
    runtime.players === frame.directory &&
    runtime.state.world === scope.world &&
    scope.world.地牢 === scope.dungeon &&
    scope.world.当前层数 === scope.floor &&
    scope.world.地牢大小 === scope.size &&
    getWorldFloorEpoch(runtime) === scope.epoch &&
    actor.inventory === frame.inventory &&
    actor.attributes === frame.attributes &&
    scope.dungeon[frame.y]?.[frame.x] === frame.cell &&
    itemId(item) === frame.id &&
    Object.getPrototypeOf(item) === frame.prototype &&
    (frame.cell.关联物品 === item || frame.cell.关联物品 === null)
  );
}

/** Observe the original one-time stack predicate; never evaluate compatibility a second time. */
export function capturePickupStackMethod(runtime, actor, candidate, method) {
  if (typeof method !== 'function') return method;
  return function (...args) {
    const result = Reflect.apply(method, this, args);
    const frame = captures.get(runtime)?.get(args[0]);
    if (result === true && frame?.actor === actor && this === candidate) {
      try {
        const id = itemId(candidate);
        const count = quantity(candidate);
        if (
          sourceCurrent(frame) &&
          typeof id === 'symbol' &&
          counter(count) &&
          frame.inventory.get(id) === candidate &&
          !frame.targets.has(candidate)
        )
          frame.targets.set(candidate, { id, count, prototype: Object.getPrototypeOf(candidate) });
      } catch {
        // Metadata observation must not change a native predicate's return/throw behavior.
      }
    }
    return result;
  };
}

function finishPickup(frame, result) {
  if (!sourceCurrent(frame)) return;
  const incomingPrivate = frame.inventory.get(frame.id) === frame.item;
  const incomingQuantity = quantity(frame.item);
  let received = incomingPrivate && counter(incomingQuantity) ? incomingQuantity : 0;
  for (const [item, before] of frame.targets) {
    const after = quantity(item);
    if (
      frame.inventory.get(before.id) === item &&
      Object.getPrototypeOf(item) === before.prototype &&
      counter(after) &&
      after > before.count
    )
      received += after - before.count;
  }
  if (!counter(received) || received < 1) return;
  // A false full-backpack result can still have filled an existing stack. It counts only when
  // this exact ground source really lost quantity to the native predicate's selected stack.
  const partial =
    !incomingPrivate && counter(incomingQuantity) && incomingQuantity < frame.count
      ? frame.count - incomingQuantity
      : 0;
  const transferred = result === true ? Math.min(frame.count, received) : Math.min(partial, received);
  if (transferred < 1) return;
  recordPickupReceipt(frame.runtime, frame.actor, frame.scope, {
    id: String(frame.id),
    x: frame.x,
    y: frame.y,
    glyph: frame.glyph,
    color: frame.color,
    quantity: transferred,
  });
}

/** Wrap one real collection only. Recursive spill of the same source shares its outer receipt. */
export function capturePickupCollection(runtime, actor, item, collect) {
  let active = captures.get(runtime);
  if (!active) captures.set(runtime, (active = new WeakMap()));
  if (!item || typeof item !== 'object' || active.has(item)) return collect();
  let frame;
  try {
    frame = captureSource(runtime, actor, item);
  } catch {
    frame = null;
  }
  if (!frame) return collect();
  active.set(item, frame);
  let result;
  let returned = false;
  try {
    result = collect();
    returned = true;
    return result;
  } finally {
    active.delete(item);
    if (returned) {
      try {
        finishPickup(frame, result);
      } catch {
        /* Committed native results never depend on presentation. */
      }
    }
  }
}

export function captureActorPickupFeedback(runtime, actor) {
  return capturePickupReceipts(runtime, actor, pickupScope(runtime, actor));
}

function retireEffects(controller) {
  controller.generation++;
  controller.previews.clear();
  for (const stop of [...controller.effects]) {
    try {
      stop();
    } catch {}
  }
  controller.effects.clear();
}

export function resetPickupFeedback(runtime) {
  const controller = controllers.get(runtime);
  if (!controller) return;
  retireEffects(controller);
  controller.cursor = null;
  controller.baselineRequired = true;
}

export function installPickupFeedback(runtime) {
  if (controllers.has(runtime)) return;
  const controller = {
    generation: 0,
    cursor: null,
    baselineRequired: true,
    effects: new Set(),
    previews: new Map(),
    disposed: false,
  };
  controllers.set(runtime, controller);
  const off = [];
  for (const event of ['protocol:reset', 'session:connecting', 'session:disconnected']) {
    const stop = runtime.events?.on?.(event, () => resetPickupFeedback(runtime));
    if (typeof stop === 'function') off.push(stop);
  }
  off.push(runtime.events?.on?.('protocol:gap', (data) => {
    if (data?.full !== false) resetPickupFeedback(runtime);
  }));
  // Native snapshot notifications and snapshot cancellations arrive after graph commit.
  // That commit already baselined the journal: stop old icons without discarding its cursor.
  const snapshot = runtime.events?.on?.('protocol:snapshot', () => retireEffects(controller));
  const cancelled = runtime.events?.on?.('protocol:cancelled', ({ reason } = {}) =>
    reason === 'snapshot' ? retireEffects(controller) : resetPickupFeedback(runtime),
  );
  if (typeof snapshot === 'function') off.push(snapshot);
  if (typeof cancelled === 'function') off.push(cancelled);
  const settlePreview = (matches) => {
    for (const [id, preview] of controller.previews) {
      if (!matches(preview.seq)) continue;
      controller.previews.delete(id);
      preview.effect.stop();
    }
  };
  off.push(
    runtime.events?.on?.('protocol:rejected', ({ seq }) => settlePreview((pending) => pending === seq)),
    runtime.events?.on?.('protocol:state', ({ ackSeq }) => settlePreview((pending) => pending <= ackSeq)),
    runtime.events?.on?.('network:incoming', ({ event, args }) => {
      if (event === 'actionAck' && args[0]?.deferred !== true)
        settlePreview((pending) => pending === args[0]?.seq);
    }),
  );
  off.push(onWorldFloorEpochChange(runtime, () => resetPickupFeedback(runtime)));
  runtime.onDispose?.(() => {
    controller.disposed = true;
    resetPickupFeedback(runtime);
    forgetPickupReceipts(runtime);
    for (const stop of off) stop?.();
  });
}

function networkEnabled(runtime) {
  return (
    !runtime.disposed &&
    runtime.state.network?.联机模式 === true &&
    runtime.session?.protocol?.enabled === true &&
    runtime.session.transport?.connected !== false &&
    runtime.session.hasCapability?.(PICKUP_FEEDBACK_CAPABILITY) === true
  );
}

function networkReady(runtime) {
  return networkEnabled(runtime) && runtime.session.ready !== false;
}

/** Stage only authenticated metadata; world disappearance/private inventory diffs never invent it. */
export function prepareNetworkPickupFeedback(runtime, { full, self, world, rev, ackSeq }) {
  installPickupFeedback(runtime);
  const controller = controllers.get(runtime);
  const receipt = self?.pickups;
  if (
    !networkEnabled(runtime) ||
    !counter(rev) ||
    !isPickupFeedback(receipt) ||
    receipt.floor !== world.当前层数 ||
    (!full && receipt.actorId !== runtime.state.network.本地玩家ID) ||
    receipt.events.some((event) => event.x >= world.地牢大小 || event.y >= world.地牢大小)
  )
    return null;
  const before = controller.cursor;
  const same = before && ['actorId', 'floor', 'generation'].every((key) => before[key] === receipt[key]);
  const reset = full || controller.baselineRequired || !same;
  const sequence = !reset && receipt.sequence < before.sequence ? before.sequence : receipt.sequence;
  return {
    controller,
    generation: controller.generation,
    before,
    reset,
    committed: false,
    played: false,
    ackSeq,
    cursor: Object.freeze({
      actorId: receipt.actorId,
      floor: receipt.floor,
      generation: receipt.generation,
      sequence,
    }),
    events: reset
      ? []
      : receipt.events.filter((event) => event.sequence > before.sequence).map((event) => ({ ...event })),
  };
}

/** Consume once after the graph commit, before any fallible HUD/DOM callback. */
export function commitNetworkPickupFeedback(runtime, prepared) {
  if (!prepared || prepared.committed || controllers.get(runtime) !== prepared.controller) return;
  const controller = prepared.controller;
  if (
    controller.disposed ||
    controller.generation !== prepared.generation ||
    controller.cursor !== prepared.before
  )
    return;
  if (prepared.reset) retireEffects(controller);
  controller.cursor = prepared.cursor;
  controller.baselineRequired = false;
  prepared.generation = controller.generation;
  prepared.committed = true;
}

function markCollected(element, event) {
  delete element.dataset.pendingPickup;
  element.style.removeProperty('--收集亮度');
  element.dataset.quantity = String(event.quantity);
  element.dataset.sequence = String(event.sequence);
}

function play(runtime, event, current, preview = false) {
  if (!current()) return;
  const controller = controllers.get(runtime);
  while (controller.effects.size >= PICKUP_FEEDBACK_LIMITS.events) {
    const oldest = controller.effects.values().next().value;
    controller.effects.delete(oldest);
    try {
      oldest();
    } catch {
      /* A failed DOM cleanup must not retain an expired effect. */
    }
  }
  // Exactly the ordinary game's rule, pool, icon renderer and CSS. A detached view also covers
  // fully merged/partially accepted sources which no longer exist in the private item graph.
  const view = Object.freeze({
    类型: '拾取反馈',
    显示图标: event.glyph,
    颜色表: Object.freeze([event.color]),
    颜色索引: 0,
  });
  const useText =
    runtime.state.game.中文模式 || runtime.state.game.命令行模式开启 || /[<>&"']/.test(event.glyph);
  const effect = showManagedCollectionEffect(runtime, view, useText, {
    onCreate(element) {
      element.dataset.sourceId = event.id;
      element.dataset.floor = String(runtime.state.world.当前层数);
      if (preview) {
        element.dataset.pendingPickup = 'true';
        element.style.setProperty('--收集亮度', '0.55');
        element.style.setProperty('animation-delay', '-90ms');
      } else markCollected(element, event);
    },
  });
  if (!effect || typeof effect.stop !== 'function' || !effect.active) return;
  const stop = () => {
    controller.effects.delete(stop);
    effect.stop();
  };
  effect.onStop(() => {
    controller.effects.delete(stop);
    for (const key of ['sourceId', 'quantity', 'sequence', 'floor', 'pendingPickup'])
      delete effect.element.dataset[key];
    for (const property of ['animation-delay', '--收集亮度']) effect.element.style.removeProperty(property);
  });
  if (!current()) {
    stop();
    return;
  }
  controller.effects.add(stop);
  return effect;
}

/** An already issued input may show the original icon for visible, ordinary pickup candidates. */
export function previewNetworkPickups(runtime, actor, seq, cells) {
  if (
    !cells.length ||
    runtime.headless ||
    !networkReady(runtime) ||
    !runtime.session.protocol.isPending?.(seq)
  )
    return;
  const controller = controllers.get(runtime);
  if (!controller) return;
  const scope = pickupScope(runtime, actor);
  const current = () =>
    networkReady(runtime) &&
    runtime.session.protocol.isPending(seq) &&
    getLocalActor(runtime) === actor &&
    runtime.state.world === scope.world &&
    getWorldFloorEpoch(runtime) === scope.epoch;
  let capacity = actor.inventoryCapacity - controller.previews.size;
  for (const item of actor.inventory.values()) if (!item.是否隐藏) capacity--;
  const { 物品: Item, 药水类: Potion, 火把: Torch } = runtime.types;
  for (const cell of cells) {
    if (capacity <= 0 || controller.previews.size >= PICKUP_FEEDBACK_LIMITS.events || !current()) break;
    const { x, y, 关联物品: item } = cell;
    if (
      !nativeItem(runtime, item) ||
      !item.能否拾起 ||
      !item.是否正常物品 ||
      item.是否隐藏 ||
      item.是否为隐藏物品 ||
      item.自定义数据.get('隐藏') ||
      ['NPC', '棋子', '楼梯'].includes(item.类型) ||
      (item.当被收集 !== Item.prototype.当被收集 &&
        item.当被收集 !== Potion?.prototype.当被收集 &&
        item.当被收集 !== Torch?.prototype.当被收集) ||
      !isLocalDungeonCellVisible(runtime, x, y)
    )
      continue;
    const id = String(item.唯一标识);
    if (controller.previews.has(id)) continue;
    const glyph = own(item, '图标');
    if (!glyph || glyph.length > PICKUP_FEEDBACK_LIMITS.glyph) continue;
    const rawColor = runtime.data.颜色表[item.类型 === '金币' ? 2 : item.颜色索引];
    const color =
      typeof rawColor === 'string' && /^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(rawColor) ? rawColor : '#FFF';
    const effect = play(runtime, { id, x, y, glyph, color }, current, true);
    if (effect) {
      controller.previews.set(id, { seq, x, y, effect });
      capacity--;
    }
  }
}

/** Presentation is separate from consumption; a retry/full/reconnect can never replay old icons. */
export function presentNetworkPickupFeedback(runtime, prepared) {
  if (!prepared?.committed || prepared.played) return;
  prepared.played = true;
  const controller = prepared.controller;
  const actor = getLocalActor(runtime);
  const state = runtime.state;
  const world = state.world;
  const session = runtime.session;
  const protocol = session?.protocol;
  const epoch = getWorldFloorEpoch(runtime);
  const current = () =>
    !controller.disposed &&
    controllers.get(runtime) === controller &&
    controller.generation === prepared.generation &&
    networkReady(runtime) &&
    runtime.state === state &&
    state.world === world &&
    world.当前层数 === prepared.cursor.floor &&
    state.network.本地玩家ID === prepared.cursor.actorId &&
    getLocalActor(runtime) === actor &&
    runtime.session === session &&
    session.protocol === protocol &&
    getWorldFloorEpoch(runtime) === epoch;
  if (!current()) return;
  for (const event of prepared.events) {
    const preview = controller.previews.get(event.id);
    if (preview && preview.seq <= prepared.ackSeq && preview.x === event.x && preview.y === event.y) {
      controller.previews.delete(event.id);
      if (preview.effect.active) markCollected(preview.effect.element, event);
    } else play(runtime, event, current);
  }
}
