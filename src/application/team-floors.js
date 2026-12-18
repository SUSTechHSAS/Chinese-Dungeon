import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';
import { hasWorldActorDialogue } from './world-actor-dialogue.js';

/**
 * Floors with several players (application/world-actors.js). The team changes floor together:
 *   - by stairs, only once every player (downed ones included, so they have to be revived first)
 *     stands on or next to the stairs being used; until then the floor stays and the players are
 *     told who is missing (`team:waiting`);
 *   - any floor change (stairs, wormhole, respawn) brings the other players along: they arrive on
 *     the free cells nearest to the local player's arrival.
 * With one player there is nothing to wait for and nobody to bring.
 */
function otherPlayers(runtime) {
  return (runtime.players?.list() ?? []).filter((actor) => isWorldActor(runtime, actor));
}

const near = (stairs, position) =>
  Math.max(Math.abs(stairs.x - position.x), Math.abs(stairs.y - position.y)) <= 1;

/** Stairs of the kind leading to `targetFloor`, on the current floor. */
function stairsTowards(runtime, targetFloor) {
  const world = runtime.state.world;
  const types = runtime.data.单元格类型;
  const wanted = targetFloor > world.当前层数 ? types.楼梯下楼 : types.楼梯上楼;
  const found = [];
  for (let y = 0; y < world.地牢大小; y++)
    for (let x = 0; x < world.地牢大小; x++) if (world.地牢[y]?.[x]?.类型 === wanted) found.push({ x, y });
  return found;
}

/**
 * Whether a stairs change to `targetFloor` may happen now. When it may not, the local player is
 * told who is missing and `team:waiting` carries the ids for whoever relays the world.
 */
export function teamReadyForStairs(runtime, targetFloor) {
  const others = otherPlayers(runtime);
  const talking = others.filter((actor) => hasWorldActorDialogue(runtime, actor));
  if (talking.length) {
    runtime.events?.emit?.('team:waiting', { floor: targetFloor, missing: talking.map((actor) => actor.id) });
    return false;
  }
  if (others.length === 0) return true;
  const everyone = [getLocalActor(runtime), ...others];
  const stairs = stairsTowards(runtime, targetFloor);
  // The stairs someone is standing on; failing that, the ones the most players are next to.
  const standing = stairs.find((cell) =>
    everyone.some((actor) => actor.position.x === cell.x && actor.position.y === cell.y),
  );
  const target =
    standing ??
    stairs
      .map((cell) => [cell, everyone.filter((actor) => near(cell, actor.position)).length])
      .sort((a, b) => b[1] - a[1])[0]?.[0];
  const missing = target ? everyone.filter((actor) => !near(target, actor.position)) : everyone;
  if (missing.length === 0) return true;
  const names = missing.map((actor) => (actor === getLocalActor(runtime) ? '你' : actor.id));
  runtime.rules.notifications.显示通知.call(
    void 0,
    `全队到齐楼梯才能换层，还差：${names.join('、')}`,
    '警告',
  );
  runtime.events?.emit?.('team:waiting', { floor: targetFloor, missing: missing.map((actor) => actor.id) });
  return false;
}

/** After a floor change: the other players on the free cells nearest to the local player. */
export function bringTeamAlong(runtime) {
  const others = otherPlayers(runtime);
  if (others.length === 0) return;
  const world = runtime.state.world;
  const size = world.地牢大小;
  const local = getLocalActor(runtime).position;
  const canStep = runtime.rules.movement.检查移动可行性;
  const taken = new Set([`${local.x},${local.y}`]);
  const free = (x, y) => {
    const cell = world.地牢[y]?.[x];
    return (
      cell &&
      !taken.has(`${x},${y}`) &&
      !cell.关联怪物 &&
      cell.背景类型 !== runtime.data.单元格类型.墙壁 &&
      canStep.call(void 0, x, y, x, y)
    );
  };
  const seen = new Set([`${local.x},${local.y}`]);
  const queue = [{ x: local.x, y: local.y }];
  const spots = [];
  for (let head = 0; head < queue.length && spots.length < others.length; head++) {
    const { x, y } = queue[head];
    if (head > 0 && free(x, y)) {
      spots.push({ x, y });
      taken.add(`${x},${y}`);
    }
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= size || ny >= size || seen.has(`${nx},${ny}`)) continue;
      seen.add(`${nx},${ny}`);
      if (canStep.call(void 0, x, y, nx, ny)) queue.push({ x: nx, y: ny });
    }
  }
  others.forEach((actor, index) => {
    const spot = spots[index] ?? local;
    actor.position.x = spot.x;
    actor.position.y = spot.y;
    // A new floor: what the player had explored was on the old one.
    actor.revealedCells = new Set();
  });
  runtime.events?.emit?.('team:arrived', {
    floor: world.当前层数,
    players: others.map((actor) => ({ id: actor.id, x: actor.position.x, y: actor.position.y })),
  });
}
