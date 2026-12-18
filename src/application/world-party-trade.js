import { isWorldActor } from './actor-rules.js';
import { getLocalActor } from './actor-directory.js';
import { getWorldFloorEpoch } from './world-floor-lifetime.js';
import { resolveWorldTradeItems, prepareWorldItemExchange } from './world-item-exchange.js';
import { hasWorldActorDialogue, isWorldDialogueBusy } from './world-actor-dialogue.js';
import { hasWorldActorAltar, isWorldAltarBusy } from './world-actor-altars.js';
import { hasWorldActorShrine, isWorldShrineBusy } from './world-actor-shrine.js';
import { hasWorldActorCleansing, isWorldCleansingBusy } from './world-actor-cleansing-stone.js';
import { hasWorldActorShop } from './world-actor-shop.js';
import { hasWorldActorFusion } from './world-actor-fusion.js';
import { hasWorldActorRepair } from './world-actor-repair.js';
import { hasWorldActorWish } from './world-actor-wishing-well.js';
import { hasActorObstaclePlacement, isWorldObstacleBusy } from './world-actor-obstacles.js';
import { hasWorldUpgradePhase } from './world-actor-upgrade.js';
import { isWorldTeamFloorBusy, hasWorldTeamFloorReward } from './world-team-floor-transition.js';
import { isWorldTimerBusy } from './world-timer-context.js';
import { isWorldSwitchBusy } from './world-actor-switches.js';
import { isWorldBombBusy } from './world-actor-bombs.js';
import { isWorldConsumableBusy } from './world-actor-consumables.js';
import { isWorldSeedBusy } from './world-actor-seeds.js';
import { isWorldSpringWaterBusy } from './world-actor-spring-water.js';
import {
  isTradeView,
  MAX_TRADE_ITEMS,
  MAX_TRADE_ENTRIES,
  MAX_TRADE_VIEW_BYTES,
  TRADE_CLOSE_REASONS,
} from '../features/network/trade-state.js';
import { cloneHostData } from '../features/network/host-state-data.js';

const authorities = new WeakMap(),
  generations = new WeakMap(),
  busy = new WeakSet();
const TTL = 60000,
  MAX_OFFERS = 128,
  MAX_RECEIPTS = 64;
const CHECKPOINT_FORMAT = 'world-party-trade-checkpoint',
  MAX_CHECKPOINT_ACTORS = 64,
  CHECKPOINT_BYTES = 8 * 1024 * 1024;
const reject = (code) => ({ ok: false, code });
const own = (object, key) => {
  const field = object && Object.getOwnPropertyDescriptor(object, key);
  return field && Object.hasOwn(field, 'value') ? field.value : undefined;
};
const text = (value, limit = 256) => typeof value === 'string' && value.length > 0 && value.length <= limit;
const counter = (value) => Number.isSafeInteger(value) && value >= 1;
const sideKeys = ['attributes', 'position', 'inventory', 'equipment', 'activePets', 'activeScrolls'];

export const isWorldTradeBusy = (runtime) => busy.has(runtime);
export const hasWorldTrades = (runtime) => (authorities.get(runtime)?.offers.size ?? 0) > 0;
export const hasWorldActorTrade = (runtime, actor) =>
  !!actor && !!authorities.get(runtime)?.byActor.get(actor);

