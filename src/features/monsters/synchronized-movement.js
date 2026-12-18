function invoke(getMethod, receiver, args) {
  return Reflect.apply(getMethod(), receiver, args);
}

function assertActor(actor, ports) {
  if (!actor || actor !== ports.actor)
    throw new TypeError('Synchronized monster movement actor does not match ports');
}

export function moveSynchronizedMonster(actor, monster, ports) {
  assertActor(actor, ports);
  if (monster.受伤冻结回合剩余 > 0) {
    monster.受伤冻结回合剩余--;
    return;
  }

  const targetPosition = ports.movement.getTargetPosition?.(monster) ?? actor.position;
  const currentDistance = Math.abs(monster.x - targetPosition.x) + Math.abs(monster.y - targetPosition.y);
  if (currentDistance <= 1) return;

  const moveOptions = [];
  const directions = [
    { dx: 0, dy: -1 },
    { dx: 0, dy: 1 },
    { dx: -1, dy: 0 },
    { dx: 1, dy: 0 },
  ];

  for (const { dx, dy } of directions) {
    const nextX = monster.x + dx;
    const nextY = monster.y + dy;
    if (nextX < 0 || nextX >= ports.world.dungeonSize || nextY < 0 || nextY >= ports.world.dungeonSize)
      continue;

    const nextDistance = Math.abs(nextX - targetPosition.x) + Math.abs(nextY - targetPosition.y);
    const targetCell = ports.world.dungeon[nextY]?.[nextX];
    if (
      nextDistance < currentDistance &&
      targetCell &&
      ![ports.data.wall, ports.data.lockedDoor].includes(targetCell.背景类型) &&
      !(targetCell.关联物品 && targetCell.关联物品.阻碍怪物) &&
      !targetCell.关联怪物 &&
      Reflect.apply(ports.effects.getAdjacentMoveCheck(actor), undefined, [
        monster.x,
        monster.y,
        nextX,
        nextY,
      ])
    ) {
      moveOptions.push({ dx, dy, nextDistance });
    }
  }

  if (moveOptions.length === 0) return;

  moveOptions.sort((a, b) => a.nextDistance - b.nextDistance);
  const bestMove = moveOptions[0];
  const oldX = monster.x;
  const oldY = monster.y;
  invoke(() => ports.monster.getRestoreBackground(monster), monster, []);
  monster.x += bestMove.dx;
  monster.y += bestMove.dy;
  invoke(() => ports.monster.getSavePositionType(monster), monster, [monster.x, monster.y]);
  ports.world.dungeon[monster.y][monster.x].类型 = ports.data.monsterCell;
  ports.world.dungeon[monster.y][monster.x].关联怪物 = monster;
  ports.world.monsterAnimationState.set(monster, {
    旧逻辑X: oldX,
    旧逻辑Y: oldY,
    目标逻辑X: monster.x,
    目标逻辑Y: monster.y,
    视觉X: oldX,
    视觉Y: oldY,
    动画开始时间: ports.effects.now(),
    正在动画: true,
  });

  const toggle = ports.world.dungeon[monster.y][monster.x].关联物品;
  if (toggle && ports.types.isToggle(toggle)) invoke(() => ports.monster.getUse(toggle), toggle, []);
}
