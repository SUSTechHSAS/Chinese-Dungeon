const directions = [
  { dx: 1, dy: 0, wall: '右', opposite: '左' },
  { dx: -1, dy: 0, wall: '左', opposite: '右' },
  { dx: 0, dy: 1, wall: '下', opposite: '上' },
  { dx: 0, dy: -1, wall: '上', opposite: '下' },
];

/** Chase follows an actor's distance map, with the original queue-width budget, not a depth limit. */
export function findMonsterPath(actor, monster, targetX, targetY, ports) {
  const { world, data, types, effects } = ports;
  const targetDistance = Math.floor(monster.攻击范围 / 2);
  let distances = null;
  let targetRing = null;
  if (targetX === actor.position.x && targetY === actor.position.y) {
    distances = actor.distanceMap;
    // The player's map is only rebuilt when the player moves. v1535 used it as is, so waiting right
    // after a floor change or entering a play-test indexed an empty or differently sized map and threw.
    const stale = distances?.length !== world.size || distances[actor.position.y]?.[actor.position.x] !== 0;
    if (stale) {
      distances = effects.getDistanceMap(actor).call(void 0, targetX, targetY);
      actor.distanceMap = distances;
    }
  } else if (effects.getTargetDistanceRing) {
    targetRing = effects.getTargetDistanceRing(actor, targetX, targetY, targetDistance);
  } else {
    distances = effects.getDistanceMap(actor).call(void 0, targetX, targetY);
  }
  if (
    targetRing?.has(monster.y * world.size + monster.x) ||
    (distances && distances[monster.y][monster.x] === targetDistance)
  ) {
    actor.trackingMonsterCount++;
    return [];
  }

  const open = [];
  const closed = new Uint8Array(world.size * world.size);
  const start = { x: monster.x, y: monster.y, g: 0, parent: null };
  open.push(start);
  closed[start.y * world.size + start.x] = 1;
  let head = 0;
  while (head < open.length) {
    const current = open[head++];
    if (
      targetRing?.has(current.y * world.size + current.x) ||
      (distances && distances[current.y][current.x] === targetDistance)
    ) {
      const path = [];
      let node = current;
      while (node.parent) {
        path.push(node);
        node = node.parent;
      }
      return path.reverse();
    }
    for (let index = 0; index < directions.length; index++) {
      const direction = directions[index];
      const x = current.x + direction.dx;
      const y = current.y + direction.dy;
      if (x < 0 || x >= world.size || y < 0 || y >= world.size) continue;
      const source = world.dungeon[current.y][current.x];
      const destination = world.dungeon[y][x];
      if (
        source.墙壁[direction.wall] ||
        destination.墙壁[direction.opposite] ||
        destination.背景类型 === data.cellTypes.墙壁 ||
        destination.背景类型 === data.cellTypes.上锁的门 ||
        (destination.关联物品?.类型 === '开关砖' && destination.关联物品?.阻碍怪物) ||
        open.length - head > monster.跟踪距离 ||
        destination.关联物品 instanceof types.smoke
      )
        continue;
      const movement = effects.getMoveDirection(actor).call(void 0, current.x, current.y, x, y);
      if (source.isChallengeOneWay && movement !== source.oneWayAllowedDirection) continue;
      if (destination.isOneWay && movement !== destination.oneWayAllowedDirection) continue;
      const key = y * world.size + x;
      if (!closed[key]) {
        closed[key] = 1;
        open.push({ x, y, g: current.g + 1, parent: current });
      }
    }
  }
  return null;
}

// Floor 5 uses its own generator even when the campaign's regular floors use 'default'.
export function isMazeFloor(world) {
  return world.地牢生成方式 === 'maze' || (world.当前层数 === 5 && world.房间列表?.length === 0);
}

export function monsterRouteBudget(range, maze) {
  return maze && range > 0 ? range + Math.min(48, range * 3) : range;
}

/** Adapt the shared A* result to the base monster's next-step path contract. */
export function findMonsterTargetPath(monster, targetX, targetY, ports) {
  const findAStarPath = ports.pathfinding.getAStarPath();
  const path = findAStarPath.call(void 0, monster.x, monster.y, targetX, targetY, monster.跟踪距离, monster);
  if (path?.length > 0) {
    path.shift();
    return path;
  }
  return null;
}

/** Escape uses visited-room policy and distance ranking, not the chase distance-map budget. */
export function findMonsterEscape(actor, monster, targetX, targetY, range, ports) {
  const { world, data, effects } = ports;
  let safest = null;
  const queue = [{ x: monster.x, y: monster.y, 距离: 0 }];
  const visited = new Uint8Array(world.size * world.size);
  visited[monster.y * world.size + monster.x] = 1;
  const startingRoom = world.roomMap[monster.y][monster.x];
  let head = 0;
  while (head < queue.length) {
    const current = queue[head++];
    const targetDistance = Math.abs(current.x - targetX) + Math.abs(current.y - targetY);
    const selfDistance = current.距离;
    if (
      selfDistance <= range &&
      targetDistance > Math.abs(monster.x - targetX) + Math.abs(monster.y - targetY)
    ) {
      const room = world.roomMap[current.y][current.x];
      if (
        room === startingRoom ||
        room === -1 ||
        ((world.visitedRooms ?? actor.visitedRooms).has(room) &&
          world.rooms[room]?.类型?.slice(0, 2) !== '隐藏')
      ) {
        if (Reflect.apply(effects.getPositionValid(actor, monster), monster, [current.x, current.y])) {
          if (!safest || targetDistance > safest.距离目标)
            safest = { x: current.x, y: current.y, 距离目标: targetDistance };
        }
      }
    }
    if (current.距离 >= range) continue;
    for (const { dx, dy } of directions) {
      const x = current.x + dx;
      const y = current.y + dy;
      if (x >= 0 && x < world.size && y >= 0 && y < world.size) {
        const key = y * world.size + x;
        if (visited[key]) continue;
        const source = world.dungeon[current.y]?.[current.x];
        const destination = world.dungeon[y]?.[x];
        const movement = effects.getMoveDirection(actor).call(void 0, current.x, current.y, x, y);
        if (source?.isChallengeOneWay && movement !== source.oneWayAllowedDirection) continue;
        // v1535 dereferenced a missing destination here and threw; it is now skipped below.
        if (destination?.isOneWay && movement !== destination.oneWayAllowedDirection) continue;
        if (
          source &&
          destination &&
          ![data.cellTypes.墙壁, data.cellTypes.上锁的门].includes(destination.背景类型) &&
          effects.getCanMove(actor).call(void 0, current.x, current.y, x, y) &&
          Reflect.apply(effects.getPositionValid(actor, monster), monster, [x, y])
        ) {
          visited[key] = 1;
          queue.push({ x, y, 距离: current.距离 + 1 });
        }
      }
    }
  }
  return safest;
}