function authorityCurrent(binding) {
  const { runtime } = binding;
  return (
    binding.active &&
    authorities.get(runtime) === binding &&
    !binding.host.closed &&
    !runtime.disposed &&
    !runtime.state.network?.联机模式 &&
    runtime.state === binding.state &&
    runtime.players === binding.directory &&
    runtime.types === binding.types &&
    runtime.rules === binding.rules &&
    runtime.platform === binding.platform
  );
}
function actorCurrent(binding, side) {
  const { actor, roots } = side;
  return (
    isWorldActor(binding.runtime, actor) &&
    actor.id === side.id &&
    sideKeys.every((key) => actor[key] === roots[key])
  );
}
function recordCurrent(record) {
  const { binding, world } = record;
  return (
    authorityCurrent(binding) &&
    binding.offers.get(record.id) === record &&
    binding.runtime.state.world === world &&
    world.地牢 === record.dungeon &&
    world.当前层数 === record.floor &&
    world.所有地牢层 === record.layers &&
    getWorldFloorEpoch(binding.runtime) === record.floorEpoch &&
    record.sides.every((side) => actorCurrent(binding, side))
  );
}
function sharedBusy(runtime) {
  return (
    busy.has(runtime) ||
    hasWorldUpgradePhase(runtime) ||
    isWorldTeamFloorBusy(runtime) ||
    hasWorldTeamFloorReward(runtime) ||
    isWorldDialogueBusy(runtime) ||
    isWorldAltarBusy(runtime) ||
    isWorldShrineBusy(runtime) ||
    isWorldCleansingBusy(runtime) ||
    isWorldObstacleBusy(runtime) ||
    isWorldTimerBusy(runtime) ||
    isWorldSwitchBusy(runtime) ||
    isWorldBombBusy(runtime) ||
    isWorldConsumableBusy(runtime) ||
    isWorldSeedBusy(runtime) ||
    isWorldSpringWaterBusy(runtime)
  );
}
function actorReady(runtime, actor, lock) {
  const movement = Object.getOwnPropertyDescriptor(actor.attributes, '允许移动');
  return (
    isWorldActor(runtime, actor) &&
    own(actor.attributes, '当前生命值') > 0 &&
    movement &&
    Object.hasOwn(movement, 'value') &&
    movement.writable &&
    movement.value === lock &&
    !actor.isGrappling &&
    !actor.grappleTimer &&
    !actor.isTeleporting &&
    !actor.isPlacingObstacle &&
    !actor.itemTargetHandler &&
    !actor.playerAnimation?.正在动画 &&
    !hasWorldActorDialogue(runtime, actor) &&
    !hasWorldActorAltar(runtime, actor) &&
    !hasWorldActorShrine(runtime, actor) &&
    !hasWorldActorCleansing(runtime, actor) &&
    !hasWorldActorShop(runtime, actor) &&
    !hasWorldActorFusion(runtime, actor) &&
    !hasWorldActorRepair(runtime, actor) &&
    !hasWorldActorWish(runtime, actor) &&
    !hasActorObstaclePlacement(runtime, actor)
  );
}
function liveView(record, actor) {
  return Object.freeze({
    type: 'trade',
    offerId: record.id,
    offerRevision: record.revision,
    you: actor.id,
    closed: false,
    floor: record.floor,
    sides: Object.freeze(
      record.sides.map((side) =>
        Object.freeze({ id: side.id, name: side.id, accepted: side.accepted, items: side.quote.views }),
      ),
    ),
  });
}
function boundedView(record) {
  const view = liveView(record, record.sides[0].actor);
  return (
    isTradeView(view) && new TextEncoder().encode(JSON.stringify(view)).byteLength <= MAX_TRADE_VIEW_BYTES
  );
}
function release(side) {
  if (!side.locked) return;
  side.locked = false;
  if (side.actor.attributes !== side.roots.attributes) return;
  const field = Object.getOwnPropertyDescriptor(side.roots.attributes, '允许移动');
  if (
    field &&
    Object.hasOwn(field, 'value') &&
    field.writable &&
    Number.isSafeInteger(field.value) &&
    field.value > 0
  )
    side.roots.attributes.允许移动 = field.value - 1;
}
function retire(record, reason) {
  const { binding } = record;
  if (binding.offers.get(record.id) !== record) return false;
  if (!TRADE_CLOSE_REASONS.includes(reason)) reason = 'cancelled';
  binding.offers.delete(record.id);
  for (const side of record.sides) {
    if (binding.byActor.get(side.actor) === record) binding.byActor.delete(side.actor);
    release(side);
    const view = Object.freeze({
      type: 'trade',
      offerId: record.id,
      offerRevision: record.revision,
      you: side.id,
      closed: true,
      reason,
    });
    let history = binding.receipts.get(side.actor);
    if (!history) binding.receipts.set(side.actor, (history = new Map()));
    history.set(record.id, view);
    while (history.size > MAX_RECEIPTS) history.delete(history.keys().next().value);
    binding.lastViews.set(side.actor, view);
  }
  if (!binding.offers.size && binding.timer != null) {
    try {
      binding.platform.clearTimeout(binding.timer);
    } catch {}
    binding.timer = null;
  }
  return true;
}
function report(binding, error) {
  try {
    binding.ports.onError?.(error);
  } catch {}
}
function armExpiry(binding, minimumDelay = 1, expiry = undefined) {
  if (binding.timer != null || !binding.active) return;
  const due = expiry ?? Math.min(...[...binding.offers.values()].map((record) => record.expiresAt));
  if (!Number.isFinite(due)) return;
  const delay = Math.max(minimumDelay, due - binding.ports.now());
  binding.timer = binding.platform.setTimeout(() => {
    binding.timer = null;
    if (!binding.active || authorities.get(binding.runtime) !== binding || binding.host.closed) return;
    // Never await an independent host FIFO task from a native timer's own task scope.
    void Promise.resolve(binding.ports.enqueue(() => sweepWorldTrades(binding.runtime)))
      .then((result) => {
        if (result?.ok === false && binding.active && binding.offers.size) armExpiry(binding, 50);
      })
      .catch((error) => {
        report(binding, error);
        if (binding.active && binding.offers.size) {
          try {
            armExpiry(binding, 50);
          } catch (failure) {
            binding.ports.onFatal?.(failure);
          }
        }
      });
  }, delay);
}

