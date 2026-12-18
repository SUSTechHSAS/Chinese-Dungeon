/** Grid algorithms depend only on bounds and a directed edge policy, never game state. */
const directions = [
  [0, -1],
  [0, 1],
  [-1, 0],
  [1, 0],
];

function isWithinGrid(size, x, y) {
  return (
    Number.isSafeInteger(size) &&
    size > 0 &&
    Number.isSafeInteger(x) &&
    Number.isSafeInteger(y) &&
    x >= 0 &&
    x < size &&
    y >= 0 &&
    y < size
  );
}

function* walkGrid({ size, canTraverse }, startX, startY, maxSteps) {
  if (!isWithinGrid(size, startX, startY)) return;
  const queue = [{ x: startX, y: startY, distance: 0, parent: null }];
  const visited = new Set([startY * size + startX]);
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    yield current;
    if (current.distance >= maxSteps) continue;

    for (const [dx, dy] of directions) {
      const x = current.x + dx;
      const y = current.y + dy;
      if (x < 0 || x >= size || y < 0 || y >= size) continue;
      const key = y * size + x;
      if (visited.has(key) || !canTraverse(current.x, current.y, x, y)) continue;
      visited.add(key);
      queue.push({ x, y, distance: current.distance + 1, parent: current });
    }
  }
}

/** Includes the starting cell; equal-length routes use up, down, left, right order. */
export function findGridPath(grid, startX, startY, endX, endY, maxSteps) {
  if (!isWithinGrid(grid.size, endX, endY)) return [];
  for (const current of walkGrid(grid, startX, startY, maxSteps)) {
    if (current.x !== endX || current.y !== endY) continue;
    const path = [];
    for (let node = current; node; node = node.parent) path.push({ x: node.x, y: node.y });
    return path.reverse();
  }
  return [];
}

export function reachableGridCells(grid, startX, startY, maxSteps) {
  return Array.from(walkGrid(grid, startX, startY, maxSteps), ({ x, y }) => ({ x, y }));
}

/** The legacy rounded DDA line includes both endpoints, including a zero-length line. */
export function straightLinePath(startX, startY, endX, endY) {
  const path = [];
  const dx = endX - startX;
  const dy = endY - startY;
  const steps = Math.max(Math.abs(dx), Math.abs(dy));
  const xIncrement = steps === 0 ? 0 : dx / steps;
  const yIncrement = steps === 0 ? 0 : dy / steps;
  let x = startX;
  let y = startY;
  for (let step = 0; step <= steps; step++) {
    path.push({ x: Math.round(x), y: Math.round(y) });
    x += xIncrement;
    y += yIncrement;
  }
  return path;
}
