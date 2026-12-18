function invoke(selector, receiver, args) {
  return Reflect.apply(selector(), receiver, args);
}

function isIce(environment, environments) {
  return environment === environments.冰 || environment === environments.血冰;
}

export function slideMonsterAcrossIce(monster, destination, dx, dy, ports) {
  const environments = ports.data.environments;
  const cell = ports.world.dungeon[destination.y]?.[destination.x];
  if (
    !isIce(cell?.环境, environments) ||
    monster.永久增益.some((buff) => buff.类型 === '永久解冻') ||
    ports.world.monsterStatuses.get(monster)?.类型 === '牵制'
  )
    return destination;

  let x = destination.x;
  let y = destination.y;
  const stepX = Math.sign(dx);
  const stepY = Math.sign(dy);
  for (let index = 0; index < 2; index++) {
    const nextX = x + stepX;
    const nextY = y + stepY;
    if (!ports.movement.isPossible(x, y, nextX, nextY)) break;

    const nextEnvironment = ports.world.dungeon[nextY]?.[nextX]?.环境;
    if (!isIce(nextEnvironment, environments)) break;
    if (!invoke(() => ports.effects.getPositionValidity(monster), monster, [nextX, nextY])) break;

    x = nextX;
    y = nextY;
    destination = { x, y };
  }
  return destination;
}

function showPendingHealing(monster, ports) {
  if (monster.接受萨满治疗) {
    invoke(() => ports.effects.getPlanCellEffects(), undefined, [
      [{ x: monster.x, y: monster.y }],
      '00FF00',
      0,
    ]);
    monster.接受萨满治疗 = false;
  }
  invoke(() => ports.effects.getHealthBar(monster), monster, []);
}

function settleMinerBackground(monster, destination, ports) {
  if (!monster.永久增益.some((buff) => buff.类型 === '矿工')) return;

  const dungeon = ports.world.dungeon;
  const targetCell = dungeon[destination.y]?.[destination.x];
  if (!targetCell) return;

  const cellTypes = ports.data.cellTypes;
  const currentCell = dungeon[monster.y][monster.x];
  const isRoomCorridorBoundary = (left, right) =>
    (left === cellTypes.走廊 && right === cellTypes.房间) ||
    (left === cellTypes.房间 && right === cellTypes.走廊);

  if (targetCell.背景类型 === cellTypes.墙壁) {
    const fartherX = destination.x + (destination.x - monster.x);
    const fartherY = destination.y + (destination.y - monster.y);
    const fartherCell = dungeon[fartherY]?.[fartherX];
    if (fartherCell && isRoomCorridorBoundary(currentCell.背景类型, fartherCell.背景类型)) {
      targetCell.背景类型 = cellTypes.门;
    } else {
      targetCell.背景类型 = currentCell.背景类型;
    }
    invoke(() => ports.effects.getGenerateWalls(), undefined, []);
    invoke(() => ports.effects.getPlanCellEffects(), undefined, [
      [{ x: destination.x, y: destination.y }],
      'A0522D',
    ]);
  } else if (isRoomCorridorBoundary(currentCell.背景类型, targetCell.背景类型)) {
    dungeon[monster.y][monster.x].背景类型 = cellTypes.门;
    invoke(() => ports.effects.getGenerateWalls(), undefined, []);
  }
}

export function settleMonsterStep(monster, oldX, oldY, destination, ports) {
  const cell = ports.world.dungeon[destination.y]?.[destination.x];
  if (!cell || (cell.关联怪物 && cell.关联怪物 !== monster)) return false;
  settleMinerBackground(monster, destination, ports);

  const targetCell = ports.world.dungeon[destination.y]?.[destination.x];
  if (
    targetCell &&
    ports.effects.isJar(targetCell.关联物品) &&
    !ports.effects.isJarBroken(targetCell.关联物品)
  ) {
    const jar = targetCell.关联物品;
    invoke(() => ports.effects.getBreakJar(jar), jar, [monster]);
    const occupyingMonster = ports.world.dungeon[destination.y]?.[destination.x]?.关联怪物;
    if (occupyingMonster && occupyingMonster !== monster) {
      showPendingHealing(monster, ports);
      return false;
    }
  }

  if (ports.effects.isArchmage(monster) && ports.world.roomMap[destination.y][destination.x] === -1) {
    showPendingHealing(monster, ports);
    return false;
  }

  ports.world.moveMonster(monster, oldX, oldY, destination.x, destination.y, () =>
    invoke(() => ports.effects.getTerrainEffect(monster), monster, []),
  );
  return true;
}
