import { isWorldActor } from './actor-rules.js';
import { getItemOwner } from '../features/items/ownership.js';
import { selectRepairableItems } from '../features/crafting/repair.js';
import { repairHostItem } from '../features/crafting/host-repair.js';
import { isItemInteractionView } from '../features/network/item-interaction-state.js';
import { shopGoldBalance } from '../features/trading/host-settlement.js';
import { createWorldActorMobilityTraversal } from './world-actor-mobility-traversal.js';

const sessions = new WeakMap(),
  sequences = new WeakMap(),
  watched = new WeakSet(),
  busyStations = new WeakSet();
const positive = (value) => Number.isSafeInteger(value) && value > 0;
const owned = (actor, item) => !getItemOwner(item) || getItemOwner(item) === actor;

export function isNativeRepairStation(runtime, station) {
  const prototype = runtime.types.重铸台?.prototype;
  return (
    !!station &&
    !!prototype &&
    Object.getPrototypeOf(station) === prototype &&
    station.计算修复消耗 === prototype.计算修复消耗
  );
}

function notify(session, data) {
  try {
    session.runtime.events?.emit?.('actor:interaction', { id: session.actor.id, data });
  } catch (error) {
    session.runtime.platform?.console?.warn?.('Repair presentation observer failed', error);
  }
}

function finish(session) {
  if (sessions.get(session.actor) !== session) return;
  sessions.delete(session.actor);
  if (session.locked) {
    session.locked = false;
    session.attributes.允许移动 = Math.max(0, session.attributes.允许移动 - 1);
  }
  notify(session, { type: 'reforge', sessionId: session.sessionId, closed: true });
}

function sameGraph(session) {
  const { runtime, actor, station, world } = session;
  return (
    sessions.get(actor) === session &&
    !runtime.state.network?.联机模式 &&
    isWorldActor(runtime, actor) &&
    runtime.state.world === world &&
    world.地牢 === session.dungeon &&
    world.当前层数 === session.floor &&
    actor.inventory === session.inventory &&
    actor.equipment === session.equipment &&
    actor.attributes === session.attributes &&
    actor.position === session.position &&
    actor.position.x === session.origin.x &&
    actor.position.y === session.origin.y &&
    actor.attributes.当前生命值 > 0 &&
    owned(actor, station) &&
    isNativeRepairStation(runtime, station) &&
    station.计算修复消耗 === session.calculateCost &&
    station.唯一标识 === session.id &&
    station.自定义数据 === session.data &&
    (session.location === 'inventory'
      ? actor.inventory.get(session.id) === station && !station.是否隐藏
      : station.x === session.x &&
        station.y === session.y &&
        session.dungeon[session.y]?.[session.x]?.关联物品 === station)
  );
}

function validSession(session) {
  return (
    sameGraph(session) &&
    positive(session.data.get('耐久')) &&
    positive(session.data.get('最大耐久')) &&
    session.data.get('耐久') <= session.data.get('最大耐久') &&
    (!session.locked || session.attributes.允许移动 > 0)
  );
}

function current(session) {
  const valid = validSession(session);
  if (!valid) finish(session);
  return valid;
}

function validOffer(session, offer) {
  const { item } = offer;
  return (
    session.actor.inventory.get(offer.id) === item &&
    owned(session.actor, item) &&
    item.唯一标识 === offer.id &&
    item.自定义数据 === offer.data &&
    item.自定义数据.get('耐久') === offer.durabilityValue &&
    item.自定义数据.get('原耐久') === offer.maximumValue &&
    !item.自定义数据.get('不可破坏') &&
    item.品质 === offer.quality &&
    item.强化 === offer.enhanced &&
    item.堆叠数量 === offer.quantity &&
    item.获取名称 === offer.getName
  );
}

function view(session) {
  return {
    type: 'reforge',
    sessionId: session.sessionId,
    id: String(session.id),
    title: '装备修复',
    floor: session.floor,
    location: session.location,
    ...(session.location === 'world' ? { x: session.x, y: session.y } : {}),
    balance: shopGoldBalance(session.actor, session.runtime.types.金币),
    remaining: session.data.get('耐久'),
    maximumUses: session.data.get('最大耐久'),
    offers: session.offers
      .filter((offer) => validOffer(session, offer))
      .map((offer) => ({
        offerId: offer.offerId,
        itemId: String(offer.id),
        name: offer.name,
        icon: offer.icon,
        durability: Number(offer.durabilityValue),
        maximum: Number(offer.maximumValue),
        price: offer.price,
      })),
  };
}

