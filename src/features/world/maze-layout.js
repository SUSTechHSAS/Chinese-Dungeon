import { shuffleInPlace } from '../../core/shuffle.js';
export function createMazeGrid(ports, size) {
  const grid = Array(size)
    .fill(1)
    .map(() => Array(size).fill(1));
  const stack = [];
  const startX = 1;
  const startY = 1;
  grid[startY][startX] = 0;
  stack.push({ x: startX, y: startY });

  while (stack.length > 0) {
    const current = stack.pop();
    const neighbors = [];
    const directions = [
      [0, 2],
      [0, -2],
      [2, 0],
      [-2, 0],
    ];
    shuffleInPlace(directions, () => ports.random());

    for (const [directionX, directionY] of directions) {
      const nextX = current.x + directionX;
      const nextY = current.y + directionY;
      if (nextX > 0 && nextX < size - 1 && nextY > 0 && nextY < size - 1 && grid[nextY][nextX] === 1) {
        neighbors.push({
          x: nextX,
          y: nextY,
          wallX: current.x + directionX / 2,
          wallY: current.y + directionY / 2,
        });
      }
    }

    if (neighbors.length > 0) {
      stack.push(current);
      const selected = neighbors[0];
      grid[selected.wallY][selected.wallX] = 0;
      grid[selected.y][selected.x] = 0;
      stack.push({ x: selected.x, y: selected.y });
    }
  }

  return { grid, startX, startY };
}

export function stampMazeCorridors(ports, grid, passageWidth, offsetX, offsetY) {
  for (let gridY = 0; gridY < grid.length; gridY++) {
    for (let gridX = 0; gridX < grid[gridY].length; gridX++) {
      if (grid[gridY][gridX] === 0) {
        for (let deltaY = 0; deltaY < passageWidth; deltaY++) {
          for (let deltaX = 0; deltaX < passageWidth; deltaX++) {
            const x = gridX * passageWidth + deltaX + offsetX;
            const y = gridY * passageWidth + deltaY + offsetY;
            if (ports.world.地牢[y]?.[x]) ports.world.地牢[y][x].背景类型 = ports.cellTypes.corridor;
          }
        }
      }
    }
  }
}
