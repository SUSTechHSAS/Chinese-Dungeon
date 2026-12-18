import { trackWorldActorWeaponWork } from './world-actor-weapons.js';

const sessions = new WeakMap();

export function cancelWorldActorGrapple(runtime, actor, item) {
  const session = sessions.get(actor);
  if (!session || session.runtime !== runtime || (item && session.item !== item)) return false;
  session.finish();
  return true;
}

function validatePath(path, position, range, valid) {
  if (
    !Number.isSafeInteger(range) ||
    range < 1 ||
    !Array.isArray(path) ||
    path.length < 1 ||
    path.length > range
  )
    throw new TypeError('Invalid mobility grapple path');
  let previous = position;
  return path.map((point) => {
    if (
      !point ||
      !valid(point.x, point.y) ||
      Math.abs(point.x - previous.x) + Math.abs(point.y - previous.y) !== 1
    )
      throw new TypeError('Grapple path must contain adjacent cells');
    const next = { x: point.x, y: point.y };
    previous = next;
    return next;
  });
}

/** One admitted grapple owns its timer and busy lease, even after native last-use destruction. */
export function createWorldActorGrapple(
  runtime,
  baseScope,
  path,
  { current, available, mobile, range, traversal, schedule },
) {
  const { actor, item } = baseScope;
  available();
  if (sessions.has(actor) || actor.isGrappling) throw new TypeError('Actor mobility grapple already active');
  if (!mobile()) throw new TypeError('Actor mobility grapple is unavailable');
  const nodes = validatePath(path, actor.position, range(), traversal.valid);
  available();
  if (!mobile()) throw new TypeError('Actor mobility grapple is unavailable');
  const position = actor.position;
  const equipment = actor.equipment;
  const page = actor.equipmentPage;
  const equipped = item.已装备;
  const slot = item.装备槽位;
  const clear = runtime.platform.clearTimeout;
  const finishWork = trackWorldActorWeaponWork(item);
  const cancelled = new Error('Expired actor mobility grapple');
  let timer = null,
    ended = false;
  let expectedX = position.x,
    expectedY = position.y;
  const active = () =>
    !ended &&
    sessions.get(actor) === operation &&
    current() &&
    actor.position === position &&
    position.x === expectedX &&
    position.y === expectedY &&
    mobile() &&
    actor.equipment === equipment &&
    actor.equipmentPage === page &&
    item.已装备 === equipped &&
    item.装备槽位 === slot;
  const operation = {
    runtime,
    actor,
    item,
    path: nodes,
    active,
    isCancellation: (error) => error === cancelled,
    finish() {
      if (ended) return;
      ended = true;
      try {
        if (timer != null) Reflect.apply(clear, undefined, [timer]);
      } finally {
        finishWork();
        if (sessions.get(actor) === operation) {
          sessions.delete(actor);
          if (actor.grappleTimer === timer) actor.grappleTimer = null;
          actor.isGrappling = false;
        }
      }
    },
  };
  const originalEffects = baseScope.ports.effects;
  operation.scope = Object.freeze({
    ...baseScope,
    check(target) {
      if (ended || !current()) throw cancelled;
      baseScope.check(target);
    },
    ports: {
      ...baseScope.ports,
      finishGrapple: () => operation.finish(),
      canTraverseGrapple: (start, nodes, count) => traversal.pathAllowed(start, nodes, count),
      effects: {
        ...originalEffects,
        getLanding(owner) {
          const land = originalEffects.getLanding(owner);
          return (...args) => {
            const result = Reflect.apply(land, undefined, args);
            expectedX = position.x;
            expectedY = position.y;
            return result;
          };
        },
        getSetTimeout: () => (callback, delay) => {
          const scheduled = Reflect.apply(schedule, undefined, [callback, delay]);
          // A scheduler may synchronously finish/cancel this session before returning a handle.
          // Never publish that old handle into this actor or a replacement session.
          if (ended) Reflect.apply(clear, undefined, [scheduled]);
          else timer = scheduled;
          return scheduled;
        },
        getSetGrappleTimer: () => (value) => {
          actor.grappleTimer = value;
        },
      },
    },
  });
  sessions.set(actor, operation);
  return operation;
}