export function isWorldActorRepairBusy(runtime, actor) {
  const session = sessions.get(actor);
  return session?.runtime === runtime && session.busy;
}

export function hasWorldActorRepair(runtime, actor) {
  return sessions.get(actor)?.runtime === runtime;
}

export function cancelWorldActorRepair(runtime, actor) {
  const session = sessions.get(actor);
  if (session?.runtime === runtime) finish(session);
}

export function sweepWorldActorRepair(runtime, actor) {
  const session = sessions.get(actor);
  if (session?.runtime === runtime && !session.busy) current(session);
}

export function getWorldActorRepairInteraction(runtime, actor) {
  const session = sessions.get(actor);
  return session?.runtime === runtime && !session.busy && current(session) ? view(session) : null;
}

/** Publication reads an already-owned quote; retirement remains an explicit sweep/action. */
export function peekWorldActorRepairInteraction(runtime, actor) {
  const session = sessions.get(actor);
  return session?.runtime === runtime && !session.busy && validSession(session) ? view(session) : null;
}

function watch(runtime) {
  if (watched.has(runtime)) return;
  watched.add(runtime);
  const off = runtime.players.onRemove((actor) => cancelWorldActorRepair(runtime, actor));
  const down = runtime.events?.on?.('actor:down', ({ id }) => {
    if (runtime.players.has(id)) cancelWorldActorRepair(runtime, runtime.players.require(id));
  });
  const floor = runtime.events?.on?.('team:arrived', () => {
    for (const actor of runtime.players.list()) cancelWorldActorRepair(runtime, actor);
  });
  runtime.onDispose?.(() => {
    for (const actor of runtime.players.list()) cancelWorldActorRepair(runtime, actor);
    off();
    down?.();
    floor?.();
    watched.delete(runtime);
  });
}

function offersFor(session) {
  const { runtime, actor, station } = session;
  const items = selectRepairableItems(actor, {
    getInventory: (owner) => owner.inventory,
    isWeapon: (_owner, item) => item instanceof runtime.types.武器类,
    isArmor: (_owner, item) => item instanceof runtime.types.防御装备类,
  });
  const offers = [];
  for (const item of items) {
    if (
      item instanceof runtime.types.时空罗盘 ||
      !owned(actor, item) ||
      item.唯一标识 == null ||
      actor.inventory.get(item.唯一标识) !== item ||
      !positive(item.堆叠数量)
    )
      continue;
    const durabilityValue = item.自定义数据.get('耐久'),
      maximumValue = item.自定义数据.get('原耐久');
    if (
      !Number.isFinite(Number(durabilityValue)) ||
      Number(durabilityValue) < 0 ||
      !Number.isFinite(Number(maximumValue)) ||
      !(Number(maximumValue) > Number(durabilityValue))
    )
      continue;
    const price = station.计算修复消耗(item);
    if (!positive(price)) continue;
    offers.push({
      item,
      id: item.唯一标识,
      data: item.自定义数据,
      durabilityValue,
      maximumValue,
      price,
      offerId: String(offers.length),
      quality: item.品质,
      enhanced: item.强化,
      quantity: item.堆叠数量,
      name: item.名称,
      icon: String(item.显示图标 ?? item.图标 ?? ''),
      getName: item.获取名称,
    });
  }
  return offers;
}

