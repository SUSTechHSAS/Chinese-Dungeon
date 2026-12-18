const CARDINAL_DIRECTIONS = [
  [0, 1],
  [0, -1],
  [1, 0],
  [-1, 0],
];

function isWaterOrBloodWater(ports, cell) {
  return (
    cell.环境 === ports.data.environmentTypes.water || cell.环境 === ports.data.environmentTypes.bloodWater
  );
}

export function generateWaterMonsters(ports) {
  const waterCells = [];
  for (let y = 0; y < ports.world.dungeonSize; y++) {
    for (let x = 0; x < ports.world.dungeonSize; x++) {
      if (
        isWaterOrBloodWater(ports, ports.world.dungeon[y][x]) &&
        ports.placement.positionAvailable.call(void 0, x, y, false)
      ) {
        waterCells.push({ x, y });
      }
    }
  }

  if (waterCells.length === 0) return;

  const processed = new Set();
  const groups = [];
  for (const point of waterCells) {
    const key = `${point.x},${point.y}`;
    if (processed.has(key)) continue;

    const group = [];
    const queue = [point];
    processed.add(key);
    while (queue.length > 0) {
      const current = queue.shift();
      group.push(current);

      for (const [dx, dy] of CARDINAL_DIRECTIONS) {
        const nextX = current.x + dx;
        const nextY = current.y + dy;
        const nextKey = `${nextX},${nextY}`;
        if (
          nextX >= 0 &&
          nextX < ports.world.dungeonSize &&
          nextY >= 0 &&
          nextY < ports.world.dungeonSize &&
          !processed.has(nextKey)
        ) {
          const cell = ports.world.dungeon[nextY][nextX];
          if (
            isWaterOrBloodWater(ports, cell) &&
            ports.placement.positionAvailable.call(void 0, nextX, nextY, false)
          ) {
            processed.add(nextKey);
            queue.push({ x: nextX, y: nextY });
          }
        }
      }
    }
    if (group.length >= 3) groups.push(group);
  }

  for (const group of groups) {
    if (ports.random() < 0.5) continue;
    const count = Math.min(group.length, Math.floor(ports.random() * 3) + 2);
    for (let index = 0; index < count; index++) {
      const position = group[Math.floor(ports.random() * group.length)];
      if (ports.placement.positionAvailable.call(void 0, position.x, position.y, false)) {
        const monster = new ports.types.waterMonster({
          x: position.x,
          y: position.y,
          强化: ports.random() < 0.1 + ports.world.currentFloor * 0.02,
        });
        ports.placement.placeMonster.call(void 0, monster, position.x, position.y);
      }
    }
  }
}

