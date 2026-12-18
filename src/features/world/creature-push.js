/** Push an occupying creature in the legacy deterministic neighbor order. */
export function pushCreature(x, y, ports) {
  const cell = ports.world.dungeon[y]?.[x];
  if (!cell || !cell.关联怪物) return;

  const monster = cell.关联怪物;
  if (monster.固定位置) return;
  const directions = [
    [0, -1],
    [0, 1],
    [-1, 0],
    [1, 0],
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];

  for (const [dx, dy] of directions) {
    const newX = x + dx;
    const newY = y + dy;
    const targetCell = ports.world.dungeon[newY]?.[newX];
    if (ports.placement.getPositionAvailable().call(void 0, newX, newY, false)) {
      monster.恢复背景类型();
      monster.x = newX;
      monster.y = newY;
      monster.处理地形效果();
      monster.保存新位置类型(newX, newY);
      ports.world.dungeon[newY][newX].类型 = ports.cellTypes.monster;
      ports.world.dungeon[newY][newX].关联怪物 = monster;
      ports.notifications
        .getAddLog()
        .call(void 0, `${monster.类型} 被砖块顶到了 (${newX}, ${newY})!`, '信息');
      ports.world.monsterAnimationState.set(monster, {
        旧逻辑X: x,
        旧逻辑Y: y,
        目标逻辑X: newX,
        目标逻辑Y: newY,
        视觉X: x,
        视觉Y: y,
        动画开始时间: ports.now(),
        正在动画: true,
      });
      return;
    }
    void targetCell;
  }
}