/** Only the trusted native host registers this authority; connected client runtimes cannot. */
export function registerWorldTradeHost(runtime, host, ports) {
  if (authorities.has(runtime)) throw new Error('Native trade authority already registered');
  if (
    runtime.state.network?.联机模式 ||
    !ports ||
    ['now', 'ready', 'enqueue'].some((key) => typeof ports[key] !== 'function') ||
    typeof runtime.platform.setTimeout !== 'function' ||
    typeof runtime.platform.clearTimeout !== 'function'
  )
    throw new TypeError('Native trade requires host-owned readiness and timer ports');
  const generation = (generations.get(runtime) ?? 0) + 1;
  if (!counter(generation)) throw new RangeError('Native trade generation exhausted');
  generations.set(runtime, generation);
  const binding = {
    runtime,
    host,
    ports,
    generation,
    sequence: 0,
    taskDepth: 0,
    taskStarted: false,
    checkpointRestored: false,
    active: true,
    state: runtime.state,
    directory: runtime.players,
    types: runtime.types,
    rules: runtime.rules,
    platform: runtime.platform,
    offers: new Map(),
    byActor: new WeakMap(),
    receipts: new WeakMap(),
    lastViews: new WeakMap(),
    timer: null,
    stops: [],
  };
  authorities.set(runtime, binding);
  binding.stops.push(runtime.players.onRemove((actor) => cancelWorldActorTrade(runtime, actor, 'peer-left')));
  binding.stops.push(
    runtime.events.on('actor:down', ({ id }) => {
      if (runtime.players.has(id)) cancelWorldActorTrade(runtime, runtime.players.require(id), 'peer-down');
    }),
  );
  binding.stops.push(runtime.events.on('team:arrived', () => sweepWorldTrades(runtime)));
  binding.stops.push(
    runtime.events.on('session:connecting', () => {
      for (const record of [...binding.offers.values()]) retire(record, 'stale');
    }),
  );
  return true;
}
export function cancelWorldTradeHost(runtime, host) {
  const binding = authorities.get(runtime);
  if (!binding || binding.host !== host) return false;
  for (const record of [...binding.offers.values()]) retire(record, 'host-closed');
  binding.active = false;
  for (const stop of binding.stops) stop?.();
  if (binding.timer != null) {
    try {
      binding.platform.clearTimeout(binding.timer);
    } catch {}
  }
  binding.timer = null;
  authorities.delete(runtime);
  return true;
}

/** This synchronous scope closes before await; direct facade calls outside the FIFO are refused. */
export function runWorldTradeHostTask(runtime, host, task) {
  const binding = authorities.get(runtime);
  if (!binding || binding.host !== host || !authorityCurrent(binding)) return task();
  binding.taskStarted = true;
  binding.taskDepth++;
  try {
    return task();
  } finally {
    binding.taskDepth--;
  }
}
export function cancelWorldActorTrade(runtime, actor, reason = 'cancelled') {
  if (busy.has(runtime)) return false;
  const record = actor && authorities.get(runtime)?.byActor.get(actor);
  return record ? retire(record, reason) : false;
}
export function pauseWorldActorTrade(runtime, actor) {
  const record = actor && authorities.get(runtime)?.byActor.get(actor);
  if (!record || busy.has(runtime)) return false;
  const changed = record.sides.some((side) => side.accepted);
  for (const side of record.sides) side.accepted = false;
  return changed;
}

/** A getter is never a cleanup, consent, TTL extension or game write. */
export function peekWorldTrade(runtime, actor) {
  if (!actor) return null;
  const binding = authorities.get(runtime),
    record = binding?.byActor.get(actor);
  return record && recordCurrent(record) ? liveView(record, actor) : (binding?.lastViews.get(actor) ?? null);
}
export function sweepWorldTrades(runtime) {
  const binding = authorities.get(runtime);
  if (!binding || busy.has(runtime)) return 0;
  let retired = 0;
  const time = binding.ports.now();
  for (const record of [...binding.offers.values()]) {
    const reason = !recordCurrent(record)
      ? 'stale'
      : time >= record.expiresAt
        ? 'expired'
        : record.sides.some((side) => !(own(side.actor.attributes, '当前生命值') > 0))
          ? 'peer-down'
          : record.sides.some((side) => !side.quote.current() || !actorReady(runtime, side.actor, 1))
            ? 'stale'
            : null;
    if (reason) {
      if (retire(record, reason)) retired++;
    } else if (record.sides.some((side) => !binding.ports.ready(side.id)))
      for (const side of record.sides) side.accepted = false;
  }
  if (binding.offers.size && binding.timer == null) armExpiry(binding);
  return retired;
}

