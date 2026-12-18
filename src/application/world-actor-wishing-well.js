import { isWorldActor } from './actor-rules.js';
import { assertItemOwner, getItemOwner } from '../features/items/ownership.js';
import {
  captureWishingWellOfferings,
  executeWishingWell,
  selectWishingWellOfferings,
} from '../features/items/wishing-well.js';
import { isItemInteractionView } from '../features/network/item-interaction-state.js';
import { createWorldActorMobilityTraversal } from './world-actor-mobility-traversal.js';
import { beginWishingWellSettlement } from './wishing-well-settlement.js';
import { isWorldActorWeaponBusy } from './world-actor-weapons.js';

const sessions = new WeakMap(),
  sequences = new WeakMap(),
  watched = new WeakSet(),
  busyWells = new WeakSet();

export function isNativeWishingWell(runtime, well) {
  const prototype = runtime.types.许愿井?.prototype;
  return (
    !!well &&
    !!prototype &&
    Object.getPrototypeOf(well) === prototype &&
    well.尝试互动 === prototype.尝试互动 &&
    well.执行许愿 === prototype.执行许愿
  );
}

function notify(session, data) {
  try {
    session.runtime.events?.emit?.('actor:interaction', { id: session.actor.id, data });
  } catch (error) {
    session.runtime.platform?.console?.warn?.('Wishing-well UI observer failed', error);
  }
}

function finish(session) {
  if (sessions.get(session.actor) !== session) return;
  sessions.delete(session.actor);
  if (session.locked) {
    session.locked = false;
    session.attributes.允许移动 = Math.max(0, session.attributes.允许移动 - 1);
  }
  notify(session, { type: 'wishingWell', sessionId: session.sessionId, closed: true });
}

function sameGraph(session) {
  const { runtime, actor, well, world } = session;
  return (
    sessions.get(actor) === session &&
    isWorldActor(runtime, actor) &&
    !runtime.state.network?.联机模式 &&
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
    (!session.locked || actor.attributes.允许移动 > 0) &&
    isNativeWishingWell(runtime, well) &&
    well.尝试互动 === session.interact &&
    well.执行许愿 === session.execute &&
    well.自定义数据 === session.data &&
    well.唯一标识 === session.id &&
    well.x === session.x &&
    well.y === session.y &&
    world.地牢[session.y]?.[session.x]?.关联物品 === well &&
    (!getItemOwner(well) || getItemOwner(well) === actor)
  );
}

function validSession(session) {
  return (
    sameGraph(session) &&
    !session.data.get('已使用') &&
    (!session.offeringsCurrent || session.offeringsCurrent())
  );
}

function current(session) {
  const valid = validSession(session);
  if (!valid) finish(session);
  return valid;
}

function view(session) {
  return {
    type: 'wishingWell',
    sessionId: session.sessionId,
    id: String(session.id),
    floor: session.floor,
    x: session.x,
    y: session.y,
    title: '向许愿井祈愿',
    message: '将随机投入一件闲置装备。60%概率获得强化后的装备，也可能永远失去它。',
    items: session.offerings.map((item) => ({
      itemId: String(item.唯一标识),
      name: item.名称,
      icon: String(item.显示图标 ?? item.图标 ?? ''),
    })),
  };
}

export function hasWorldActorWish(runtime, actor) {
  return sessions.get(actor)?.runtime === runtime;
}
export function isWorldActorWishBusy(runtime, actor) {
  const session = sessions.get(actor);
  return session?.runtime === runtime && session.busy;
}
export function cancelWorldActorWish(runtime, actor) {
  const session = sessions.get(actor);
  if (session?.runtime === runtime) finish(session);
}
export function sweepWorldActorWish(runtime, actor) {
  const session = sessions.get(actor);
  if (session?.runtime === runtime && !session.busy) current(session);
}
export function getWorldActorWishInteraction(runtime, actor) {
  const session = sessions.get(actor);
  return session?.runtime === runtime && !session.busy && current(session) ? view(session) : null;
}

/** Read the original consent range only; publication never selects, settles or retires a wish. */
export function peekWorldActorWishInteraction(runtime, actor) {
  const session = sessions.get(actor);
  if (session?.runtime !== runtime || session.busy || busyWells.has(session.well)) return null;
  try {
    return validSession(session) ? view(session) : null;
  } catch {
    return null;
  }
}

function portsFor(session) {
  const { runtime, actor } = session;
  return {
    assertActor(owner) {
      if (owner !== actor || !isWorldActor(runtime, owner)) throw new TypeError('Invalid wishing-well actor');
    },
    capture: () => () => sameGraph(session),
    types: {
      isEquipment: (item) => item instanceof runtime.types.武器类 || item instanceof runtime.types.防御装备类,
    },
    inventory: { assertOwner: (owner, item) => assertItemOwner(owner, item) },
    effects: {
      getRandom: () => runtime.state.game.prng,
      notify: (_owner, message, level) =>
        runtime.events?.emit?.('actor:notification', { id: actor.id, message, level }),
      planCellEffect: (_owner, ...args) => runtime.rules.effects.计划显示格子特效.call(void 0, ...args),
      render: () => runtime.rules.renderer.绘制.call(void 0),
    },
  };
}

