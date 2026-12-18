function unregisterCellItem(ports, cell) {
  const timers = ports.world.所有计时器.filter(
    (timer) => timer.唯一标识.toString() !== cell.关联物品?.唯一标识.toString(),
  );
  ports.world.所有计时器 = timers;
  const portals = ports.world.所有传送门.filter(
    (item) => item.唯一标识.toString() !== cell.关联物品?.唯一标识.toString(),
  );
  ports.world.所有传送门 = portals;
}

function removeCentipede(ports, monster) {
  if (monster instanceof ports.types.蜈蚣怪物) {
    monster?.身体部位?.forEach((part) => {
      part.移除自身(true);
    });
    monster.移除自身();
  } else if (monster instanceof ports.types.蜈蚣部位) {
    monster?.主体?.身体部位?.forEach((part) => {
      part.移除自身(true);
    });
    monster.主体?.移除自身();
  }
}

/** Deletion destroys an owned inventory item and filters against the live cell monster. */
export function deleteEditorCellContents(ports, cell, x, y) {
  if (cell.关联物品 || cell.关联怪物) {
    if (cell.关联物品) {
      unregisterCellItem(ports, cell);
      if (cell.关联物品.唯一标识 && ports.actor.inventory.has(cell.关联物品.唯一标识)) {
        Reflect.apply(ports.effects.getDestroyItem(ports.actor), undefined, [cell.关联物品.唯一标识, true]);
      }
      cell.关联物品 = null;
    }
    if (cell.关联怪物) {
      const existing = cell.关联怪物;
      removeCentipede(ports, existing);
      const monsters = ports.world.所有怪物.filter((monster) => monster !== cell.关联怪物);
      ports.world.所有怪物 = monsters;
      cell.关联怪物 = null;
    }
    cell.类型 = null;
  } else {
    Reflect.apply(ports.effects.getResetCell(ports.actor), undefined, [x, y]);
  }
  Reflect.apply(ports.effects.getSaveHistoryAsync(ports.actor), undefined, []);
}

/** Monster replacement removes compound bodies but filters by the captured replaced instance. */
export function prepareEditorMonsterPlacement(ports, cell, existingMonster, existingItem) {
  if (existingMonster) {
    removeCentipede(ports, existingMonster);
    const monsters = ports.world.所有怪物.filter((monster) => monster !== existingMonster);
    ports.world.所有怪物 = monsters;
  }
  if (existingItem && existingItem.阻碍怪物) {
    unregisterCellItem(ports, cell);
    cell.关联物品 = null;
  }
  cell.关联怪物 = null;
  Reflect.apply(ports.effects.getSaveHistoryAsync(ports.actor), undefined, []);
}

/** Item replacement never invokes the delete tool's inventory or compound-body lifecycle. */
export function prepareEditorItemPlacement(ports, selected, cell, existingMonster, existingItem) {
  if (existingMonster && selected.阻碍怪物) {
    const monsters = ports.world.所有怪物.filter((monster) => monster !== existingMonster);
    ports.world.所有怪物 = monsters;
    cell.关联怪物 = null;
    ports.clearMonsterFlag = true;
  }
  if (existingItem) {
    unregisterCellItem(ports, cell);
    cell.关联物品 = null;
  }
  Reflect.apply(ports.effects.getSaveHistoryAsync(ports.actor), undefined, []);
}

function createEditorItem(ports, selected) {
  if (selected instanceof ports.types.传送带 && ports.lastPlaced.conveyor) {
    const direction = ports.lastPlaced.conveyor.自定义数据.get('方向') || 'E';
    return new ports.types.传送带({ 数据: { 方向: direction } });
  } else if (selected instanceof ports.types.箭头 && ports.lastPlaced.arrow) {
    const direction = ports.lastPlaced.arrow.自定义数据.get('方向') || 'E';
    return new ports.types.箭头({ 数据: { 方向: direction } });
  } else if (selected instanceof ports.types.开关脉冲器 && ports.lastPlaced.pulser) {
    const cooldown = ports.lastPlaced.pulser.自定义数据.get('冷却回合') || 1;
    return new ports.types.开关脉冲器({ 方向: cooldown });
  } else if (selected instanceof ports.types.沉浸式传送门) {
    return new ports.types.沉浸式传送门({
      传送门ID: ports.world.所有传送门.slice(-1)[0]?.自定义数据?.get('传送门ID') ?? 0,
    });
  } else if (selected instanceof ports.types.隐形毒气陷阱 && ports.lastPlaced.gasTrap) {
    const id = ports.lastPlaced.gasTrap.自定义数据.get('关联陷阱ID') || 0;
    const strength = ports.lastPlaced.gasTrap.自定义数据.get('中毒强度') || 0;
    return new ports.types.隐形毒气陷阱({ 关联陷阱ID: id, 中毒强度: strength });
  }
  return Reflect.apply(ports.effects.getCloneItem(ports.actor), undefined, [selected, { 玩家放置: true }]);
}

export function placeEditorItem(ports, selected, x, y) {
  const item = createEditorItem(ports, selected);
  if (item instanceof ports.types.卷轴类) item.已解锁 = false;
  if (
    Reflect.apply(ports.effects.getPlaceItem(ports.actor), undefined, [
      item,
      x,
      y,
      ports.data.单元格类型.物品,
      false,
      true,
    ])
  ) {
    if (item instanceof ports.types.传送带) ports.lastPlaced.conveyor = item;
    else if (item instanceof ports.types.隐形毒气陷阱) ports.lastPlaced.gasTrap = item;
    else if (item instanceof ports.types.开关脉冲器) ports.lastPlaced.pulser = item;
    else if (item instanceof ports.types.箭头) ports.lastPlaced.arrow = item;
    ports.lastSwitch = Reflect.apply(ports.effects.getNow(ports.actor), undefined, []);
  }
}

export function placeEditorMonster(ports, selected, x, y) {
  const monster = new selected.constructor({ x, y });
  monster.状态 = ports.data.怪物状态.休眠;
  Reflect.apply(ports.effects.getPlaceMonster(ports.actor), undefined, [monster, x, y]);
}