function admission(runtime) {
  const binding = authorities.get(runtime);
  return binding && authorityCurrent(binding) && binding.taskDepth > 0 ? binding : null;
}
function result(record, extra = {}) {
  return { ok: true, offerId: record.id, offerRevision: record.revision, ...extra };
}
export function offerWorldTrade(runtime, actor, request) {
  const binding = admission(runtime);
  if (!binding) return reject('HOST_TASK_REQUIRED');
  sweepWorldTrades(runtime);
  if (sharedBusy(runtime)) return reject('BUSY');
  const targetId = own(request, 'targetId'),
    itemIds = own(request, 'itemIds'),
    offerId = own(request, 'offerId'),
    revision = own(request, 'offerRevision');
  const target = runtime.players.has(targetId) ? runtime.players.require(targetId) : null;
  if (!isWorldActor(runtime, actor) || !target || target === actor || !isWorldActor(runtime, target))
    return reject('NO_TARGET');
  if (!binding.ports.ready(actor.id) || !binding.ports.ready(target.id)) return reject('NOT_READY');
  const existing = binding.byActor.get(actor);
  if (existing) {
    if (existing.id !== offerId || existing.revision !== revision) return reject('STALE_TRADE');
    if (!existing.sides.some((side) => side.actor === target)) return reject('NO_TARGET');
    if (!existing.sides.every((side) => actorReady(runtime, side.actor, 1))) return reject('BUSY');
    const quote = resolveWorldTradeItems(runtime, actor, itemIds);
    if (!quote.ok) return quote;
    const side = existing.sides.find((entry) => entry.actor === actor),
      peer = existing.sides.find((entry) => entry !== side);
    if (quote.entries.length + peer.quote.entries.length > MAX_TRADE_ENTRIES) return reject('ITEM_LIMIT');
    if (
      quote.itemIds.length === side.quote.itemIds.length &&
      quote.itemIds.every((id) => side.quote.itemIds.includes(id))
    )
      return result(existing, { offered: true, unchanged: true });
    if (!counter(existing.revision + 1)) return reject('OFFER_LIMIT');
    const proposal = {
      ...existing,
      revision: existing.revision + 1,
      sides: existing.sides.map((entry) => ({
        ...entry,
        quote: entry === side ? quote : entry.quote,
        accepted: false,
      })),
    };
    if (!boundedView(proposal)) return reject('ITEM_LIMIT');
    side.quote = quote;
    existing.revision++;
    for (const entry of existing.sides) entry.accepted = false;
    return result(existing, { offered: true });
  }
  if (offerId !== undefined || revision !== undefined) return reject('STALE_TRADE');
  if (!Array.isArray(itemIds) || !itemIds.length) return reject('INVALID_ITEMS');
  if (binding.byActor.has(target)) return reject('BUSY');
  if (
    !actorReady(runtime, actor, 0) ||
    !actorReady(runtime, target, 0) ||
    actor.attributes === target.attributes ||
    actor.inventory === target.inventory ||
    actor.equipment === target.equipment
  )
    return reject('BUSY');
  if (binding.offers.size >= MAX_OFFERS || !counter(binding.sequence + 1)) return reject('OFFER_LIMIT');
  const quote = resolveWorldTradeItems(runtime, actor, itemIds),
    empty = resolveWorldTradeItems(runtime, target, []);
  if (!quote.ok) return quote;
  if (!empty.ok) return empty;
  const time = binding.ports.now();
  if (!Number.isFinite(time)) return reject('INVALID_TIME');
  const world = runtime.state.world;
  const record = {
    binding,
    id: `host-trade:${binding.generation}:${binding.sequence + 1}`,
    revision: 1,
    createdAt: time,
    expiresAt: time + TTL,
    world,
    dungeon: world.地牢,
    layers: world.所有地牢层,
    floor: world.当前层数,
    floorEpoch: getWorldFloorEpoch(runtime),
    sides: [quote, empty].map((entry) => ({
      actor: entry.actor,
      id: entry.actor.id,
      quote: entry,
      roots: Object.fromEntries(sideKeys.map((key) => [key, entry.actor[key]])),
      accepted: false,
      locked: false,
    })),
  };
  if (!boundedView(record) || !record.sides.every((side) => actorReady(runtime, side.actor, 0)))
    return reject('INVALID_ITEMS');
  try {
    armExpiry(binding, 1, record.expiresAt);
  } catch {
    return reject('TIMER_LIMIT');
  }
  binding.sequence++;
  binding.offers.set(record.id, record);
  for (const side of record.sides) {
    binding.byActor.set(side.actor, record);
    binding.lastViews.delete(side.actor);
    side.roots.attributes.允许移动++;
    side.locked = true;
  }
  return result(record, { offered: true });
}

