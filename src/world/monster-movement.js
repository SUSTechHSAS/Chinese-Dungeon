/** Commit one already-approved monster step to shared grid and animation state. */
export function moveMonsterOnGrid(monster, oldX, oldY, x, y, ports, afterGridCommit) {
  if (ports.restoreBackground) ports.restoreBackground(monster);
  else monster.恢复背景类型();
  if (ports.savePosition) ports.savePosition(monster, x, y);
  else monster.保存新位置类型(x, y);
  monster.x = x;
  monster.y = y;
  ports.getWorld().地牢[y][x].类型 = ports.getCellTypes().怪物;
  ports.getWorld().地牢[y][x].关联怪物 = monster;
  afterGridCommit?.();
  // A landing effect can kill, transform or displace the mover before animation is recorded.
  if (monster.当前生命值 <= 0 || ports.getWorld().地牢[y]?.[x]?.关联怪物 !== monster) return;
  ports.getWorld().怪物动画状态.set(monster, {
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
