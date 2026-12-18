import { isWorldActor, itemDomainsFor } from './actor-rules.js';
import { createWorldActorMobilityTraversal } from './world-actor-mobility-traversal.js';
import { runActorInventoryOperation } from './player-items.js';
import { adoptWorldActorItem } from './world-actor-capabilities.js';
import { getItemOwner, releaseItemContext } from '../features/items/ownership.js';
import { carriedPetBundle } from './world-actor-pet-items.js';
import { isSupportedWorldActorPet, getWorldActorPet } from './world-actor-pets.js';
import { detachWorldExplorationItem } from './world-actor-exploration.js';
import { purchaseHostOffer, sellHostOffer, shopGoldBalance } from '../features/trading/host-settlement.js';

const sessions = new WeakMap(),
  sequences = new WeakMap(),
  watched = new WeakSet(),
  npcBusy = new WeakSet();
const integer = (value) => Number.isSafeInteger(value) && value >= 0;
class ExpiredShop extends Error {}

export function worldShopKind(runtime, npc) {
  if (!npc || typeof npc !== 'object') return null;
  if (Object.getPrototypeOf(npc) === runtime.types.神秘商人?.prototype) return 'buy';
  if (Object.getPrototypeOf(npc) === runtime.types.探险家?.prototype) return 'sell';
  return null;
}

function notify(session, data) {
  try {
    session.runtime.events?.emit?.('actor:interaction', { id: session.actor.id, data });
  } catch (error) {
    session.runtime.platform?.console?.warn?.('Shop presentation observer failed', error);
  }
}

function finish(session, announce = true) {
  if (sessions.get(session.actor) !== session) return;
  sessions.delete(session.actor);
  if (session.locked) {
    session.locked = false;
    session.attributes.允许移动 = Math.max(0, session.attributes.允许移动 - 1);
  }
  if (announce) notify(session, { type: 'shop', sessionId: session.sessionId, closed: true });
}

function validSession(session) {
  const { runtime, actor, npc, world } = session;
  return (
    sessions.get(actor) === session &&
    !runtime.state.network?.联机模式 &&
    isWorldActor(runtime, actor) &&
    runtime.state.world === world &&
    world.地牢 === session.dungeon &&
    world.当前层数 === session.floor &&
    actor.position === session.position &&
    actor.position.x === session.origin.x &&
    actor.position.y === session.origin.y &&
    actor.attributes === session.attributes &&
    actor.attributes.当前生命值 > 0 &&
    actor.inventory === session.inventory &&
    actor.equipment === session.equipment &&
    npc.唯一标识 === session.id &&
    npc.自定义数据 === session.data &&
    npc.x === session.x &&
    npc.y === session.y &&
    session.dungeon[session.y]?.[session.x]?.关联物品 === npc &&
    worldShopKind(runtime, npc) === session.kind &&
    session.data.get(session.catalogueKey) === session.catalogue &&
    integer(session.data.get(session.countKey)) &&
    session.data.get(session.countKey) > 0 &&
    (!session.locked || session.attributes.允许移动 > 0)
  );
}

function current(session) {
  const valid = validSession(session);
  if (!valid) finish(session);
  return valid;
}

function view(session) {
  const offers = session.offers.filter(
    (offer) => session.kind === 'buy' || session.actor.inventory.get(offer.itemId) === offer.item,
  );
  return {
    type: 'shop',
    sessionId: session.sessionId,
    id: String(session.id),
    kind: session.kind,
    floor: session.floor,
    x: session.x,
    y: session.y,
    title: session.npc.名称,
    balance: shopGoldBalance(session.actor, session.runtime.types.金币),
    remaining: session.data.get(session.countKey),
    offers: offers.map((offer) => ({
      offerId: offer.offerId,
      itemId: String(offer.itemId),
      name: offer.item.名称,
      icon: String(offer.item.显示图标 ?? offer.item.图标 ?? ''),
      quantity: offer.item.堆叠数量,
      price: offer.price,
    })),
  };
}