export function respondWorldTrade(runtime, actor, request) {
  const binding = admission(runtime);
  if (!binding) return reject('HOST_TASK_REQUIRED');
  sweepWorldTrades(runtime);
  if (busy.has(runtime)) return reject('BUSY');
  const offerId = own(request, 'offerId'),
    revision = own(request, 'offerRevision'),
    accept = own(request, 'accept');
  if (!text(offerId) || typeof accept !== 'boolean' || (accept && !counter(revision)))
    return reject('INVALID_TRADE');
  const record = binding.byActor.get(actor);
  if (!record || record.id !== offerId)
    return reject(
      binding.receipts.get(actor)?.get(offerId)?.reason === 'settled' ? 'TRADE_SETTLED' : 'NO_OFFER',
    );
  if (revision !== record.revision && !(accept === false && revision === undefined))
    return reject('STALE_TRADE');
  if (!accept) {
    retire(record, 'cancelled');
    return result(record, { cancelled: true });
  }
  if (sharedBusy(runtime) || !record.sides.every((side) => actorReady(runtime, side.actor, 1)))
    return reject('BUSY');
  if (!record.sides.every((side) => binding.ports.ready(side.id))) return reject('NOT_READY');
  const side = record.sides.find((entry) => entry.actor === actor),
    peer = record.sides.find((entry) => entry !== side);
  if (!side) return reject('NO_OFFER');
  if (side.accepted) return result(record, { accepted: true, settled: false });
  if (!peer.accepted) {
    side.accepted = true;
    return result(record, { accepted: true, settled: false });
  }
  if (!record.sides.some((entry) => entry.quote.entries.length)) return reject('EMPTY_TRADE');
  let fatal = null,
    settled,
    commitStarted = false;
  busy.add(runtime);
  try {
    const prepared = prepareWorldItemExchange(
      runtime,
      record.sides.map((entry) => entry.quote),
      () =>
        admission(runtime) === binding &&
        busy.has(runtime) &&
        recordCurrent(record) &&
        binding.ports.now() < record.expiresAt &&
        record.sides.every((entry) => actorReady(runtime, entry.actor, 1) && binding.ports.ready(entry.id)),
    );
    if (prepared?.ok === false) return prepared;
    if (
      !recordCurrent(record) ||
      !record.sides.every((entry) => actorReady(runtime, entry.actor, 1) && binding.ports.ready(entry.id)) ||
      !prepared.current()
    )
      return reject('STALE_TRADE');
    commitStarted = true;
    settled = prepared.commit();
    if (!settled.ok) return settled;
  } catch (error) {
    if (!commitStarted) {
      report(binding, error);
      return reject('UNSUPPORTED_ITEM');
    }
    fatal = error;
  } finally {
    busy.delete(runtime);
  }
  if (fatal) {
    // Unexpected implementation failures are fail-stop, never advertised as a Map-only rollback.
    report(binding, fatal);
    binding.ports.onFatal?.(fatal);
    return reject('TRADE_COMMIT_FAILED');
  }
  retire(record, 'settled');
  return result(record, { accepted: true, settled: true });
}

const checkpointFailure = (code) => Object.assign(new TypeError(code), { code });
const checkpointRequire = (value, code = 'INVALID_WORLD_TRADE_CHECKPOINT') => {
  if (!value) throw checkpointFailure(code);
};
const checkpointShape = (value, fields) =>
  value &&
  typeof value === 'object' &&
  !Array.isArray(value) &&
  Object.keys(value).length === fields.length &&
  fields.every((field) => Object.hasOwn(value, field));
const checkpointSequence = (value) => Number.isSafeInteger(value) && value >= 0;
const checkpointTime = (value) => typeof value === 'number' && Number.isFinite(value);
const checkpointItemId = (value) => text(value) && value.startsWith('Symbol(') && value.endsWith(')');
const sameValues = (left, right) =>
  Array.isArray(left) &&
  Array.isArray(right) &&
  left.length === right.length &&
  left.every((value, index) => value === right[index]);

function checkpointTradeId(value, allocator) {
  const match = typeof value === 'string' && text(value) && /^host-trade:([1-9]\d*):([1-9]\d*)$/.exec(value);
  return (
    !!match &&
    counter(Number(match[1])) &&
    counter(Number(match[2])) &&
    Number(match[1]) === allocator.generation &&
    Number(match[2]) <= allocator.sequence
  );
}

function checkpointView(offer, sides = offer.sides) {
  return {
    type: 'trade',
    offerId: offer.id,
    offerRevision: offer.revision,
    you: sides[0].actorId,
    closed: false,
    floor: offer.floor,
    sides: sides.map((side) => ({
      id: side.actorId,
      name: side.actorId,
      accepted: side.accepted,
      items: side.views,
    })),
  };
}

