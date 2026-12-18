import { shuffleInPlace } from '../../core/shuffle.js';

const placementInitializers = new WeakMap();

/** Constructor intent is native-only; restored/editor/split heads never acquire this hook. */
export function deferCentipedeBodyUntilPlaced(monster, initialize) {
  if (initialize == null) placementInitializers.delete(monster);
  else placementInitializers.set(monster, initialize);
}

/** Consume before invoking: nested placement or a one-cell body cannot initialize twice. */
export function finishCentipedeBodyPlacement(monster) {
  const initialize = placementInitializers.get(monster);
  if (!initialize) return;
  placementInitializers.delete(monster);
  return initialize();
}

function interpolateColor(startHex, endHex, factor) {
  const r1 = parseInt(startHex.slice(1, 3), 16);
  const g1 = parseInt(startHex.slice(3, 5), 16);
  const b1 = parseInt(startHex.slice(5, 7), 16);
  const r2 = parseInt(endHex.slice(1, 3), 16);
  const g2 = parseInt(endHex.slice(3, 5), 16);
  const b2 = parseInt(endHex.slice(5, 7), 16);
  const r = Math.round(r1 + (r2 - r1) * factor);
  const g = Math.round(g1 + (g2 - g1) * factor);
  const b = Math.round(b1 + (b2 - b1) * factor);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

export function generateCentipedeColor(random) {
  const letters = '0123456789ABCDEF';
  let color = '#';
  for (let i = 0; i < 6; i++) {
    color += letters[Math.floor(random() * 16)];
  }
  return color;
}

export function initializeCentipedeBody(monster, ports) {
  if (monster.身体部位.length > 0) return;

  const size = ports.getDungeonSize();
  if (
    !Number.isSafeInteger(size) ||
    size < 1 ||
    !Number.isSafeInteger(monster.x) ||
    !Number.isSafeInteger(monster.y) ||
    monster.x < 0 ||
    monster.x >= size ||
    monster.y < 0 ||
    monster.y >= size
  )
    return;
  const length =
    Number.isSafeInteger(monster.长度) && monster.长度 > 0 ? Math.min(monster.长度, size * size) : 1;
  const queue = [{ x: monster.x, y: monster.y, path: [{ x: monster.x, y: monster.y }] }];
  // Directed-edge admission bounds the original DFS to at most four entries per floor cell.
  // Per-path coordinates are a different domain: no path may revisit its head or a segment.
  const visitedEdges = new Set();
  let finalPath = queue[0].path;

  while (queue.length > 0) {
    const current = queue.pop();
    if (current.path.length > finalPath.length) finalPath = current.path;

    if (current.path.length >= length) {
      finalPath = current.path;
      break;
    }

    const directions = [
      { dx: 0, dy: -1 },
      { dx: 0, dy: 1 },
      { dx: -1, dy: 0 },
      { dx: 1, dy: 0 },
    ];
    shuffleInPlace(directions, () => ports.random());

    for (const { dx, dy } of directions) {
      const nextX = current.x + dx;
      const nextY = current.y + dy;
      const key = `${current.x},${current.y},${nextX},${nextY}`;

      if (
        nextX < 0 ||
        nextX >= size ||
        nextY < 0 ||
        nextY >= size ||
        visitedEdges.has(key) ||
        current.path.some((position) => position.x === nextX && position.y === nextY)
      )
        continue;

      if (
        ports.isPositionAvailable(nextX, nextY, false) &&
        ports.canMoveAdjacent(current.x, current.y, nextX, nextY)
      ) {
        visitedEdges.add(key);
        const nextPath = [...current.path, { x: nextX, y: nextY }];
        queue.push({ x: nextX, y: nextY, path: nextPath });
      }
    }
  }

  const headColor = monster.getRandomHexColor();
  const tailColor = monster.getRandomHexColor();

  let previousPart = monster;
  for (let i = 1; i < finalPath.length; i++) {
    const position = finalPath[i];
    const colorFactor = i / (finalPath.length - 1);
    const segmentColor = interpolateColor(headColor, tailColor, colorFactor);
    const part = ports.createPart({
      主体: monster,
      跟随: previousPart,
      x: position.x,
      y: position.y,
      基础生命值: monster.基础生命值,
      基础颜色: segmentColor,
    });
    part.当前生命值 = part.生命值;
    monster.身体部位.push(part);

    // A segment whose cell is taken (player, monster) was left unplaced and unlisted in v1535 but
    // still followed the head onto the grid, where saves skipped it and nothing could clear it
    // (bugfix audit centipede-unplaced-segment). The body now ends before it.
    if (ports.placePart(part, position.x, position.y) !== true) {
      monster.身体部位.pop();
      break;
    }
    previousPart = part;
  }
  monster.长度 = monster.身体部位.length + 1;
}
