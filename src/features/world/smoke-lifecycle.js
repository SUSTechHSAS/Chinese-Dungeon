/** Register a shared-world smoke item without acquiring a player actor. */
export function registerSmokeTimer(item, ports) {
  if (!ports.world.timers.some((timer) => timer.唯一标识 === item.唯一标识)) {
    ports.world.timers.push(item);
  }
}

/** Advance one smoke countdown and preserve the entity-owned removal call. */
export function updateSmoke(item, ports) {
  const remainingTurns = item.自定义数据.get('倒计时') - 1;
  item.自定义数据.set('倒计时', remainingTurns);
  if (remainingTurns <= 0) item.移除自身();
}

/** Remove the smoke cell only when it still owns that cell, then filter its timer identity. */
export function removeSmoke(item, ports) {
  if (item.x !== null && item.y !== null && ports.world.dungeon[item.y]?.[item.x]?.关联物品 === item) {
    const cell = ports.world.dungeon[item.y][item.x];
    cell.关联物品 = null;
    if (cell.类型 === ports.data.cellType.item) cell.类型 = null;
  }
  ports.world.timers = ports.world.timers.filter((entry) => entry !== item);
}