/** Exact inert state only. No native item graph, quote closure, movement write or settlement plan. */
function readTradeCheckpoint(saved) {
  let data;
  try {
    data = cloneHostData(saved, { maxBytes: CHECKPOINT_BYTES, maxNodes: 150000, maxDepth: 12 });
  } catch {
    throw checkpointFailure('INVALID_WORLD_TRADE_CHECKPOINT');
  }
  checkpointRequire(
    checkpointShape(data, ['format', 'version', 'allocator', 'offers', 'actors']) &&
      data.format === CHECKPOINT_FORMAT &&
      data.version === 1,
  );
  checkpointRequire(
    checkpointShape(data.allocator, ['generation', 'sequence']) &&
      counter(data.allocator.generation) &&
      checkpointSequence(data.allocator.sequence),
  );
  checkpointRequire(
    Array.isArray(data.actors) &&
      data.actors.length <= MAX_CHECKPOINT_ACTORS &&
      Array.isArray(data.offers) &&
      data.offers.length <= MAX_OFFERS,
  );
  const actors = new Map(),
    closed = new Map(),
    offerIds = new Set(),
    participants = new Set();
  for (const actor of data.actors) {
    checkpointRequire(
      checkpointShape(actor, ['actorId', 'receipts', 'lastClosedOfferId']) &&
        text(actor.actorId) &&
        !actors.has(actor.actorId) &&
        Array.isArray(actor.receipts) &&
        actor.receipts.length <= MAX_RECEIPTS &&
        (actor.lastClosedOfferId === null || text(actor.lastClosedOfferId)),
    );
    actors.set(actor.actorId, actor);
    const ids = new Set();
    for (const receipt of actor.receipts) {
      checkpointRequire(
        checkpointShape(receipt, ['offerId', 'offerRevision', 'reason']) &&
          checkpointTradeId(receipt.offerId, data.allocator) &&
          counter(receipt.offerRevision) &&
          TRADE_CLOSE_REASONS.includes(receipt.reason) &&
          !ids.has(receipt.offerId),
      );
      ids.add(receipt.offerId);
      const previous = closed.get(receipt.offerId);
      checkpointRequire(
        !previous ||
          (previous.revision === receipt.offerRevision &&
            previous.reason === receipt.reason &&
            previous.count < 2),
      );
      closed.set(receipt.offerId, {
        revision: receipt.offerRevision,
        reason: receipt.reason,
        count: (previous?.count ?? 0) + 1,
      });
    }
    checkpointRequire(actor.lastClosedOfferId === null || ids.has(actor.lastClosedOfferId));
  }
  for (const offer of data.offers) {
    checkpointRequire(
      checkpointShape(offer, ['id', 'revision', 'phase', 'createdAt', 'expiresAt', 'floor', 'sides']) &&
        checkpointTradeId(offer.id, data.allocator) &&
        !offerIds.has(offer.id) &&
        !closed.has(offer.id) &&
        counter(offer.revision) &&
        offer.phase === 'pending' &&
        checkpointTime(offer.createdAt) &&
        checkpointTime(offer.expiresAt) &&
        offer.expiresAt === offer.createdAt + TTL &&
        checkpointSequence(offer.floor) &&
        Array.isArray(offer.sides) &&
        offer.sides.length === 2,
    );
    offerIds.add(offer.id);
    let confirmed = 0;
    for (const side of offer.sides) {
      checkpointRequire(
        checkpointShape(side, ['actorId', 'locked', 'accepted', 'itemIds', 'entryIds', 'views']) &&
          actors.has(side.actorId) &&
          !participants.has(side.actorId) &&
          side.locked === true &&
          typeof side.accepted === 'boolean' &&
          Array.isArray(side.itemIds) &&
          side.itemIds.length <= MAX_TRADE_ITEMS &&
          side.itemIds.every(checkpointItemId) &&
          new Set(side.itemIds).size === side.itemIds.length &&
          Array.isArray(side.entryIds) &&
          side.entryIds.length <= MAX_TRADE_ENTRIES &&
          side.entryIds.every(checkpointItemId) &&
          new Set(side.entryIds).size === side.entryIds.length &&
          Array.isArray(side.views),
      );
      participants.add(side.actorId);
      confirmed += Number(side.accepted);
      checkpointRequire(actors.get(side.actorId).lastClosedOfferId === null);
    }
    const view = checkpointView(offer);
    checkpointRequire(
      confirmed <= 1 &&
        isTradeView(view) &&
        new TextEncoder().encode(JSON.stringify(view)).byteLength <= MAX_TRADE_VIEW_BYTES,
    );
    for (const side of offer.sides) {
      checkpointRequire(
        sameValues(
          side.itemIds,
          side.views.map((item) => item.id),
        ) &&
          sameValues(
            side.entryIds,
            side.views.flatMap((item) => [item.id, ...item.attachments.map((part) => part.id)]),
          ),
      );
    }
  }
  return data;
}

function checkpointRoster(runtime) {
  // The physical local still owns its original single-player workflow. Native
  // party trades cover extra bodies only, including in a non-observer host.
  const actors = runtime.players.list().filter((actor) => actor !== getLocalActor(runtime));
  checkpointRequire(
    Array.isArray(actors) &&
      actors.length <= MAX_CHECKPOINT_ACTORS &&
      new Set(actors).size === actors.length &&
      new Set(actors.map((actor) => actor.id)).size === actors.length &&
      actors.every((actor) => isWorldActor(runtime, actor) && text(actor.id)),
    'WORLD_TRADE_CHECKPOINT_INCONSISTENT',
  );
  return actors;
}

function quoteCheckpoint(side) {
  const quote = side.quote;
  checkpointRequire(
    quote?.ok === true &&
      quote.actor === side.actor &&
      typeof quote.current === 'function' &&
      quote.current() &&
      Array.isArray(quote.items) &&
      Array.isArray(quote.entries) &&
      Array.isArray(quote.itemIds) &&
      quote.items.length === quote.itemIds.length &&
      quote.items.every(
        (item, index) =>
          typeof own(item, '唯一标识') === 'symbol' && String(own(item, '唯一标识')) === quote.itemIds[index],
      ) &&
      quote.entries.every((item) => typeof own(item, '唯一标识') === 'symbol'),
    'WORLD_TRADE_CHECKPOINT_INCONSISTENT',
  );
  return {
    actorId: side.id,
    locked: side.locked,
    accepted: side.accepted,
    itemIds: quote.itemIds.slice(),
    entryIds: quote.entries.map((item) => String(own(item, '唯一标识'))),
    views: quote.views,
  };
}

