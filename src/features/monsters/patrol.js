function invoke(selector, receiver, args) {
  return Reflect.apply(selector, receiver, args);
}

function assertActor(actor, ports) {
  if (!actor || actor !== ports.actor) throw new TypeError('Patrol monster actor does not match ports');
}

function random(ports) {
  return invoke(ports.effects.getRandom(), undefined, []);
}

function canMoveForPatrol(monster, ports, x, y, dx, dy) {
  const nextX = x + dx;
  const nextY = y + dy;
  if (nextX < 0 || nextX >= ports.world.dungeonSize || nextY < 0 || nextY >= ports.world.dungeonSize)
    return false;
  const cell = ports.world.dungeon[nextY]?.[nextX];
  if (
    !cell ||
    [ports.data.wall, ports.data.lockedDoor].includes(cell.背景类型) ||
    (cell.关联物品 && cell.关联物品.阻碍怪物) ||
    cell.关联怪物
  )
    return false;
  return invoke(ports.effects.getAdjacentMoveCheck(), undefined, [x, y, nextX, nextY]);
}

export function initializePatrolDirection(monster, ports) {
  if (monster.随机游走) {
    const { x, y } = monster;
    const canGoEast = canMoveForPatrol(monster, ports, x, y, 1, 0);
    const canGoWest = canMoveForPatrol(monster, ports, x, y, -1, 0);
    const canGoNorth = canMoveForPatrol(monster, ports, x, y, 0, -1);
    const canGoSouth = canMoveForPatrol(monster, ports, x, y, 0, 1);
    const horizontalFree = canGoEast && canGoWest;
    const verticalFree = canGoNorth && canGoSouth;

    if (horizontalFree && verticalFree) {
      if (random(ports) < 0.5) monster.巡逻方向 = random(ports) < 0.5 ? 'E' : 'W';
      else monster.巡逻方向 = random(ports) < 0.5 ? 'N' : 'S';
    } else if (horizontalFree) {
      monster.巡逻方向 = random(ports) < 0.5 ? 'E' : 'W';
    } else if (verticalFree) {
      monster.巡逻方向 = random(ports) < 0.5 ? 'N' : 'S';
    } else {
      const possibleDirections = [];
      if (canGoEast) possibleDirections.push('E');
      if (canGoWest) possibleDirections.push('W');
      if (canGoNorth) possibleDirections.push('N');
      if (canGoSouth) possibleDirections.push('S');
      if (possibleDirections.length > 0)
        monster.巡逻方向 = possibleDirections[Math.floor(random(ports) * possibleDirections.length)];
    }
    return;
  }

  if (monster.随机游走方向 && monster.随机游走方向.length > 0) {
    const directions = monster.随机游走方向.split('');
    monster.巡逻方向 = directions[Math.floor(random(ports) * directions.length)];
  }
}

function callMonster(ports, monster, method, args = []) {
  return invoke(ports.monster[method](monster), monster, args);
}

