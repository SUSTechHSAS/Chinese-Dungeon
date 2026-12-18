function requireActor(actor, ports) {
  if (!actor || typeof ports.assertActor !== 'function')
    throw new TypeError('Obsidian workflow requires an explicit actor');
  ports.assertActor(actor);
}

function cellAt(ports, x, y) {
  return ports.world.dungeon[y]?.[x];
}

export function removeObsidian(item, ports) {
  ports.world.beginRemoval?.(item);
  if (item.x !== null && item.y !== null) {
    const cell = cellAt(ports, item.x, item.y);
    if (cell?.关联物品 === item) {
      cell.关联物品 = null;
      if (cell.类型 === ports.data.cellType.item) cell.类型 = null;
    }
  }
  ports.world.timers = ports.world.timers.filter((timer) => timer !== item);
  ports.effects.draw();
}

function findPlacement(actor, ports) {
  return ports.generation.findPlacement(actor, actor.position.x, actor.position.y);
}

export function useObsidianBlock(item, actor, ports) {
  requireActor(actor, ports);
  if (!item.能否拾起) return false;
  const target = findPlacement(actor, ports);
  if (!target) {
    ports.effects.notify('周围没有可以放置黑曜石块的地方。', '警告');
    return false;
  }

  const placed = ports.types.createObsidian({ 能否拾起: false });
  if (!ports.placement.placeItem(placed, target.x, target.y)) return false;
  // Native terrain constructors already register themselves. One instance gets one tick.
  if (!ports.world.timers.includes(placed)) ports.world.timers.push(placed);
  item.堆叠数量--;
  ports.inventory.commitConsumption?.(actor, item);
  if (item.堆叠数量 <= 0) ports.inventory.destroy(actor, item.唯一标识, true);
  ports.effects.notify('你放置了一块黑曜石。', '成功');
  ports.effects.refreshInventory();
  ports.effects.refreshEquipment();
  return true;
}

export function tryInteractObsidian(item, actor, ports) {
  requireActor(actor, ports);
  if (item.能否拾起) return false;

  const required = ports.actorCapabilities.canBreakWalls(actor) ? 1 : 5;
  const current = item.自定义数据.get('互动次数') + 1;
  item.自定义数据.set('互动次数', current);
  ports.interaction?.commitProgress?.(actor, item, current);
  if (current >= required) {
    const collected = ports.inventory.collect(actor, ports.types.createObsidian({ 能否拾起: true }), true);
    if (collected) {
      removeObsidian(item, ports);
      ports.effects.notify('成功收集了黑曜石！', '成功');
      return true;
    }
    ports.effects.notify('背包已满，无法收集黑曜石！', '错误');
    item.自定义数据.set('互动次数', current - 1);
    ports.interaction?.commitProgress?.(actor, item, current - 1);
    return false;
  }

  ports.effects.notify(`正在开采黑曜石... (${current}/${required})`, '信息');
  ports.turns.process(actor);
  return true;
}

export function updateObsidian(item, ports) {
  if (item.能否拾起) return;
  let contactTurns = item.自定义数据.get('怪物接触回合');
  let adjacentMonster = false;
  for (const [dx, dy] of [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
  ]) {
    if (cellAt(ports, item.x + dx, item.y + dy)?.关联怪物) {
      adjacentMonster = true;
      break;
    }
  }
  if (adjacentMonster) {
    contactTurns++;
    item.自定义数据.set('怪物接触回合', contactTurns);
  }
  if (contactTurns >= 5) {
    removeObsidian(item, ports);
    ports.effects.notify('黑曜石被怪物摧毁了！', '警告');
  }
}