/** Carried native station use and a reachable shared world station issue the same owner-bound quote. */
export function beginWorldActorRepair(runtime, actor, station) {
  if (
    !isWorldActor(runtime, actor) ||
    runtime.state.network?.联机模式 ||
    !isNativeRepairStation(runtime, station) ||
    !owned(actor, station) ||
    !(actor.attributes.当前生命值 > 0)
  )
    return false;
  const previous = sessions.get(actor);
  if (previous && current(previous)) {
    if (previous.station !== station || previous.busy) return false;
    notify(previous, view(previous));
    return true;
  }
  if (actor.attributes.允许移动 > 0 || busyStations.has(station) || station.唯一标识 == null) return false;
  const world = runtime.state.world,
    carried = actor.inventory.get(station.唯一标识) === station;
  if (
    carried
      ? station.是否隐藏
      : !Number.isSafeInteger(station.x) ||
        !Number.isSafeInteger(station.y) ||
        world.地牢[station.y]?.[station.x]?.关联物品 !== station ||
        Math.max(Math.abs(actor.position.x - station.x), Math.abs(actor.position.y - station.y)) > 1
  )
    return false;
  if (
    !carried &&
    (actor.position.x !== station.x || actor.position.y !== station.y) &&
    !createWorldActorMobilityTraversal(runtime, actor).edge(
      actor.position.x,
      actor.position.y,
      station.x,
      station.y,
      false,
      true,
    )
  )
    return false;
  const sequence = (sequences.get(runtime) ?? 0) + 1;
  if (!Number.isSafeInteger(sequence)) return false;
  sequences.set(runtime, sequence);
  const session = {
    runtime,
    actor,
    station,
    world,
    dungeon: world.地牢,
    floor: world.当前层数,
    inventory: actor.inventory,
    equipment: actor.equipment,
    attributes: actor.attributes,
    position: actor.position,
    origin: { ...actor.position },
    id: station.唯一标识,
    data: station.自定义数据,
    x: station.x,
    y: station.y,
    location: carried ? 'inventory' : 'world',
    calculateCost: station.计算修复消耗,
    sessionId: 'repair:' + sequence,
    busy: true,
    locked: false,
    offers: [],
  };
  sessions.set(actor, session);
  busyStations.add(station);
  try {
    if (!current(session)) return false;
    session.offers = offersFor(session);
    if (!current(session) || !isItemInteractionView(view(session))) {
      finish(session);
      return false;
    }
    session.attributes.允许移动++;
    session.locked = true;
    watch(runtime);
  } catch (error) {
    finish(session);
    throw error;
  } finally {
    session.busy = false;
    busyStations.delete(station);
  }
  notify(session, view(session));
  return true;
}

export function closeWorldActorRepair(runtime, actor, request) {
  const session = sessions.get(actor);
  if (
    session?.runtime !== runtime ||
    session.busy ||
    request?.sessionId !== session.sessionId ||
    request.accept !== false ||
    !current(session)
  )
    return { used: false };
  finish(session);
  return { used: true, cancelled: true };
}

export function settleWorldActorRepair(runtime, actor, request) {
  const session = sessions.get(actor);
  if (
    session?.runtime !== runtime ||
    session.busy ||
    busyStations.has(session.station) ||
    request?.sessionId !== session.sessionId
  )
    return { used: false, code: 'INVALID_SESSION' };
  if (!current(session)) return { used: false, code: 'EXPIRED' };
  const offer = session.offers.find((entry) => entry.offerId === request.offerId);
  if (!offer || !validOffer(session, offer)) return { used: false, code: 'STALE_OFFER' };
  session.busy = true;
  busyStations.add(session.station);
  let result;
  try {
    const canRestore = () =>
      sameGraph(session) &&
      actor.inventory.get(offer.id) === offer.item &&
      owned(actor, offer.item) &&
      offer.item.自定义数据 === offer.data &&
      offer.item.唯一标识 === offer.id;
    result = repairHostItem(actor, session.station, offer, {
      Gold: runtime.types.金币,
      balance: shopGoldBalance(actor, runtime.types.金币),
      canRestore,
      check: () => {
        if (!current(session) || !validOffer(session, offer))
          throw new TypeError('Repair session expired during settlement');
      },
    });
  } finally {
    session.busy = false;
    busyStations.delete(session.station);
  }
  if (result.used) {
    finish(session);
    for (const other of runtime.players.list()) sweepWorldActorRepair(runtime, other);
    for (const notification of result.notifications) {
      try {
        runtime.events?.emit?.('actor:notification', { id: actor.id, ...notification });
      } catch (error) {
        runtime.platform?.console?.warn?.('Repair notification observer failed', error);
      }
    }
    const { notifications, ...receipt } = result;
    return receipt;
  }
  return result;
}
