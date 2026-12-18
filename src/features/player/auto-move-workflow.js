import { isPlayerContext } from './context.js';

const routeLoops = new WeakMap();

function capability(ports, name) {
  const operation = ports?.[name];
  if (typeof operation !== 'function') throw new TypeError(`Missing auto-move capability: ${name}`);
  return operation;
}

function requireActor(actor) {
  if (!isPlayerContext(actor)) throw new TypeError('Auto-move requires an explicit player actor');
}

export function stopPlayerAutoMove(actor, ports) {
  requireActor(actor);
  const loop = routeLoops.get(actor);
  if (loop) retireRouteLoop(actor, loop, false);
  if (capability(ports, 'getIsAutoMoving')(actor)) {
    capability(ports, 'setMoveQueue')(actor, []);
    capability(ports, 'setIsAutoMoving')(actor, false);
  }
}

function currentRouteLoop(actor, loop) {
  return (
    !loop.retired &&
    routeLoops.get(actor) === loop &&
    (!loop.isCurrent || loop.isCurrent())
  );
}

function retireRouteLoop(actor, loop, stop = true) {
  if (loop.retired) return;
  loop.retired = true;
  if (routeLoops.get(actor) === loop) {
    routeLoops.delete(actor);
    if (stop && (!loop.isCurrent || loop.isCurrent())) capability(loop.ports, 'setIsAutoMoving')(actor, false);
  }
  if (loop.timer !== null) capability(loop.ports, 'clearInterval')(actor, loop.timer);
}

export function selectRouteSegment(position, queue, start = 0) {
  const origin = { x: position.x, y: position.y };
  const head = queue[start];
  if (!Number.isSafeInteger(head?.x) || !Number.isSafeInteger(head?.y)) return null;
  const dx = head.x - origin.x,
    dy = head.y - origin.y;
  if (dx === 0 && dy === 0) return { origin, dx, dy, steps: 0 };
  if (Math.abs(dx) + Math.abs(dy) !== 1) return null;
  let steps = 0;
  // A server-owned horse/ice budget may cover several cells. Its optional route cap ends
  // at this straight run, so it cannot turn a known corner into an accidental overshoot.
  for (let index = start; index < queue.length; index++) {
    const point = queue[index];
    const next = steps + 1;
    if (
      next > 512 ||
      !Number.isSafeInteger(point?.x) ||
      !Number.isSafeInteger(point?.y) ||
      point.x !== origin.x + dx * next ||
      point.y !== origin.y + dy * next
    )
      break;
    steps = next;
  }
  return { origin, dx, dy, steps };
}

/** Only consume cells actually traversed on the current straight segment. */
async function tickPlayerAutoMove(actor, loop) {
  const { ports } = loop;
  if (!currentRouteLoop(actor, loop)) {
    retireRouteLoop(actor, loop);
    return;
  }
  const queue = capability(ports, 'getMoveQueue')(actor);
  if (!capability(ports, 'getIsAutoMoving')(actor) || queue.length === 0) {
    retireRouteLoop(actor, loop);
    return;
  }
  if (loop.busy || actor.attributes.允许移动 > 0) return;
  const target = queue[0],
    segment = selectRouteSegment(actor.position, queue);
  // The canvas path is orthogonal. A teleport/correction cannot turn a stale waypoint into a
  // new diagonal/multi-cell intent; retire only this client route, not any native player state.
  if (!segment) {
    stopPlayerAutoMove(actor, ports);
    return;
  }
  if (segment.steps === 0) {
    capability(ports, 'setMoveQueue')(actor, queue.slice(1));
    if (capability(ports, 'getMoveQueue')(actor).length === 0) retireRouteLoop(actor, loop);
    return;
  }
  loop.busy = true;
  try {
    let confirmed;
    if (ports.moveToAuthoritativeNode) {
      confirmed = await ports.moveToAuthoritativeNode(actor, { x: target.x, y: target.y, steps: segment.steps });
    } else {
      const stride = capability(ports, 'getMovementSteps')(actor);
      const result = await capability(ports, 'move')(actor, segment.dx, segment.dy, false, stride, {
        maxSteps: segment.steps,
      });
      confirmed = result !== false;
    }
    if (!currentRouteLoop(actor, loop)) return;
    const currentQueue = capability(ports, 'getMoveQueue')(actor);
    if (!capability(ports, 'getIsAutoMoving')(actor)) {
      retireRouteLoop(actor, loop);
      return;
    }
    if (currentQueue !== queue || currentQueue[0] !== target) return;
    // A cancelled route may still own an emitted packet. A replacement waits for that
    // packet's receipt without discarding its own route or sending another intent.
    if (confirmed === null) return;
    const travelledX = actor.position.x - segment.origin.x,
      travelledY = actor.position.y - segment.origin.y;
    const steps = segment.dx !== 0 ? travelledX * segment.dx : travelledY * segment.dy;
    const reached = currentQueue[steps - 1];
    if (
      confirmed !== true ||
      !Number.isSafeInteger(steps) ||
      steps < 1 ||
      steps > segment.steps ||
      travelledX !== segment.dx * steps ||
      travelledY !== segment.dy * steps ||
      reached?.x !== actor.position.x ||
      reached?.y !== actor.position.y
    ) {
      // Refusal, an obstacle, a stun or an off-route landing is terminal for this route.
      // Repeating its old head can otherwise bounce backwards or attack forever.
      stopPlayerAutoMove(actor, ports);
      return;
    }
    capability(ports, 'setMoveQueue')(actor, currentQueue.slice(steps));
    if (capability(ports, 'getMoveQueue')(actor).length === 0) retireRouteLoop(actor, loop);
  } catch (error) {
    ports.reportMovementError?.(error);
    if (currentRouteLoop(actor, loop)) stopPlayerAutoMove(actor, ports);
  } finally {
    loop.busy = false;
    if (!currentRouteLoop(actor, loop)) retireRouteLoop(actor, loop);
  }
}

export async function startPlayerAutoMove(actor, ports) {
  requireActor(actor);
  const previous = routeLoops.get(actor);
  if (previous) retireRouteLoop(actor, previous);
  if (capability(ports, 'getMoveQueue')(actor).length === 0) return;
  const isCurrent = ports.isCurrent ?? ports.captureRoute?.(actor);
  const loop = { ports, isCurrent, busy: false, retired: false, timer: null };
  routeLoops.set(actor, loop);
  capability(ports, 'setIsAutoMoving')(actor, true);
  loop.timer = capability(ports, 'scheduleInterval')(
    actor,
    () => tickPlayerAutoMove(actor, loop),
    capability(ports, 'getMovementInterval')(actor),
  );
  if (loop.timer === null || !currentRouteLoop(actor, loop)) retireRouteLoop(actor, loop);
}