export function generateGlobalEnvironment(ports) {
  const environmentAttemptCount = Math.floor(ports.world.dungeonSize * ports.world.dungeonSize * 0.05);
  const environmentTypes = [
    ports.data.environmentTypes.water,
    ports.data.environmentTypes.grass,
    ports.data.environmentTypes.ice,
  ];
  if (ports.world.currentFloor >= 3) environmentTypes.push(ports.data.environmentTypes.lava);

  for (let index = 0; index < environmentAttemptCount; index++) {
    const x = Math.floor(ports.random() * ports.world.dungeonSize);
    const y = Math.floor(ports.random() * ports.world.dungeonSize);
    const cell = ports.world.dungeon[y]?.[x];

    const validBackground =
      (cell?.背景类型 === ports.data.cellTypes.corridor || cell?.背景类型 === ports.data.cellTypes.room) &&
      (ports.world.roomList.find((room) => room.id === ports.world.roomMap[y][x])?.类型 === '房间' ||
        ports.world.roomMap[y][x] === -1) &&
      ports.world.roomMap[y][x] != 0;

    if (cell && validBackground && !cell.环境 && !cell.关联物品 && !cell.关联怪物) {
      if (ports.random() < 0.3) {
        const selectedEnvironment = environmentTypes[Math.floor(ports.random() * environmentTypes.length)];
        ports.environment.generateEnvironmentCluster.call(void 0, x, y, selectedEnvironment);
      }
    }
  }

  const shrubAttemptCount = Math.floor(ports.world.dungeonSize * ports.world.dungeonSize * 0.08);
  for (let index = 0; index < shrubAttemptCount; index++) {
    const x = Math.floor(ports.random() * ports.world.dungeonSize);
    const y = Math.floor(ports.random() * ports.world.dungeonSize);
    const cell = ports.world.dungeon[y]?.[x];

    if (
      cell &&
      (cell.背景类型 === ports.data.cellTypes.corridor || cell.背景类型 === ports.data.cellTypes.room) &&
      !cell.关联物品 &&
      !cell.关联怪物
    ) {
      let spawnChance = 0;
      for (const [dx, dy] of CARDINAL_DIRECTIONS) {
        const neighbor = ports.world.dungeon[y + dy]?.[x + dx];
        if (neighbor && isWaterOrBloodWater(ports, neighbor) && cell.环境 === null) {
          spawnChance = 0.15;
          break;
        }
      }
      if (cell.环境 === ports.data.environmentTypes.grass) {
        spawnChance = 0.15;
        for (const [dx, dy] of CARDINAL_DIRECTIONS) {
          const neighbor = ports.world.dungeon[y + dy]?.[x + dx];
          if (neighbor && isWaterOrBloodWater(ports, neighbor)) {
            spawnChance = 1.0;
            break;
          }
        }
      }

      if (ports.random() < spawnChance) {
        const shrub = new ports.types.shrub({ 能否拾起: false });
        ports.placement.placeItem.call(void 0, shrub, x, y);
      }
    }
  }

  const flameAttemptCount = Math.floor(ports.world.dungeonSize * ports.world.dungeonSize * 0.12);
  for (let index = 0; index < flameAttemptCount; index++) {
    const x = Math.floor(ports.random() * ports.world.dungeonSize);
    const y = Math.floor(ports.random() * ports.world.dungeonSize);
    const cell = ports.world.dungeon[y]?.[x];

    if (
      cell &&
      (cell.背景类型 === ports.data.cellTypes.corridor || cell.背景类型 === ports.data.cellTypes.room) &&
      !cell.关联物品 &&
      !cell.关联怪物
    ) {
      let spawnChance = 0;
      for (const [dx, dy] of CARDINAL_DIRECTIONS) {
        const neighbor = ports.world.dungeon[y + dy]?.[x + dx];
        if (
          neighbor &&
          neighbor.环境 === ports.data.environmentTypes.lava &&
          cell.环境 !== ports.data.environmentTypes.lava
        ) {
          spawnChance = 0.15;
          break;
        }
      }

      if (ports.random() < spawnChance) {
        ports.placement.placeItem.call(void 0, new ports.types.flame({ 强化: true, 倒计时: 9999 }), x, y);
      }
    }
  }
}

export function generateEnvironmentCluster(ports, centerX, centerY, environmentType) {
  const queue = [{ x: centerX, y: centerY }];
  const visited = new Set([`${centerX},${centerY}`]);
  const targetSize = 5 + Math.floor(ports.random() * 8);
  let currentSize = 0;

  while (queue.length > 0 && currentSize < targetSize) {
    const { x, y } = queue.shift();
    const cell = ports.world.dungeon[y]?.[x];

    if (
      cell &&
      !cell.环境 &&
      (cell.背景类型 === ports.data.cellTypes.corridor || cell.背景类型 === ports.data.cellTypes.room) &&
      !cell.关联物品
    ) {
      cell.环境 = environmentType;
      currentSize++;

      for (const [dx, dy] of CARDINAL_DIRECTIONS) {
        const nextX = x + dx;
        const nextY = y + dy;
        const key = `${nextX},${nextY}`;
        if (
          nextX >= 0 &&
          nextX < ports.world.dungeonSize &&
          nextY >= 0 &&
          nextY < ports.world.dungeonSize &&
          !visited.has(key)
        ) {
          if (ports.random() < 0.7) {
            visited.add(key);
            queue.push({ x: nextX, y: nextY });
          }
        }
      }
    }
  }
}
