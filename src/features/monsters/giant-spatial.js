function assertActor(actor, ports) {
  if (!actor || actor !== ports.actor) throw new TypeError('Giant actor does not match ports');
}

function invoke(selector, actor, args) {
  return Reflect.apply(selector(actor), undefined, args);
}

function footprint(monster, x = monster.x, y = monster.y) {
  return [{ x, y }, ...monster.部位偏移.map(({ dx, dy }) => ({ x: x + dx, y: y + dy }))];
}

function writeFootprint(monster, ports) {
  ports.world.dungeon[monster.y][monster.x].类型 = ports.data.cellTypes.monster;
  ports.world.dungeon[monster.y][monster.x].关联怪物 = monster;
  monster.部位列表.forEach((part, index) => {
    const offset = monster.部位偏移[index];
    part.x = monster.x + offset.dx;
    part.y = monster.y + offset.dy;
    ports.world.dungeon[part.y][part.x].类型 = ports.data.cellTypes.monster;
    ports.world.dungeon[part.y][part.x].关联怪物 = part;
  });
}

function startMovementAnimation(monster, oldX, oldY, actor, ports) {
  ports.world.monsterAnimations.set(monster, {
    旧逻辑X: oldX,
    旧逻辑Y: oldY,
    目标逻辑X: monster.x,
    目标逻辑Y: monster.y,
    视觉X: oldX,
    视觉Y: oldY,
    动画开始时间: invoke(ports.effects.getNow, actor, []),
    正在动画: true,
  });
}

function isGiantItemException(item, ports) {
  return (
    item instanceof ports.types.runeCircle ||
    item instanceof ports.types.challengeMonument ||
    item instanceof ports.types.magicCrystal ||
    item instanceof ports.types.portal ||
    item instanceof ports.types.warpGate ||
    item instanceof ports.types.temporaryWallTimer ||
    item instanceof ports.types.sign ||
    item instanceof ports.types.checkpoint ||
    item instanceof ports.types.conveyor ||
    item instanceof ports.types.switchPulse ||
    item.类型 === '开关砖'
  );
}

function clearGiantMovementBlocker(cell, ports) {
  cell.关联物品 = null;
  if (cell.类型 === ports.data.cellTypes.item) cell.类型 = null;
  cell.颜色索引 = ports.data.colorTable.length;
}

function canOccupyGiantFootprint(monster, x, y, ports, ignoreItems = false) {
  const blockers = [];
  for (const position of footprint(monster, x, y)) {
    const cell = ports.world.dungeon[position.y]?.[position.x];
    if (
      !cell ||
      [ports.data.cellTypes.wall, ports.data.cellTypes.lockedDoor].includes(cell.背景类型) ||
      (cell.关联怪物 && cell.关联怪物.主体 !== monster && cell.关联怪物 !== monster)
    )
      return false;
    if (!ignoreItems && cell.关联物品?.阻碍怪物) {
      if (
        !(cell.关联物品 instanceof ports.types.jar) &&
        !(cell.关联物品 instanceof ports.types.altar) &&
        cell.关联物品?.类型 !== '楼梯' &&
        !isGiantItemException(cell.关联物品, ports)
      )
        blockers.push(cell);
    }
  }
  // Do not crush an item if a later corner of the footprint blocks the move.
  for (const cell of blockers) clearGiantMovementBlocker(cell, ports);
  return true;
}

export function commitGiantFootprintPosition(actor, monster, oldX, oldY, ports) {
  assertActor(actor, ports);
  writeFootprint(monster, ports);
  startMovementAnimation(monster, oldX, oldY, actor, ports);
}

export function restoreGiantBackground(actor, monster, ports) {
  assertActor(actor, ports);
  footprint(monster).forEach((position, index) => {
    const cell = ports.world.dungeon[position.y]?.[position.x];
    const saved = monster.覆盖的单元格状态[index];
    if (cell && cell.关联怪物 && (cell.关联怪物 === monster || cell.关联怪物.主体 === monster)) {
      cell.类型 = saved ? saved.类型 : null;
      cell.关联怪物 = null;
    }
  });
}