export function isWorldActorShopBusy(runtime, actor) {
  const session = sessions.get(actor);
  return session?.runtime === runtime && session.busy;
}

export function hasWorldActorShop(runtime, actor) {
  return sessions.get(actor)?.runtime === runtime;
}

export function sweepWorldActorShop(runtime, actor) {
  const session = sessions.get(actor);
  if (session?.runtime === runtime && !session.busy) current(session);
}

export function cancelWorldActorShop(runtime, actor) {
  const session = sessions.get(actor);
  if (session?.runtime === runtime) finish(session);
}

export function getWorldActorShopInteraction(runtime, actor) {
  const session = sessions.get(actor);
  return session?.runtime === runtime && current(session) ? view(session) : null;
}

/** Publication reads an already-owned quote; retirement remains an explicit sweep/action. */
export function peekWorldActorShopInteraction(runtime, actor) {
  const session = sessions.get(actor);
  return session?.runtime === runtime && !session.busy && validSession(session) ? view(session) : null;
}

function watch(runtime) {
  if (watched.has(runtime)) return;
  watched.add(runtime);
  const off = runtime.players.onRemove((actor) => cancelWorldActorShop(runtime, actor));
  const down = runtime.events?.on?.('actor:down', ({ id }) => {
    if (runtime.players.has(id)) cancelWorldActorShop(runtime, runtime.players.require(id));
  });
  const floor = runtime.events?.on?.('team:arrived', () => {
    for (const actor of runtime.players.list()) cancelWorldActorShop(runtime, actor);
  });
  runtime.onDispose?.(() => {
    for (const actor of runtime.players.list()) cancelWorldActorShop(runtime, actor);
    off();
    down?.();
    floor?.();
    watched.delete(runtime);
  });
}

function validItem(runtime, item) {
  return (
    item &&
    typeof item === 'object' &&
    item instanceof runtime.types.物品 &&
    item.唯一标识 != null &&
    runtime.types[item.constructor.name] === item.constructor &&
    !item.是否隐藏 &&
    item.是否正常物品 !== false &&
    integer(item.堆叠数量) &&
    item.堆叠数量 > 0
  );
}