export function movePatrolMonster(actor, monster, ports) {
  assertActor(actor, ports);
  if (callMonster(ports, monster, 'getTryPotion', [actor])) return;

  const oldX = monster.x;
  const oldY = monster.y;
  const status = ports.world.monsterStatuses.get(monster);

  if (status) {
    switch (status.类型) {
      case '冻结':
        if (!ports.world.currentWeather.includes('严寒')) return;
      case '眩晕':
      case '牵制':
        return;
      case '恐惧':
        return;
      case '魅惑':
        return;
      case '中毒':
        callMonster(ports, monster, 'getTakeDamage', [status.强度 || 1, '中毒']);
        monster.受伤冻结回合剩余 = 0;
        break;
      case '火焰':
        callMonster(ports, monster, 'getTakeDamage', [3, '火焰']);
        monster.受伤冻结回合剩余 = 0;
        break;
      case '缓慢':
        if (random(ports) < 0.5) return;
        break;
      case '失明':
        callMonster(ports, monster, 'getRandomMove');
        callMonster(ports, monster, 'getHealthBar');
        return;
    }
  }

  if (monster.当前生命值 <= 0) return;
  if (monster.受伤冻结回合剩余 > 0) {
    monster.受伤冻结回合剩余--;
    return;
  }

  const vectors = {
    N: { dx: 0, dy: -1 },
    S: { dx: 0, dy: 1 },
    E: { dx: 1, dy: 0 },
    W: { dx: -1, dy: 0 },
  };
  const reverse = { N: 'S', S: 'N', E: 'W', W: 'E' };
  const pathIsOpen = (x, y, dx, dy) => {
    const nextX = x + dx;
    const nextY = y + dy;
    if (nextX < 0 || nextX >= ports.world.dungeonSize || nextY < 0 || nextY >= ports.world.dungeonSize)
      return false;
    const cell = ports.world.dungeon[nextY]?.[nextX];
    if (
      !cell ||
      (cell.关联物品 && cell.关联物品.阻碍怪物) ||
      cell.关联怪物 ||
      !callMonster(ports, monster, 'getPositionLegal', [nextX, nextY])
    )
      return false;
    return invoke(ports.effects.getMovementCheck(), undefined, [x, y, nextX, nextY]);
  };

  let { dx, dy } = vectors[monster.巡逻方向];
  let moved = false;
  for (let i = 0; i < monster.移动距离; i++) {
    if (pathIsOpen(monster.x, monster.y, dx, dy)) {
      callMonster(ports, monster, 'getRestoreBackground');
      monster.x += dx;
      monster.y += dy;
      callMonster(ports, monster, 'getSavePositionType', [monster.x, monster.y]);
      ports.world.dungeon[monster.y][monster.x].类型 = ports.data.monsterCell;
      ports.world.dungeon[monster.y][monster.x].关联怪物 = monster;
      callMonster(ports, monster, 'getTerrainEffects');
      const item = ports.world.dungeon[monster.y][monster.x].关联物品;
      if (item && ports.types.isSwitch(item)) callMonster(ports, item, 'getUse');
      moved = true;
    } else {
      monster.巡逻方向 = reverse[monster.巡逻方向];
      const next = vectors[monster.巡逻方向];
      if (pathIsOpen(monster.x, monster.y, next.dx, next.dy)) {
        dx = next.dx;
        dy = next.dy;
        i--;
      } else {
        break;
      }
    }
  }

  if (moved) {
    ports.world.monsterAnimationState.set(monster, {
      旧逻辑X: oldX,
      旧逻辑Y: oldY,
      目标逻辑X: monster.x,
      目标逻辑Y: monster.y,
      视觉X: oldX,
      视觉Y: oldY,
      动画开始时间: ports.now(),
      正在动画: true,
    });
  }
  callMonster(ports, monster, 'getHealthBar');
}

export function attackPatrolMonster(actor, monster, ports) {
  assertActor(actor, ports);
  const skillTarget = ports.target.resolveSkillTarget(actor, monster);
  const target = monster.目标;
  if (!target) return false;
  if (ports.world.monsterStatuses.get(monster)?.类型 === '冻结') return;
  const targetDistance = Math.abs(monster.x - target.x) + Math.abs(monster.y - target.y);
  if (targetDistance > monster.攻击范围) return;
  const attackDirection = invoke(ports.effects.getDirectionVector(), undefined, [monster.巡逻方向]);
  if (
    (Math.sign(target.x - monster.x) !== attackDirection.dx ||
      Math.sign(target.y - monster.y) !== attackDirection.dy) &&
    (target.x !== monster.x || target.y !== monster.y)
  )
    return;

  callMonster(ports, monster, 'getHealthBar');
  // Any player's body can be the one hit (v1535 compared with its single player).
  const body = (ports.target.bodies?.(actor) ?? [actor]).find(
    (entry) => target.x === entry.position.x && target.y === entry.position.y,
  );
  if (body) {
    if (body === actor && (!skillTarget || skillTarget.actor !== actor))
      throw new TypeError('Patrol monster target does not match the selected actor');
    invoke(ports.effects.getPlayerDamage(actor), undefined, [monster.攻击力, monster, body]);
    invoke(ports.effects.getCellEffects(actor), undefined, [[{ x: body.position.x, y: body.position.y }]]);
  } else if (target instanceof ports.types.getMonster()) {
    invoke(ports.monster.getTakeDamage(target), target, [monster.攻击力, monster]);
  } else {
    return false;
  }
  return true;
}