export function saveGiantFootprint(actor, monster, x, y, ports) {
  assertActor(actor, ports);
  monster.覆盖的单元格状态 = footprint(monster, x, y).map((position) => {
    const cell = ports.world.dungeon[position.y]?.[position.x];
    return cell ? { 类型: cell.类型 } : null;
  });
}

export function findGiantPath(actor, monster, targetX, targetY, ports) {
  assertActor(actor, ports);
  const open = [{ x: monster.x, y: monster.y, 距离: 0, parent: null }];
  const closed = new Set([`${monster.x},${monster.y}`]);
  const predecessors = new Map();

  while (open.length > 0) {
    const current = open.shift();
    if (Math.abs(current.x - targetX) <= 1 && Math.abs(current.y - targetY) <= 1) {
      const path = [];
      let previous = current;
      while (previous) {
        path.unshift({ x: previous.x, y: previous.y });
        previous = predecessors.get(`${previous.x},${previous.y}`);
      }
      path.shift();
      return path;
    }

    const directions = [
      { dx: 0, dy: -1 },
      { dx: 0, dy: 1 },
      { dx: -1, dy: 0 },
      { dx: 1, dy: 0 },
    ];
    for (const { dx, dy } of directions) {
      const x = current.x + monster.移动距离 * dx;
      const y = current.y + monster.移动距离 * dy;
      const key = `${x},${y}`;
      if (closed.has(key) || !canOccupyGiantFootprint(monster, x, y, ports, true)) continue;
      closed.add(key);
      predecessors.set(key, current);
      open.push({ x, y, 距离: current.距离 + 1, parent: current });
    }
  }
  return [];
}

export function moveGiant(actor, monster, ports) {
  assertActor(actor, ports);
  const target = invoke(ports.effects.getSkillTarget, actor, [monster]);
  if (!target) {
    monster.目标路径 = null;
    return false;
  }
  if (monster.攻击冷却回合剩余 > 0) monster.攻击冷却回合剩余--;
  if (
    monster.当前生命值 <= 0 ||
    monster.状态 !== ports.data.activeMonsterState ||
    monster.移动率 > invoke(ports.effects.getRandom, actor, [])
  )
    return;

  monster.目标路径 = invoke(ports.effects.getPath, actor, [monster, target.position.x, target.position.y]);
  if (!monster.目标路径 || monster.目标路径.length <= 1) return;

  stepGiant(actor, monster, monster.目标路径[0], ports);
}

export function stepGiant(actor, monster, next, ports) {
  assertActor(actor, ports);
  if (!next || !canOccupyGiantFootprint(monster, next.x, next.y, ports)) return;

  const oldX = monster.x;
  const oldY = monster.y;
  invoke(ports.effects.getRestoreBackground, actor, [monster]);
  invoke(ports.effects.getSaveFootprint, actor, [monster, next.x, next.y]);
  monster.x = next.x;
  monster.y = next.y;
  commitGiantFootprintPosition(actor, monster, oldX, oldY, ports);
}

export function findGiantKnockbackPosition(actor, monster, startX, startY, dx, dy, maxDistance, ports) {
  assertActor(actor, ports);
  let furthest = { x: startX, y: startY };
  if (dx === 0 && dy === 0) return furthest;

  for (let distance = 1; distance <= maxDistance; distance++) {
    const x = startX + dx * distance;
    const y = startY + dy * distance;
    let available = true;
    for (const position of footprint(monster, x, y)) {
      const cell = ports.world.dungeon[position.y]?.[position.x];
      if (
        !cell ||
        [ports.data.cellTypes.wall, ports.data.cellTypes.lockedDoor].includes(cell.背景类型) ||
        (cell.关联怪物 && cell.关联怪物.主体 !== monster && cell.关联怪物 !== monster) ||
        cell.关联物品?.阻碍怪物
      ) {
        available = false;
        break;
      }
    }
    if (!available) break;
    furthest = { x, y };
  }
  return furthest;
}
