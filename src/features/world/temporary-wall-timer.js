/** Advance a temporary wall's shared-world countdown. */
export function updateTemporaryWallTimer(timer) {
  const remainingTurns = timer.自定义数据.get('倒计时') - 1;
  timer.自定义数据.set('倒计时', remainingTurns);
  if (remainingTurns <= 0) timer.恢复墙壁();
}

/** Restore the cell before rebuilding walls, then remove every timer with this identity. */
export function restoreTemporaryWall(timer, ports) {
  const cell = ports.world.dungeon[timer.y]?.[timer.x];
  if (cell) {
    cell.背景类型 = timer.自定义数据.get('原背景类型');
    cell.关联物品 = null;
    cell.类型 = null;
    ports.rooms.generateWalls();
  }
  ports.world.allTimers = ports.world.allTimers.filter((entry) => entry.唯一标识 !== timer.唯一标识);
}
