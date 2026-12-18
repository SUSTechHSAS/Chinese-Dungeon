import { shuffleInPlace } from '../../core/shuffle.js';
export function fillMaze(ports, startRegion) {
  let currentRegion = startRegion;
  for (let y = 1; y < ports.world.dungeonSize - 1; y += 4) {
    for (let x = 1; x < ports.world.dungeonSize - 1; x += 4) {
      if (ports.world.dungeon[y][x].背景类型 === ports.cellTypes.wall) {
        currentRegion++;
        ports.generation.growMazeTree.call(void 0, x, y, currentRegion);
      }
    }
  }
  return currentRegion;
}

export function growMazeTree(ports, startX, startY, regionId) {
  const cellStack = [];
  const carve = (x, y) => {
    if (x < 0 || x >= ports.world.dungeonSize || y < 0 || y >= ports.world.dungeonSize) return;
    ports.world.dungeon[y][x].背景类型 = ports.cellTypes.corridor;
    ports.world.roomMap[y][x] = regionId;
  };

  const carveBlock = (x, y) => {
    carve(x, y);
    carve(x + 1, y);
    carve(x, y + 1);
    carve(x + 1, y + 1);
  };

  carveBlock(startX, startY);
  cellStack.push({ x: startX, y: startY });

  while (cellStack.length > 0) {
    const currentCell = cellStack[cellStack.length - 1];
    const availableDirections = [];
    const directions = [
      { x: 0, y: -4 },
      { x: 0, y: 4 },
      { x: -4, y: 0 },
      { x: 4, y: 0 },
    ];
    shuffleInPlace(directions, () => ports.game.prng.call(void 0));

    for (const direction of directions) {
      const newX = currentCell.x + direction.x;
      const newY = currentCell.y + direction.y;
      if (
        newX > 0 &&
        newX < ports.world.dungeonSize - 1 &&
        newY > 0 &&
        newY < ports.world.dungeonSize - 1 &&
        ports.world.dungeon[newY][newX].背景类型 === ports.cellTypes.wall
      ) {
        availableDirections.push(direction);
      }
    }

    if (availableDirections.length > 0) {
      const selectedDirection = availableDirections[0];
      const connectionX = currentCell.x + selectedDirection.x / 2;
      const connectionY = currentCell.y + selectedDirection.y / 2;
      const neighborX = currentCell.x + selectedDirection.x;
      const neighborY = currentCell.y + selectedDirection.y;

      carveBlock(connectionX, connectionY);
      carveBlock(neighborX, neighborY);

      cellStack.push({ x: neighborX, y: neighborY });
    } else {
      cellStack.pop();
    }
  }
}
