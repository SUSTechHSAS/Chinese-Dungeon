function invoke(callback, receiver, ...args) {
  return Reflect.apply(callback, receiver, args);
}

/** Position admission is shared-world logic with an explicit local actor input. */
export function isPositionAvailable(actor, ports, x, y, considerPlayer = true, ignoreMonsters = false) {
  if (
    x < 0 ||
    x >= ports.world.dungeonSize ||
    y < 0 ||
    y >= ports.world.dungeonSize ||
    ports.world.dungeon?.length == 0
  )
    return false;
  if (
    considerPlayer &&
    (ports.isPhysicalActor?.(actor) ?? true) &&
    actor.position.x === x &&
    actor.position.y === y
  )
    return false;
  if (
    actor.activePets.some((pet) => (ports.isPhysicalPet?.(pet, actor) ?? true) && pet.x === x && pet.y === y)
  )
    return false;
  const cell = ports.getCell?.(x, y) ?? ports.world.dungeon[y][x];

  return (
    [ports.cellTypes.room, ports.cellTypes.corridor, ports.cellTypes.door].includes(cell.背景类型) &&
    (!cell.关联物品 || !cell.关联物品?.阻碍怪物) &&
    (!cell.关联怪物 || ignoreMonsters)
  );
}

/** Place an item within a room, keeping the original retry and draw policy. */
export function placeItemInRoom(
  ports,
  item,
  targetRoom,
  placedType,
  disableGlow = false,
  showEffect = false,
  ignoreMonsters = false,
) {
  let placed = false;
  for (let attempt = 0; attempt < 20; attempt++) {
    const minX = targetRoom.x;
    const maxX = targetRoom.x + targetRoom.w - 1;
    const minY = targetRoom.y;
    const maxY = targetRoom.y + targetRoom.h - 1;

    const x = minX + Math.floor(ports.random() * (maxX - minX + 1));
    const y = minY + Math.floor(ports.random() * (maxY - minY + 1));

    if (
      invoke(ports.rules.getPositionAvailable(), ports.legacyReceiver, x, y, false, ignoreMonsters) &&
      !ports.world.dungeon[y][x].关联物品 &&
      ports.world.dungeon[y][x].环境 != ports.environmentTypes.lava
    ) {
      ports.world.dungeon[y][x].类型 = placedType;
      ports.world.dungeon[y][x].关联物品 = item;
      if (item.颜色索引 === null || disableGlow) {
        item.颜色索引 = item.颜色表.length;
      }
      item.x = x;
      item.y = y;
      ports.world.dungeon[y][x].颜色索引 = item.颜色索引;
      invoke(ports.presentation.getDraw(), ports.legacyReceiver);
      placed = true;
      if (showEffect) {
        invoke(
          ports.effects.getScheduleGridEffects(),
          ports.legacyReceiver,
          [{ x, y }],
          item.颜色表[item.颜色索引].slice(1),
        );
      }
      break;
    }
  }
  return placed;
}

/** Place one item into a cell and apply the existing world registration/effects. */
export function placeItemInCell(ports, item, x, y, placedType, disableGlow = false, ignoreMonsters = false) {
  if (
    invoke(ports.rules.getPositionAvailable(), ports.legacyReceiver, x, y, false, ignoreMonsters) &&
    !ports.world.dungeon[y][x].关联物品
  ) {
    ports.world.dungeon[y][x].类型 = placedType;
    ports.world.dungeon[y][x].关联物品 = item;
    if (item.颜色索引 === null || disableGlow) {
      item.颜色索引 = item.颜色表.length;
    }
    item.x = x;
    item.y = y;
    if (
      item instanceof ports.types.rangedPlant ||
      item instanceof ports.types.guardPlant ||
      item instanceof ports.types.monsterSpawner ||
      item instanceof ports.types.switchPulser ||
      item instanceof ports.types.sensor ||
      item instanceof ports.types.generator
    ) {
      if (!ports.world.timers.some((timer) => timer.唯一标识 === item.唯一标识)) {
        ports.world.timers.push(item);
      }
    }
    if (item instanceof ports.types.immersivePortal && !ports.world.portals.includes(item)) {
      ports.world.portals.push(item);
    }
    if (
      ports.world.dungeon[y][x].环境 === ports.environmentTypes.water &&
      item.材质 === ports.materials.iron &&
      !item.自定义数据.get('不可破坏')
    ) {
      if (ports.random() < 0.5) {
        const currentRust = item.自定义数据.get('锈蚀度') || 0;
        item.自定义数据.set('锈蚀度', currentRust + 2);
        if (item.自定义数据.has('耐久')) {
          item.自定义数据.set('耐久', Math.max(0, item.自定义数据.get('耐久') - 5));
        }
        invoke(
          ports.notifications.getAddLog(),
          ports.legacyReceiver,
          `${item.获取名称()} 接触水面严重生锈。`,
          '警告',
        );
      }
    }
    ports.world.dungeon[y][x].颜色索引 = item.颜色索引;
    invoke(ports.presentation.getDraw(), ports.legacyReceiver);
    return true;
  }
  return false;
}
