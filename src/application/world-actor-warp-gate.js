import { isWorldActor } from './actor-rules.js';
import { isWorldActorPresent } from './world-actor-presence.js';
import { useWarpGate } from '../features/items/warp-gate.js';
import { markLocalIlluminationStale } from './lighting.js';
import { isItemInteractionView } from '../features/network/item-interaction-state.js';
import { failWorldActorRoomChallenge } from './room-challenges.js';
import { getWorldActorNotification } from './world-actor-feedback.js';

const sessions = new WeakMap(),
  sequences = new WeakMap(),
  watched = new WeakSet();
class ExpiredWarpInteraction extends Error {}

function finish(session) {
  if (sessions.get(session.actor) !== session) return;
  sessions.delete(session.actor);
  if (session.locked) {
    session.locked = false;
    session.attributes.允许移动 = Math.max(0, session.attributes.允许移动 - 1);
  }
}

function matches(session) {
  const { runtime, actor, portal, world, position } = session;
  const point = session.destination ?? session.origin;
  return (
    sessions.get(actor) === session &&
    isWorldActor(runtime, actor) &&
    runtime.state.world === world &&
    world.地牢 === session.dungeon &&
    world.当前层数 === session.floor &&
    world.房间列表 === session.rooms &&
    world.房间地图 === session.roomMap &&
    actor.position === position &&
    actor.attributes === session.attributes &&
    actor.inventory === session.inventory &&
    actor.visitedRooms === session.visited &&
    actor.attributes.当前生命值 > 0 &&
    position.x === point.x &&
    position.y === point.y &&
    portal.唯一标识 === session.id &&
    portal.自定义数据 === session.data &&
    session.data.get('目标房间') === session.target &&
    session.dungeon[session.origin.y]?.[session.origin.x]?.关联物品 === portal
  );
}

function current(session) {
  if (matches(session)) return true;
  finish(session);
  return false;
}

function view(session) {
  return {
    type: 'warpGate',
    sessionId: session.sessionId,
    id: String(session.id),
    x: session.origin.x,
    y: session.origin.y,
    floor: session.floor,
    title: '发现折跃门',
    message: '你发现了一个折跃门，是否传送？',
  };
}

export function cancelWorldActorWarpGate(runtime, actor) {
  const session = sessions.get(actor);
  if (session?.runtime === runtime) finish(session);
}

export function getWorldActorWarpGateInteraction(runtime, actor) {
  const session = sessions.get(actor);
  return session?.runtime === runtime && current(session) ? view(session) : null;
}

/** Projection never retires an expired session or releases its owned movement lock. */
export function peekWorldActorWarpGateInteraction(runtime, actor) {
  try {
    const session = sessions.get(actor);
    if (session?.runtime !== runtime || session.busy || !matches(session)) return null;
    const result = view(session);
    return !session.busy && matches(session) ? result : null;
  } catch {
    return null;
  }
}

/** The authority, not snapshot projection, observes raw graph replacement and retires it. */
export function sweepWorldActorWarpGate(runtime, actor) {
  const session = sessions.get(actor);
  if (session?.runtime === runtime) current(session);
}