function watch(runtime) {
  if (watched.has(runtime)) return;
  watched.add(runtime);
  const off = runtime.players.onRemove((actor) => cancelWorldActorWish(runtime, actor));
  const down = runtime.events?.on?.('actor:down', ({ id }) => {
    if (runtime.players.has(id)) cancelWorldActorWish(runtime, runtime.players.require(id));
  });
  const floor = runtime.events?.on?.('team:arrived', () => {
    for (const actor of runtime.players.list()) cancelWorldActorWish(runtime, actor);
  });
  runtime.onDispose?.(() => {
    for (const actor of runtime.players.list()) cancelWorldActorWish(runtime, actor);
    off();
    down?.();
    floor?.();
    watched.delete(runtime);
  });
}

export function beginWorldActorWish(runtime, actor, well) {
  if (
    !isWorldActor(runtime, actor) ||
    runtime.state.network?.联机模式 ||
    !isNativeWishingWell(runtime, well) ||
    !(actor.attributes.当前生命值 > 0) ||
    (getItemOwner(well) && getItemOwner(well) !== actor)
  )
    return false;
  const previous = sessions.get(actor);
  if (previous && current(previous)) {
    if (previous.well !== well || previous.busy) return false;
    notify(previous, view(previous));
    return true;
  }
  if (
    actor.attributes.允许移动 > 0 ||
    busyWells.has(well) ||
    well.自定义数据.get('已使用') ||
    well.唯一标识 == null ||
    !Number.isSafeInteger(well.x) ||
    !Number.isSafeInteger(well.y) ||
    runtime.state.world.地牢[well.y]?.[well.x]?.关联物品 !== well ||
    Math.abs(actor.position.x - well.x) + Math.abs(actor.position.y - well.y) > 1
  )
    return false;
  if (
    (actor.position.x !== well.x || actor.position.y !== well.y) &&
    !createWorldActorMobilityTraversal(runtime, actor).edge(
      actor.position.x,
      actor.position.y,
      well.x,
      well.y,
      false,
      true,
    )
  )
    return false;
  const sequence = (sequences.get(runtime) ?? 0) + 1;
  if (!Number.isSafeInteger(sequence)) return false;
  sequences.set(runtime, sequence);
  const world = runtime.state.world;
  const session = {
    runtime,
    actor,
    well,
    world,
    dungeon: world.地牢,
    floor: world.当前层数,
    inventory: actor.inventory,
    equipment: actor.equipment,
    attributes: actor.attributes,
    position: actor.position,
    origin: { ...actor.position },
    id: well.唯一标识,
    data: well.自定义数据,
    x: well.x,
    y: well.y,
    interact: well.尝试互动,
    execute: well.执行许愿,
    sessionId: 'wish:' + sequence,
    offerings: [],
    locked: false,
    busy: true,
  };
  sessions.set(actor, session);
  busyWells.add(well);
  try {
    const ports = portsFor(session);
    session.offerings = selectWishingWellOfferings(actor, ports);
    if (
      !session.offerings.length ||
      session.offerings.some(
        (item) => !Number.isSafeInteger(item.堆叠数量) || item.堆叠数量 <= 0 || isWorldActorWeaponBusy(item),
      )
    ) {
      finish(session);
      return false;
    }
    session.offeringsCurrent = captureWishingWellOfferings(actor, well, session.offerings, ports);
    if (!current(session) || !isItemInteractionView(view(session))) {
      finish(session);
      return false;
    }
    actor.attributes.允许移动++;
    session.locked = true;
    watch(runtime);
  } catch (error) {
    finish(session);
    throw error;
  } finally {
    session.busy = false;
    busyWells.delete(well);
  }
  notify(session, view(session));
  return true;
}

export function closeWorldActorWish(runtime, actor, request) {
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

export function settleWorldActorWish(runtime, actor, request) {
  const session = sessions.get(actor);
  if (
    session?.runtime !== runtime ||
    session.busy ||
    busyWells.has(session.well) ||
    request?.sessionId !== session.sessionId
  )
    return { used: false, code: 'INVALID_SESSION' };
  if (!current(session)) return { used: false, code: 'EXPIRED' };
  session.busy = true;
  busyWells.add(session.well);
  let transaction, result;
  try {
    const ports = portsFor(session);
    ports.beginSettlement = (owner, well, offering) => {
      transaction = beginWishingWellSettlement(runtime, owner, well, offering, ports, () =>
        sameGraph(session),
      );
      return transaction;
    };
    result = executeWishingWell(actor, session.well, session.offerings, ports);
  } finally {
    session.busy = false;
    busyWells.delete(session.well);
  }
  if (result.used) {
    finish(session);
    for (const other of runtime.players.list()) sweepWorldActorWish(runtime, other);
    transaction?.flush();
  } else current(session);
  return result;
}
