function cellAt(ports, x, y) {
  return ports.world.dungeon[y]?.[x];
}

function appendTimer(ports, item) {
  if (!ports.world.timers.includes(item)) ports.world.timers.push(item);
}

function placeObsidian(ports, x, y) {
  const obsidian = ports.types.createObsidian({});
  let placed = false;
  try {
    ports.placement.placeItem(obsidian, x, y);
    placed = cellAt(ports, x, y)?.关联物品 === obsidian;
    if (placed) appendTimer(ports, obsidian);
    return placed;
  } finally {
    // Constructors register their timer before placement. Never keep an unplaced timer,
    // nor discard a source that was physically placed before a presentation failure.
    if (!placed && cellAt(ports, x, y)?.关联物品 !== obsidian)
      ports.placement.discardUnplaced?.(obsidian, x, y);
  }
}

function clearLinkedInventoryItem(ports, item) {
  if (item?.唯一标识 == null) return;
  ports.world.destroyLinkedItem(item.唯一标识);
}

/** Advance one lava instance using the original distance-limited BFS order. */
export function updateMagma(item, ports) {
  let spreadCount = item.自定义数据.get('扩散计数') + 1;
  item.自定义数据.set('扩散计数', spreadCount);
  if (spreadCount % item.自定义数据.get('扩散间隔') !== 0) return;

  item.自定义数据.set(
    '当前扩散距离',
    Math.min(
      item.自定义数据.get('当前扩散距离') + 1,
      item.自定义数据.get('最大扩散距离') + (item.强化 ? 2 : 0),
    ),
  );

  const queue = [{ x: item.x, y: item.y, distance: 0 }];
  const visited = new Set([`${item.x},${item.y}`]);
  const newMagmaPositions = [];

  while (queue.length > 0) {
    const { x, y, distance } = queue.shift();
    if (distance >= item.自定义数据.get('当前扩散距离')) continue;

    for (const [dx, dy] of [
      [0, 1],
      [0, -1],
      [1, 0],
      [-1, 0],
    ]) {
      const nextX = x + dx;
      const nextY = y + dy;
      const key = `${nextX},${nextY}`;
      if (
        nextX < 0 ||
        nextX >= ports.world.size ||
        nextY < 0 ||
        nextY >= ports.world.size ||
        visited.has(key)
      )
        continue;

      visited.add(key);
      const neighbor = cellAt(ports, nextX, nextY);
      if (!neighbor) continue;

      if (neighbor.环境 === ports.data.environment.ice) {
        neighbor.环境 = ports.data.environment.water;
      } else if (neighbor.环境 === ports.data.environment.bloodIce) {
        neighbor.环境 = ports.data.environment.bloodWater;
      } else if (neighbor.环境 === ports.data.environment.water) {
        const previousItem = neighbor.关联物品;
        neighbor.环境 = null;
        let converted = false;
        try {
          converted = placeObsidian(ports, nextX, nextY);
        } finally {
          if (
            !converted &&
            cellAt(ports, nextX, nextY) === neighbor &&
            neighbor.环境 === null &&
            neighbor.关联物品 === previousItem
          )
            neighbor.环境 = ports.data.environment.water;
        }
      } else if (neighbor.环境 === ports.data.environment.bloodWater) {
        // Blood water remains a liquid barrier to lava.
      } else if (
        neighbor.背景类型 !== ports.data.cellType.wall &&
        !(neighbor.关联物品 instanceof ports.types.obsidian)
      ) {
        newMagmaPositions.push({ x: nextX, y: nextY });
        if (neighbor.关联物品) clearLinkedInventoryItem(ports, neighbor.关联物品);
        queue.push({ x: nextX, y: nextY, distance: distance + 1 });
      }
    }
  }

  newMagmaPositions.forEach(({ x, y }) => {
    const cell = cellAt(ports, x, y);
    if (cell) cell.环境 = ports.data.environment.magma;
  });
}