export function beginWorldActorWarpGate(runtime, actor, portal) {
  if (
    !isWorldActor(runtime, actor) ||
    !(actor.attributes.当前生命值 > 0) ||
    (actor.attributes.允许移动 > 0 && !actor.isGrappling) ||
    Object.getPrototypeOf(portal) !== runtime.types.折跃门?.prototype ||
    runtime.state.world.地牢[actor.position.y]?.[actor.position.x]?.关联物品 !== portal
  )
    return false;
  const previous = sessions.get(actor);
  if (previous && current(previous)) return false;
  const world = runtime.state.world,
    sequence = (sequences.get(runtime) ?? 0) + 1;
  if (!Number.isSafeInteger(sequence) || sequence < 1) return false;
  if (!watched.has(runtime)) {
    watched.add(runtime);
    const off = runtime.players.onRemove((body) => cancelWorldActorWarpGate(runtime, body));
    const down = runtime.events?.on?.('actor:down', ({ id }) => {
      if (runtime.players.has(id)) cancelWorldActorWarpGate(runtime, runtime.players.require(id));
    });
    const floor = runtime.events?.on?.('team:arrived', () => {
      for (const body of runtime.players.list()) cancelWorldActorWarpGate(runtime, body);
    });
    runtime.onDispose?.(() => {
      for (const body of runtime.players.list()) cancelWorldActorWarpGate(runtime, body);
      off();
      down?.();
      floor?.();
      watched.delete(runtime);
    });
  }
  sequences.set(runtime, sequence);
  const session = {
    runtime,
    actor,
    portal,
    world,
    floor: world.当前层数,
    dungeon: world.地牢,
    rooms: world.房间列表,
    roomMap: world.房间地图,
    origin: { ...actor.position },
    position: actor.position,
    inventory: actor.inventory,
    attributes: actor.attributes,
    visited: actor.visitedRooms,
    id: portal.唯一标识,
    data: portal.自定义数据,
    target: portal.自定义数据.get('目标房间'),
    sessionId: `warp:${sequence.toString(36)}`,
    locked: false,
    busy: false,
    destination: null,
  };
  if (!isItemInteractionView(view(session))) return false;
  sessions.set(actor, session);
  if (!current(session)) return false;
  session.attributes.允许移动 += 1;
  session.locked = true;
  try {
    runtime.events?.emit?.('actor:interaction', { id: actor.id, data: view(session) });
    return current(session);
  } catch (error) {
    finish(session);
    throw error;
  }
}

function warpPorts(session) {
  const { runtime, actor } = session;
  const check = () => {
    if (!current(session)) throw new ExpiredWarpInteraction();
  };
  const call = (fn, args = []) => {
    check();
    const result = Reflect.apply(fn, undefined, args);
    check();
    return result;
  };
  return {
    assertActor: (selected) => {
      check();
      if (selected !== actor) throw new ExpiredWarpInteraction();
    },
    world: {
      get dungeon() {
        check();
        return session.dungeon;
      },
      get roomMap() {
        check();
        return session.roomMap;
      },
      get rooms() {
        check();
        return session.rooms;
      },
      get visitedRooms() {
        check();
        return session.visited;
      },
      get survivalChallenge() {
        check();
        return runtime.state.game.生存挑战激活;
      },
      moveQueue: [],
      isAutoMoving: false,
    },
    data: { cellTypes: { wall: runtime.data.单元格类型.墙壁 } },
    effects: {
      getConfirm: () => () => (check(), true),
      getFailChallenge: () => (room) => {
        check();
        const result = failWorldActorRoomChallenge(runtime, actor, room, () => current(session));
        check();
        return result;
      },
      getNotify:
        () =>
        (...args) => {
          check();
          getWorldActorNotification(runtime, actor)(...args);
          check();
        },
      getRandom: () => () => call(runtime.state.game.prng),
      getUpdateViewport: () => check,
      getDraw: () => () => {
        markLocalIlluminationStale(runtime);
        return call(runtime.rules.renderer.绘制);
      },
      canLand(_selected, x, y) {
        check();
        return (
          Number.isSafeInteger(x) &&
          Number.isSafeInteger(y) &&
          x >= 0 &&
          y >= 0 &&
          x < session.dungeon.length &&
          y < session.dungeon.length &&
          Boolean(session.dungeon[y]?.[x]) &&
          !runtime.players
            .list()
            .some((body) => body !== actor && isWorldActorPresent(runtime, body) &&
              body.position.x === x && body.position.y === y)
        );
      },
      beforeMove(_selected, x, y) {
        check();
        session.destination = { x, y };
      },
    },
  };
}

export function confirmWorldActorWarpGate(runtime, actor, payload) {
  const session = sessions.get(actor);
  if (
    !payload ||
    session?.runtime !== runtime ||
    payload.sessionId !== session.sessionId ||
    session.busy ||
    typeof payload.accept !== 'boolean' ||
    Object.keys(payload).some((key) => !['sessionId', 'accept'].includes(key)) ||
    !current(session)
  )
    return { used: false };
  if (!payload.accept) {
    finish(session);
    return { used: true, closed: true, teleported: false };
  }
  session.busy = true;
  try {
    const teleported = useWarpGate(actor, session.portal, warpPorts(session));
    return { used: teleported === true, closed: true, teleported: teleported === true };
  } catch (error) {
    if (!(error instanceof ExpiredWarpInteraction)) throw error;
    return { used: false, closed: true, teleported: false };
  } finally {
    finish(session);
    session.busy = false;
  }
}