/** Pure capture, including allocator/closed receipts when no offer is pending. Never sweep or cancel. */
export function snapshotWorldTrades(runtime) {
  checkpointRequire(!busy.has(runtime), 'WORLD_TRADE_CHECKPOINT_BUSY');
  const roster = checkpointRoster(runtime),
    binding = authorities.get(runtime);
  if (binding) checkpointRequire(authorityCurrent(binding), 'WORLD_TRADE_CHECKPOINT_INCONSISTENT');
  const generation = binding?.generation ?? (generations.get(runtime) ?? 0) + 1;
  checkpointRequire(counter(generation), 'WORLD_TRADE_CHECKPOINT_INCONSISTENT');
  const data = {
    format: CHECKPOINT_FORMAT,
    version: 1,
    allocator: { generation, sequence: binding?.sequence ?? 0 },
    offers: [],
    actors: [],
  };
  const pendingActors = new Map(),
    quotedItems = new Set();
  for (const record of binding?.offers.values() ?? []) {
    checkpointRequire(
      record.binding === binding &&
        recordCurrent(record) &&
        Array.isArray(record.sides) &&
        record.sides.length === 2 &&
        record.sides.every(
          (side) =>
            roster.includes(side.actor) &&
            side.id === side.actor.id &&
            side.locked === true &&
            binding.byActor.get(side.actor) === record &&
            actorReady(runtime, side.actor, 1) &&
            side.quote?.ok === true &&
            typeof side.quote.current === 'function' &&
            Array.isArray(side.quote.entries),
        ),
      'WORLD_TRADE_CHECKPOINT_INCONSISTENT',
    );
    for (const side of record.sides) {
      checkpointRequire(!pendingActors.has(side.actor), 'WORLD_TRADE_CHECKPOINT_INCONSISTENT');
      pendingActors.set(side.actor, record);
      for (const item of side.quote.entries) {
        checkpointRequire(!quotedItems.has(item), 'WORLD_TRADE_CHECKPOINT_INCONSISTENT');
        quotedItems.add(item);
      }
    }
    data.offers.push({
      id: record.id,
      revision: record.revision,
      phase: 'pending',
      createdAt: record.createdAt,
      expiresAt: record.expiresAt,
      floor: record.floor,
      sides: record.sides.map(quoteCheckpoint),
    });
  }
  for (const actor of roster) {
    checkpointRequire(
      !binding || (binding.byActor.get(actor) ?? null) === (pendingActors.get(actor) ?? null),
      'WORLD_TRADE_CHECKPOINT_INCONSISTENT',
    );
    const receipts = [],
      history = binding?.receipts.get(actor),
      last = binding?.lastViews.get(actor);
    if (history) {
      checkpointRequire(
        history instanceof Map &&
          Object.getPrototypeOf(history) === Map.prototype &&
          history.size <= MAX_RECEIPTS,
        'WORLD_TRADE_CHECKPOINT_INCONSISTENT',
      );
      for (const [offerId, view] of history) {
        checkpointRequire(
          isTradeView(view) && view.closed === true && view.you === actor.id && view.offerId === offerId,
          'WORLD_TRADE_CHECKPOINT_INCONSISTENT',
        );
        receipts.push({ offerId, offerRevision: view.offerRevision, reason: view.reason });
      }
    }
    checkpointRequire(
      !last ||
        (isTradeView(last) &&
          last.closed === true &&
          last.you === actor.id &&
          history?.get(last.offerId) === last &&
          !pendingActors.has(actor)),
      'WORLD_TRADE_CHECKPOINT_INCONSISTENT',
    );
    data.actors.push({ actorId: actor.id, receipts, lastClosedOfferId: last?.offerId ?? null });
  }
  return readTradeCheckpoint(data);
}

/** Birth-only trusted restore after native item/status hydration and fresh Host registration.
 * Reconnect clears consent exactly as pauseWorldActorTrade does; it is not cancellation.
 * Quotes/items/IDs/revisions/absolute TTL and closed receipts are retained, and saved locks are
 * claimed rather than incremented. No invitation, transfer preflight, collection or payment runs.
 */
