import { selectRouteSegment } from '../features/player/auto-move-workflow.js';
import { NATIVE_MOVE_WINDOW } from '../features/network/action-parity.js';
import { canQueueNativeMove, previewNativeMove, sendNativeMove } from './network-local-movement.js';
import { movementInputPosition } from '../features/rendering/movement-animation.js';
import {
  cancelNetworkPlayerInput,
  captureNetworkPlayerInput,
  onNetworkPlayerInputRetired,
  scheduleNetworkPlayerInput,
} from './network-player-lifecycle.js';

const routes = new WeakMap();
const same = (a, b) => a?.x === b?.x && a?.y === b?.y;

export function stopNetworkAutoRoute(runtime) {
  const route = routes.get(runtime);
  if (!route) return false;
  route.stop();
  return true;
}

function progressAlong({ origin, dx, dy, steps }, position) {
  const x = position.x - origin.x;
  const y = position.y - origin.y;
  const travelled = x * dx + y * dy;
  return travelled > 0 && travelled <= steps && x === travelled * dx && y === travelled * dy ? travelled : 0;
}

function rebaseRoute(runtime, actor, plan) {
  const target = plan.at(-1);
  if (!target) return [];
  const world = runtime.state.world;
  const targetCell = world.地牢?.[target.y]?.[target.x];
  const types = runtime.data.单元格类型;
  const isStair = targetCell?.类型 === types.楼梯下楼 || targetCell?.类型 === types.楼梯上楼;
  const path = runtime.rules.pathfinding.广度优先搜索路径.call(
    void 0,
    actor.position.x,
    actor.position.y,
    target.x,
    target.y,
    50,
    true,
    false,
    false,
    !isStair,
  );
  const rebased = [];
  for (const point of path ?? []) {
    const room = world.房间地图?.[point.y]?.[point.x];
    if (room == null) break;
    rebased.push(point);
    if (room !== -1 && !actor.visitedRooms.has(room)) break;
  }
  if (rebased[0]?.x === actor.position.x && rebased[0]?.y === actor.position.y) rebased.shift();
  return rebased;
}

/** Advance the local route at walking speed. Only a committed position can consume waypoints. */
export function startNetworkAutoRoute(runtime, actor) {
  const game = runtime.state.game;
  let plan = game.moveQueue;
  let initialOrigin = { ...movementInputPosition(actor) };
  stopNetworkAutoRoute(runtime);
  if (!plan.length) return false;
  game.moveQueue = plan;

  const protocol = runtime.session.protocol;
  const inputCurrent = captureNetworkPlayerInput(runtime);
  const pending = [];
  const off = [];
  let queue = plan;
  let consumed = 0;
  let timer = null;
  const route = { stop };
  const current = () => routes.get(runtime) === route && queue === game.moveQueue && inputCurrent();
  function stop() {
    if (routes.get(runtime) !== route) return;
    routes.delete(runtime);
    if (timer !== null) cancelNetworkPlayerInput(runtime, 'interval', timer);
    for (const remove of off) remove();
    if (queue !== game.moveQueue) return;
    game.moveQueue = [];
    game.isAutoMoving = false;
    runtime.rules.renderer?.绘制?.();
  }
  function consume(end) {
    consumed = end;
    queue = game.moveQueue = plan.slice(end);
    if (!queue.length) stop();
  }
  function tick() {
    if (!current()) return stop();
    if (
      actor.attributes.允许移动 > 0 ||
      !canQueueNativeMove(runtime) ||
      protocol.pendingTypeCount('move', NATIVE_MOVE_WINDOW) !==
        pending.reduce((count, entry) => count + Number(protocol.isPending(entry.seq)), 0)
    )
      return;
    const tail = pending.at(-1);
    if (!tail && consumed === 0 && !same(movementInputPosition(actor), initialOrigin)) {
      if (protocol.pendingTypeCount('move') > 0 || actor.playerAnimation?.等待移动确认) return;
      const rebased = rebaseRoute(runtime, actor, plan);
      if (!rebased.length) return stop();
      plan = rebased;
      initialOrigin = { ...actor.position };
      queue = game.moveQueue = plan;
    }
    if (tail && !tail.endpoint) return;
    let start = tail?.end ?? consumed;
    if (start >= plan.length) return;
    const origin = tail?.endpoint ?? movementInputPosition(actor);
    let segment = selectRouteSegment(origin, plan, start);
    if (segment?.steps === 0 && !tail) {
      consume(start + 1);
      if (consumed >= plan.length) return;
      start = consumed;
      segment = selectRouteSegment(origin, plan, consumed);
    }
    if (!segment || segment.steps === 0) return stop();
    const { dx, dy, steps, origin: routeOrigin } = segment;
    const intent = { type: 'move', dx, dy, steps, routeOrigin };
    const endpoint = previewNativeMove(runtime, actor, origin, intent);
    if (!endpoint && tail) return;
    const record = {
      seq: protocol.lastSeq + 1,
      start,
      segment,
      endpoint,
      end: start + (endpoint ? progressAlong(segment, endpoint) : 0),
    };
    pending.push(record);
    try {
      if (sendNativeMove(runtime, intent)) return;
      const index = pending.indexOf(record);
      if (index >= 0) pending.splice(index, 1);
    } catch (error) {
      stop();
      runtime.platform.console?.warn?.('联机自动移动提交失败', error);
    }
  }
  function committed({ ackSeq }) {
    if (!current()) return stop();
    let last = null;
    while (pending[0]?.seq <= ackSeq) last = pending.shift();
    if (!last) return;
    const position = actor.position;
    if (last.endpoint && same(last.endpoint, position)) {
      consume(last.end);
      return;
    }
    // Boundary interactions may legitimately land a shorter segment. Any queued successor
    // uses the original predicted origin, so a changed landing terminates the path safely.
    const travelled = progressAlong(last.segment, position);
    if (!travelled || pending.length) return stop();
    consume(last.start + travelled);
  }

  routes.set(runtime, route);
  game.isAutoMoving = true;
  off.push(
    runtime.events.on('protocol:state', committed),
    runtime.events.on('protocol:rejected', ({ seq, code }) => {
      const index = pending.findIndex((entry) => entry.seq === seq);
      if (index < 0) return;
      if (code === 'QUEUE_FULL' && index === pending.length - 1) pending.pop();
      else stop();
    }),
    onNetworkPlayerInputRetired(runtime, stop),
  );
  timer = scheduleNetworkPlayerInput(runtime, 'interval', tick, runtime.state.input.移动间隔);
  tick();
  return true;
}
