import { getWorldActorNavigation } from './world-actor-targeting.js';
import { canMoveInStraightLine } from '../features/world/straight-line.js';
import { findGridPath, straightLinePath } from '../world/grid-search.js';
import { isWorldActorPresent } from './world-actor-presence.js';
import { isNativeAiName } from '../features/network/ai-identity.js';

/** Body movement uses the moving actor's equipment/exploration; external AI teammates are passable. */
export function createWorldActorMobilityTraversal(runtime, actor, check = () => {}) {
  const navigation = getWorldActorNavigation(runtime, actor);
  const valid = (x, y) =>
    Number.isInteger(x) &&
    Number.isInteger(y) &&
    x >= 0 &&
    y >= 0 &&
    x < runtime.state.world.地牢大小 &&
    y < runtime.state.world.地牢大小 &&
    Boolean(runtime.state.world.地牢[y]?.[x]);
  const edge = (x, y, nx, ny, unknown = false, allowOccupiedTarget = false) => {
    check();
    if (!valid(x, y) || !valid(nx, ny) || Math.max(Math.abs(nx - x), Math.abs(ny - y)) !== 1) return false;
    if (
      !allowOccupiedTarget &&
      runtime.players
        .list()
        .some(
          (body) =>
            body !== actor &&
            !isNativeAiName(body.id) &&
            isWorldActorPresent(runtime, body) &&
            body.position.x === nx &&
            body.position.y === ny,
        )
    )
      return false;
    const room = runtime.state.world.房间地图[ny]?.[nx];
    if (unknown && room !== 0 && room !== -1 && !actor.visitedRooms.has(room)) return false;
    const result = navigation.canMove(x, y, nx, ny, unknown);
    check();
    return result;
  };
  const pathAllowed = (start, path, count = path.length, unknown = false) => {
    check();
    let previous = start;
    for (let index = 0; index < count; index++) {
      const next = path[index];
      if (!next || !edge(previous.x, previous.y, next.x, next.y, unknown)) return false;
      previous = next;
    }
    return true;
  };
  const canMove = (x, y, nx, ny, unknown = false) => {
    check();
    if (!valid(x, y) || !valid(nx, ny)) return false;
    if (x === nx && y === ny) return true;
    return pathAllowed({ x, y }, straightLinePath(x, y, nx, ny).slice(1), undefined, unknown);
  };
  const straightPorts = {
    world: { getDungeonSize: () => runtime.state.world.地牢大小 },
    movement: { getFeasibility: () => edge },
  };
  return {
    valid,
    edge,
    canMove,
    pathAllowed,
    canMoveStraight: (...args) => canMoveInStraightLine(...args.slice(0, 4), args[4] ?? false, straightPorts),
    findPath(x, y, nx, ny, range, returnPath = false) {
      check();
      if (!valid(x, y) || !valid(nx, ny) || !Number.isSafeInteger(range) || range < 0)
        return returnPath ? [] : false;
      const path = findGridPath(
        { size: runtime.state.world.地牢大小, canTraverse: edge },
        x,
        y,
        nx,
        ny,
        range,
      );
      return returnPath ? path : path.length > 0;
    },
  };
}
