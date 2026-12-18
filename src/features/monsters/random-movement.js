/** Select and commit one legal blind-status step, retaining its distinct commit order. */
export function moveMonsterRandomly(monster, ports) {
  const directions = [
    { dx: 0, dy: -1 },
    { dx: 0, dy: 1 },
    { dx: -1, dy: 0 },
    { dx: 1, dy: 0 },
    { dx: -1, dy: -1 },
    { dx: 1, dy: -1 },
    { dx: -1, dy: 1 },
    { dx: 1, dy: 1 },
  ];
  const availableDirections = directions.filter(({ dx, dy }) => {
    const x = monster.x + dx;
    const y = monster.y + dy;
    const canMove = ports.movement.getFeasibility();
    if (!Reflect.apply(canMove, undefined, [monster.x, monster.y, x, y])) return false;
    const isAvailable = ports.placement.getAvailability();
    return Reflect.apply(isAvailable, undefined, [x, y, false]);
  });

  if (availableDirections.length > 0) {
    const direction = availableDirections[Math.floor(ports.random() * availableDirections.length)];
    const x = monster.x + direction.dx;
    const y = monster.y + direction.dy;
    const oldX = monster.x;
    const oldY = monster.y;

    if (ports.restoreBackground) ports.restoreBackground(monster);
    else Reflect.apply(monster.恢复背景类型, monster, []);
    monster.x = x;
    monster.y = y;
    if (ports.savePosition) ports.savePosition(monster, x, y);
    else Reflect.apply(monster.保存新位置类型, monster, [x, y]);
    ports.world.getCell(y, x).类型 = ports.data.getMonsterCellType();
    ports.world.getCell(y, x).关联怪物 = monster;
    if (ports.terrainEffect) ports.terrainEffect(monster);
    else Reflect.apply(monster.处理地形效果, monster, []);

    ports.world.getMonsterAnimations().set(monster, {
      旧逻辑X: oldX,
      旧逻辑Y: oldY,
      目标逻辑X: monster.x,
      目标逻辑Y: monster.y,
      视觉X: oldX,
      视觉Y: oldY,
      动画开始时间: ports.getNow(),
      正在动画: true,
    });
  }
}