/** Native NPC 使用(actor) and explicit host interaction share one owner-bound quote session. */
export function beginWorldActorShop(runtime, actor, npc) {
  const kind = worldShopKind(runtime, npc);
  if (
    !kind ||
    runtime.state.network?.联机模式 ||
    !isWorldActor(runtime, actor) ||
    !(actor.attributes.当前生命值 > 0)
  )
    return false;
  const previous = sessions.get(actor);
  if (previous && current(previous)) {
    if (previous.npc !== npc || previous.busy) return false;
    notify(previous, view(previous));
    return true;
  }
  if (
    actor.attributes.允许移动 > 0 ||
    npcBusy.has(npc) ||
    !integer(npc.x) ||
    !integer(npc.y) ||
    runtime.state.world.地牢[npc.y]?.[npc.x]?.关联物品 !== npc ||
    Math.max(Math.abs(actor.position.x - npc.x), Math.abs(actor.position.y - npc.y)) > 1
  )
    return false;
  if (
    (actor.position.x !== npc.x || actor.position.y !== npc.y) &&
    !createWorldActorMobilityTraversal(runtime, actor).edge(
      actor.position.x,
      actor.position.y,
      npc.x,
      npc.y,
      false,
      true,
    )
  )
    return false;
  const countKey = kind === 'buy' ? '刷新次数' : '交易次数',
    catalogueKey = kind === 'buy' ? '库存' : '收购需求';
  const count = npc.自定义数据.get(countKey),
    catalogue = npc.自定义数据.get(catalogueKey);
  if (!integer(count) || count === 0 || !Array.isArray(catalogue) || catalogue.length > 4096) return false;
  const sequence = (sequences.get(runtime) ?? 0) + 1;
  if (!Number.isSafeInteger(sequence)) return false;
  sequences.set(runtime, sequence);
  const world = runtime.state.world;
  const session = {
    runtime,
    actor,
    npc,
    kind,
    world,
    dungeon: world.地牢,
    floor: world.当前层数,
    position: actor.position,
    origin: { ...actor.position },
    inventory: actor.inventory,
    equipment: actor.equipment,
    attributes: actor.attributes,
    data: npc.自定义数据,
    id: npc.唯一标识,
    x: npc.x,
    y: npc.y,
    countKey,
    catalogueKey,
    catalogue,
    sessionId: `shop:${sequence}`,
    offers: [],
    locked: false,
    busy: true,
  };
  sessions.set(actor, session);
  npcBusy.add(npc);
  try {
    const candidates = kind === 'buy' ? catalogue : [...actor.inventory.values()];
    if (candidates.length > 4096) return false;
    for (const item of candidates) {
      if (!current(session)) return false;
      if (!validItem(runtime, item)) continue;
      const owner = getItemOwner(item);
      if (owner && (kind === 'buy' || owner !== actor)) continue;
      const requirement =
        kind === 'sell'
          ? catalogue.find((entry) => entry.名称 === item.名称 && (!entry.强化需求 || item.强化))
          : null;
      if (kind === 'sell' && !requirement) continue;
      const price = kind === 'buy' ? npc.获取价格(item, actor) : npc.计算收购价格(item, requirement);
      if (!current(session)) return false;
      if (!Number.isSafeInteger(price) || price <= 0) continue;
      session.offers.push({
        offerId: String(session.offers.length),
        item,
        itemId: item.唯一标识,
        data: item.自定义数据,
        price,
        requirement,
        quantity: item.堆叠数量,
        index: kind === 'buy' ? catalogue.indexOf(item) : null,
      });
    }
    session.attributes.允许移动 += 1;
    session.locked = true;
    watch(runtime);
    notify(session, view(session));
    return current(session);
  } catch (error) {
    finish(session);
    throw error;
  } finally {
    session.busy = false;
    npcBusy.delete(npc);
    if (!session.locked) finish(session);
  }
}

function cloneStock(session, item, created) {
  const { runtime } = session,
    seen = new Map();
  const copy = (value) => {
    if (value === null || typeof value !== 'object') return value;
    if (seen.has(value)) return seen.get(value);
    if (value instanceof runtime.types.物品) {
      if (getItemOwner(value)) throw new TypeError('Stock contains another owner item');
      const clone = runtime.rules.cloning.克隆物品.call(void 0, value);
      if (!clone || clone === value || clone.唯一标识 === value.唯一标识)
        throw new TypeError('Invalid stock clone');
      seen.set(value, clone);
      created.add(clone);
      for (const key of Object.keys(value)) {
        if (['唯一标识', '显示元素', '已装备', '装备槽位', 'isActive'].includes(key)) continue;
        if (value[key] && typeof value[key] === 'object') clone[key] = copy(value[key]);
      }
      if (clone instanceof runtime.types.宠物) {
        const gear = clone.自定义数据.get('装备') ?? {};
        clone.自定义数据.set(
          '装备标识',
          Object.fromEntries(
            Object.entries(gear).map(([slot, item]) => [slot, item?.唯一标识 ? String(item.唯一标识) : null]),
          ),
        );
      }
      return clone;
    }
    if (value instanceof Date) {
      const result = new Date(value);
      seen.set(value, result);
      return result;
    }
    const result =
      value instanceof Map ? new Map() : value instanceof Set ? new Set() : Array.isArray(value) ? [] : {};
    seen.set(value, result);
    if (value instanceof Map) for (const [key, entry] of value) result.set(key, copy(entry));
    else if (value instanceof Set) for (const entry of value) result.add(copy(entry));
    else
      for (const key of Object.keys(value))
        Object.defineProperty(result, key, {
          value: copy(value[key]),
          writable: true,
          enumerable: true,
          configurable: true,
        });
    return result;
  };
  return copy(item);
}

