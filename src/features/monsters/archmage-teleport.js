const directions = [
  { dx: 1, dy: 0, currentWall: '右', targetWall: '左' },
  { dx: -1, dy: 0, currentWall: '左', targetWall: '右' },
  { dx: 0, dy: 1, currentWall: '下', targetWall: '上' },
  { dx: 0, dy: -1, currentWall: '上', targetWall: '下' },
];

function findReachablePositions(actor, monster, ports) {
  const positions = [];
  const queue = [{ x: monster.x, y: monster.y, distance: 0 }];
  const visited = new Set([`${monster.x},${monster.y} `]);

  while (queue.length > 0) {
    const current = queue.shift();

    if (
      current.distance >= 5 &&
      current.distance <= 10 &&
      ports.world.visitedRooms.has(ports.world.roomMap[current.y][current.x])
    ) {
      positions.push({ x: current.x, y: current.y });
    }

    if (current.distance > 10) continue;

    for (const { dx, dy, currentWall, targetWall } of directions) {
      const x = current.x + dx;
      const y = current.y + dy;
      const key = `${x},${y} `;

      if (x < 0 || x >= ports.world.dungeonSize || y < 0 || y >= ports.world.dungeonSize) continue;

      const currentCell = ports.world.dungeon[current.y][current.x];
      const targetCell = ports.world.dungeon[y][x];
      if (currentCell.墙壁[currentWall] || targetCell.墙壁[targetWall]) continue;
      if ([ports.data.cellTypes.wall, ports.data.cellTypes.lockedDoor].includes(targetCell.背景类型))
        continue;

      if (!visited.has(key)) {
        const isLegal = ports.entity.getPositionLegal(actor, monster);
        if (Reflect.apply(isLegal, monster, [x, y])) {
          visited.add(key);
          queue.push({ x, y, distance: current.distance + 1 });
        }
      }
    }
  }

  return positions;
}

function callMonster(actor, monster, selector, args = []) {
  const method = selector(actor, monster);
  return Reflect.apply(method, monster, args);
}

/** Preserve the frozen BFS ordering and partial landing settlement on failure. */
export function castArchmageTeleport(actor, monster, ports) {
  if (actor !== ports.actor) throw new TypeError('Archmage teleport actor does not match ports');
  if (monster.技能冷却.传送术 > 0) return;

  const reachable = findReachablePositions(actor, monster, ports);
  const oldX = monster.x;
  const oldY = monster.y;
  if (reachable.length === 0) return;

  const destination = reachable[Math.floor(ports.effects.getRandom(actor).call(void 0) * reachable.length)];
  callMonster(actor, monster, ports.entity.getRestoreBackground, []);
  callMonster(actor, monster, ports.entity.getSaveNewPosition, [destination.x, destination.y]);
  monster.x = destination.x;
  monster.y = destination.y;
  ports.world.dungeon[monster.y][monster.x].类型 = ports.data.cellTypes.monster;
  ports.world.dungeon[monster.y][monster.x].关联怪物 = monster;
  ports.effects.getLog(actor).call(void 0, `${monster.类型} 使用了传送术!`, '信息');
  monster.技能冷却.传送术 = 7;
  callMonster(actor, monster, ports.entity.getTerrainEffect, []);
  ports.world.monsterAnimations.set(monster, {
    旧逻辑X: oldX,
    旧逻辑Y: oldY,
    目标逻辑X: monster.x,
    目标逻辑Y: monster.y,
    视觉X: oldX,
    视觉Y: oldY,
    动画开始时间: ports.effects.getNow(actor).call(void 0),
    正在动画: true,
  });
}
