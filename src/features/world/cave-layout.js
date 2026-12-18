export function initializeCaveMap(ports, wallChance) {
  for (let y = 0; y < ports.world.dungeonSize; y++) {
    for (let x = 0; x < ports.world.dungeonSize; x++) {
      if (x === 0 || x === ports.world.dungeonSize - 1 || y === 0 || y === ports.world.dungeonSize - 1) {
        ports.world.dungeon[y][x].背景类型 = ports.data.cellTypes.wall;
      } else {
        ports.world.dungeon[y][x].背景类型 =
          ports.random() < wallChance ? ports.data.cellTypes.wall : ports.data.cellTypes.corridor;
      }
    }
  }
}

export function iterateCaveCellularAutomaton(ports) {
  const newDungeon = ports.world.dungeon.map((row) =>
    row.map((cell) => new ports.types.cell(cell.x, cell.y)),
  );

  // The grid, size and cell types are read once per pass, not per neighbour through port getters
  // (bugfix audit cave-generation-speed).
  const dungeon = ports.world.dungeon;
  const size = ports.world.dungeonSize;
  const { wall, corridor } = ports.data.cellTypes;
  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      let wallCount = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          if (dungeon[y + dy][x + dx].背景类型 === wall) wallCount++;
        }
      }

      if (dungeon[y][x].背景类型 === wall) {
        newDungeon[y][x].背景类型 = wallCount < 4 ? corridor : wall;
      } else {
        newDungeon[y][x].背景类型 = wallCount >= 5 ? wall : corridor;
      }
    }
  }
  ports.world.dungeon = newDungeon;
}

export function findCaveRegions(ports, targetType) {
  const regions = [];
  const size = ports.world.dungeonSize;
  const dungeon = ports.world.dungeon;
  // Visited cells by index, and an indexed queue instead of shift(); region order is unchanged.
  const visited = new Uint8Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!visited[y * size + x] && dungeon[y][x].背景类型 === targetType) {
        const region = [];
        const queue = [{ x, y }];
        visited[y * size + x] = 1;

        for (let head = 0; head < queue.length; head++) {
          const current = queue[head];
          region.push(current);

          const directions = [
            [0, 1],
            [0, -1],
            [1, 0],
            [-1, 0],
          ];
          for (const [dx, dy] of directions) {
            const neighborX = current.x + dx;
            const neighborY = current.y + dy;

            if (
              neighborX >= 0 &&
              neighborX < size &&
              neighborY >= 0 &&
              neighborY < size &&
              !visited[neighborY * size + neighborX] &&
              dungeon[neighborY][neighborX].背景类型 === targetType
            ) {
              visited[neighborY * size + neighborX] = 1;
              queue.push({ x: neighborX, y: neighborY });
            }
          }
        }
        regions.push(region);
      }
    }
  }
  return regions;
}

export function connectCaves(ports, caveA, caveB) {
  let nearestA = null;
  let nearestB = null;
  let shortestDistance = Infinity;

  for (const pointA of caveA) {
    for (const pointB of caveB) {
      const distance = Math.pow(pointA.x - pointB.x, 2) + Math.pow(pointA.y - pointB.y, 2);
      if (distance < shortestDistance) {
        shortestDistance = distance;
        nearestA = pointA;
        nearestB = pointB;
      }
    }
  }

  if (nearestA && nearestB) {
    const path = ports.effects.getStraightLine().call(void 0, nearestA.x, nearestA.y, nearestB.x, nearestB.y);
    path.forEach((point) => {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const tunnelX = point.x + dx;
          const tunnelY = point.y + dy;
          if (
            tunnelX >= 0 &&
            tunnelX < ports.world.dungeonSize &&
            tunnelY >= 0 &&
            tunnelY < ports.world.dungeonSize
          ) {
            ports.world.dungeon[tunnelY][tunnelX].背景类型 = ports.data.cellTypes.corridor;
          }
        }
      }
    });
  }
}

export function processCaveConnectivity(ports) {
  const caves = ports.caveRules.findRegions.call(void 0, ports.data.cellTypes.corridor);
  const wallRegions = ports.caveRules.findRegions.call(void 0, ports.data.cellTypes.wall);

  caves.forEach((cave) => {
    if (cave.length < 9) {
      cave.forEach((point) => {
        ports.world.dungeon[point.y][point.x].背景类型 = ports.data.cellTypes.wall;
      });
    }
  });

  const finalCaves = ports.caveRules.findRegions.call(void 0, ports.data.cellTypes.corridor);
  if (finalCaves.length === 0) return { 主洞穴: null, 所有洞穴: [] };

  finalCaves.sort((a, b) => b.length - a.length);
  const mainCave = finalCaves[0];
  for (let i = 1; i < finalCaves.length; i++) {
    ports.caveRules.connectCaves.call(void 0, mainCave, finalCaves[i]);
  }

  return { 主洞穴: mainCave, 所有洞穴: finalCaves };
}