function settlementPorts(session) {
  const { runtime, actor } = session;
  const check = () => {
    if (!current(session)) throw new ExpiredShop();
  };
  const canRestore = () =>
    isWorldActor(runtime, actor) &&
    actor.inventory === session.inventory &&
    actor.equipment === session.equipment &&
    actor.attributes === session.attributes;
  return {
    check,
    canRestore,
    Gold: runtime.types.金币,
    maximumGoldStack: runtime.data.最大堆叠数,
    clone: (item, created) => cloneStock(session, item, created),
    discard: (created) => {
      for (const item of created) {
        if ([...actor.inventory.values()].includes(item)) continue;
        getWorldActorPet(runtime, item)?.retire(true);
        detachWorldExplorationItem(runtime, actor, item);
        if (getItemOwner(item) === actor) releaseItemContext(item, actor);
        if (runtime.state.world === session.world) {
          const timers = session.world.所有计时器;
          const index = timers.indexOf(item);
          if (index >= 0) timers.splice(index, 1);
        }
      }
    },
    collect: (item) => runActorInventoryOperation(runtime, actor, 'collectItem', item, true),
    returnedEquipment: (item) =>
      isSupportedWorldActorPet(runtime, item) ? (carriedPetBundle(actor, item)?.slice(1) ?? null) : [],
    destroy: (item) => runActorInventoryOperation(runtime, actor, 'destroyItem', item.唯一标识, true),
    createGold: (count) => new runtime.types.金币({ 数量: count }),
    adoptGold: (coin) => adoptWorldActorItem(runtime, actor, coin, itemDomainsFor(runtime, actor)),
  };
}

/** Existing buy/sell intents carry only the session/offer identity; any client price is ignored. */
export function settleWorldActorShop(runtime, actor, kind, request) {
  const session = sessions.get(actor);
  if (
    !session ||
    session.runtime !== runtime ||
    session.kind !== kind ||
    request?.sessionId !== session.sessionId ||
    typeof request.offerId !== 'string' ||
    session.busy ||
    npcBusy.has(session.npc) ||
    !current(session)
  )
    return { used: false, code: 'STALE_SHOP' };
  const offer = session.offers.find((entry) => entry.offerId === request.offerId);
  if (
    !offer ||
    offer.item.唯一标识 !== offer.itemId ||
    offer.item.自定义数据 !== offer.data ||
    (kind === 'buy'
      ? session.catalogue[offer.index] !== offer.item || offer.item.堆叠数量 !== offer.quantity
      : actor.inventory.get(offer.itemId) !== offer.item)
  )
    return { used: false, code: 'STALE_OFFER', interaction: view(session) };
  session.busy = true;
  npcBusy.add(session.npc);
  let result;
  try {
    result =
      kind === 'buy'
        ? purchaseHostOffer(actor, offer, settlementPorts(session))
        : sellHostOffer(actor, offer, settlementPorts(session));
    if (!result.used) return { ...result, interaction: current(session) ? view(session) : null };
    session.data.set(session.countKey, session.data.get(session.countKey) - 1);
    finish(session);
    for (const body of runtime.players.list()) {
      const other = sessions.get(body);
      if (other?.npc === session.npc) current(other);
    }
  } catch (error) {
    finish(session);
    if (error instanceof ExpiredShop) return { used: false, code: 'STALE_SHOP' };
    throw error;
  } finally {
    session.busy = false;
    npcBusy.delete(session.npc);
  }
  if (
    kind === 'sell' &&
    isWorldActor(runtime, actor) &&
    session.data.get(session.countKey) > 0 &&
    beginWorldActorShop(runtime, actor, session.npc)
  )
    result.interaction = getWorldActorShopInteraction(runtime, actor);
  return result;
}

export function closeWorldActorShop(runtime, actor, request) {
  const session = sessions.get(actor);
  if (
    !session ||
    session.runtime !== runtime ||
    session.busy ||
    request?.sessionId !== session.sessionId ||
    request?.accept !== false
  )
    return { used: false };
  finish(session);
  return { used: true, closed: true };
}
