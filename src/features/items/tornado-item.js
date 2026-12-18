/** Shared-world lifecycle and explicit player-contact rules for tornado items. */
export const id = 'features/items/tornado-item';

export function removeTornadoItem(item, ports) {
  if (item.x !== null && item.y !== null && ports.world.dungeon[item.y]?.[item.x]?.关联物品 === item) {
    const cell = ports.world.dungeon[item.y][item.x];
    cell.关联物品 = null;
    if (cell.类型 === ports.data.itemCellType) cell.类型 = null;
  }
  ports.world.timers = ports.world.timers.filter((entry) => entry !== item);
  ports.effects.draw();
}

export function triggerTornadoItem(item, ports) {
  item.移除自身();
}

export function updateTornadoItem(item, ports) {
  const remainingTurns = item.自定义数据.get('倒计时');
  if (remainingTurns <= 0) {
    item.触发爆炸();
    return;
  }
  item.自定义数据.set('倒计时', remainingTurns - 1);
}

export function collectTornadoItem(enterer, item, actor, ports) {
  if (enterer !== '玩家') return;
  ports.actor.createStun(actor, item);
  return false;
}