export function restoreWorldTrades(runtime, host, saved) {
  const binding = authorities.get(runtime);
  const fresh = () =>
    binding &&
    binding.host === host &&
    authorityCurrent(binding) &&
    !busy.has(runtime) &&
    !binding.taskStarted &&
    !binding.checkpointRestored &&
    binding.taskDepth === 0 &&
    binding.sequence === 0 &&
    binding.offers.size === 0;
  checkpointRequire(fresh() && binding.timer == null, 'WORLD_TRADE_RESTORE_NOT_FRESH');
  const data = readTradeCheckpoint(saved),
    roster = checkpointRoster(runtime);
  checkpointRequire(
    data.actors.length === roster.length &&
      data.actors.every((entry) => roster.some((actor) => actor.id === entry.actorId)),
    'WORLD_TRADE_CHECKPOINT_NATIVE_MISMATCH',
  );
  const actorById = new Map(roster.map((actor) => [actor.id, actor]));
  const world = runtime.state.world,
    dungeon = world.地牢,
    layers = world.所有地牢层,
    floor = world.当前层数,
    floorEpoch = getWorldFloorEpoch(runtime);
  const offers = new Map(),
    byActor = new WeakMap(),
    receipts = new WeakMap(),
    lastViews = new WeakMap();
  const records = [];
  for (const offer of data.offers) {
    checkpointRequire(offer.floor === floor, 'WORLD_TRADE_CHECKPOINT_NATIVE_MISMATCH');
    const sides = offer.sides.map((side) => {
      const actor = actorById.get(side.actorId),
        quote = resolveWorldTradeItems(runtime, actor, side.itemIds);
      checkpointRequire(
        quote?.ok === true &&
          quote.current() &&
          actorReady(runtime, actor, 1) &&
          sameValues(
            side.entryIds,
            quote.entries.map((item) => String(own(item, '唯一标识'))),
          ) &&
          JSON.stringify(side.views) === JSON.stringify(quote.views),
        'WORLD_TRADE_CHECKPOINT_NATIVE_MISMATCH',
      );
      return {
        actor,
        id: actor.id,
        quote,
        roots: Object.fromEntries(sideKeys.map((key) => [key, actor[key]])),
        accepted: false,
        locked: true,
      };
    });
    checkpointRequire(
      sides[0].actor.attributes !== sides[1].actor.attributes &&
        sides[0].actor.inventory !== sides[1].actor.inventory &&
        sides[0].actor.equipment !== sides[1].actor.equipment,
      'WORLD_TRADE_CHECKPOINT_NATIVE_MISMATCH',
    );
    const record = {
      binding,
      id: offer.id,
      revision: offer.revision,
      createdAt: offer.createdAt,
      expiresAt: offer.expiresAt,
      world,
      dungeon,
      layers,
      floor,
      floorEpoch,
      sides,
    };
    checkpointRequire(boundedView(record), 'WORLD_TRADE_CHECKPOINT_NATIVE_MISMATCH');
    offers.set(record.id, record);
    for (const side of sides) byActor.set(side.actor, record);
    records.push(record);
  }
  for (const entry of data.actors) {
    const actor = actorById.get(entry.actorId),
      history = new Map();
    for (const receipt of entry.receipts)
      history.set(
        receipt.offerId,
        Object.freeze({
          type: 'trade',
          offerId: receipt.offerId,
          offerRevision: receipt.offerRevision,
          you: actor.id,
          closed: true,
          reason: receipt.reason,
        }),
      );
    if (history.size) receipts.set(actor, history);
    if (entry.lastClosedOfferId !== null) lastViews.set(actor, history.get(entry.lastClosedOfferId));
  }
  const stable = (timer) =>
    fresh() &&
    binding.timer === timer &&
    runtime.state.world === world &&
    world.地牢 === dungeon &&
    world.所有地牢层 === layers &&
    world.当前层数 === floor &&
    getWorldFloorEpoch(runtime) === floorEpoch &&
    sameValues(runtime.players.list(), roster) &&
    records.every((record) =>
      record.sides.every(
        (side) => actorCurrent(binding, side) && actorReady(runtime, side.actor, 1) && side.quote.current(),
      ),
    );
  checkpointRequire(stable(binding.timer), 'WORLD_TRADE_CHECKPOINT_NATIVE_MISMATCH');
  const previousTimer = binding.timer;
  let timer = previousTimer,
    ownTimer = null,
    committed = false;
  try {
    // Reserve only the new expiry timer, with the OLD absolute deadline, before installing tables.
    if (records.length) armExpiry(binding, 1, Math.min(...records.map((record) => record.expiresAt)));
    timer = binding.timer;
    if (timer !== previousTimer) ownTimer = timer;
    checkpointRequire(stable(timer), 'WORLD_TRADE_CHECKPOINT_NATIVE_MISMATCH');
    binding.offers = offers;
    binding.byActor = byActor;
    binding.receipts = receipts;
    binding.lastViews = lastViews;
    binding.generation = data.allocator.generation;
    binding.sequence = data.allocator.sequence;
    binding.checkpointRestored = true;
    // The public ID epoch is data, not the fresh private binding. Never regress future registrations.
    generations.set(runtime, Math.max(generations.get(runtime) ?? 0, data.allocator.generation));
    committed = true;
    return Object.freeze({ restored: true, offers: records.length });
  } finally {
    if (!committed && ownTimer != null && binding.timer === ownTimer) {
      binding.timer = previousTimer;
      try {
        binding.platform.clearTimeout(ownTimer);
      } catch {
        /* Candidate disposal still owns resources. */
      }
    }
  }
}
