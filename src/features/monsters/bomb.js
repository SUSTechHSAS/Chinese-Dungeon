// The monster keeps its class and drop after throwing. Only its visible icon changes.
export function bombMonsterIconKey(carrying) {
  return carrying === false ? '怪物' : '炸弹怪物';
}

function assertActor(actor, ports) {
  if (!actor || actor !== ports.actor) throw new TypeError('Bomb-monster actor does not match ports');
}

function invoke(selector, actor, args) {
  return Reflect.apply(selector(actor), undefined, args);
}

export function moveBombMonster(actor, monster, ports, operations) {
  assertActor(actor, ports);
  if (!monster.携带炸弹) {
    operations.moveBase();
    return;
  }
  if (['恐惧', '冻结', '眩晕'].includes(ports.world.monsterStatuses?.get(monster)?.类型)) {
    operations.moveBase();
    return;
  }
  if (!monster.目标) return;

  monster.目标路径 = operations.calculatePath(monster.目标.x, monster.目标.y);
  const playerDistance = monster.目标路径 ? monster.目标路径.length - 1 : Infinity;
  if (playerDistance <= monster.攻击范围) {
    operations.placeBomb();
    return;
  }
  if (monster.目标路径 === null) {
    operations.destroyObstacles();
    return;
  }

  const next = monster.目标路径[Math.min(monster.移动距离 - 1, monster.目标路径.length - 1)];
  let finalPosition = null;
  if (next) finalPosition = operations.planPath(next.x - monster.x, next.y - monster.y);
  if (!finalPosition || (finalPosition.x === monster.x && finalPosition.y === monster.y)) {
    operations.destroyObstacles();
    return;
  }
  return operations.moveBase();
}

export function tryDestroyBombMonsterObstacle(actor, monster, ports, operations) {
  assertActor(actor, ports);
  const obstacles = [];
  const radius = 8;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const x = monster.x + dx;
      const y = monster.y + dy;
      if (x < 0 || x >= ports.world.dungeonSize || y < 0 || y >= ports.world.dungeonSize) continue;
      const cell = ports.world.dungeon[y][x];
      if (cell && cell.关联物品 instanceof ports.types.getPlacedObstacle(actor))
        obstacles.push(cell.关联物品);
      if (cell && cell.关联物品 instanceof ports.types.getObsidian(actor)) obstacles.push(cell.关联物品);
    }
  }
  if (obstacles.length === 0) return false;

  let nearestObstacle = null;
  let shortestPath = null;
  let minimumDistance = Infinity;
  obstacles.forEach((obstacle) => {
    const path = operations.calculatePath(obstacle.x, obstacle.y);
    if (path && path.length < minimumDistance) {
      minimumDistance = path.length;
      nearestObstacle = obstacle;
      shortestPath = path;
    }
  });

  if (nearestObstacle) {
    if (minimumDistance <= 2) {
      operations.placeBomb(nearestObstacle.x, nearestObstacle.y);
      return true;
    }
    monster.目标路径 = shortestPath;
    operations.moveBase();
    return true;
  }
  return false;
}

export function placeBombForMonster(actor, monster, targetX, targetY, ports) {
  assertActor(actor, ports);
  if (monster.携带炸弹 === false) return;
  if (ports.world.weather.includes('严寒')) return;

  const Bomb = ports.types.getBomb(actor);
  let bomb = new Bomb({ 能否拾起: false, 来源: '怪物', 颜色索引: 4 });
  let x = targetX;
  let y = targetY;

  if (targetX === undefined || targetY === undefined) {
    const target =
      monster.目标 && Number.isSafeInteger(monster.目标.x) && Number.isSafeInteger(monster.目标.y)
        ? monster.目标
        : actor.position;
    const placeNearTarget = ports.effects.getPlaceNearTarget?.(actor);
    const place = placeNearTarget ?? ports.effects.getPlaceNearPlayer(actor);
    const result = placeNearTarget
      ? Reflect.apply(place, undefined, [target, bomb])
      : Reflect.apply(place, undefined, [actor, bomb]);
    if (
      !result ||
      !Number.isSafeInteger(result.x) ||
      !Number.isSafeInteger(result.y) ||
      !(result.新物品 instanceof Bomb) ||
      result.新物品 === bomb ||
      typeof result.新物品.使用 !== 'function' ||
      ports.world.dungeon[result.y]?.[result.x]?.关联物品 !== result.新物品
    )
      return;
    // Near-player placement clones the template. Its timer must arm that ground instance.
    bomb = result.新物品;
    x = result.x;
    y = result.y;
  } else {
    const directions = [
      [0, -1],
      [0, 1],
      [-1, 0],
      [1, 0],
    ];
    let position = null;
    for (const [dx, dy] of directions) {
      const candidateX = targetX + dx;
      const candidateY = targetY + dy;
      if (
        !ports.world.dungeon[candidateY]?.[candidateX]?.关联物品 &&
        invoke(ports.effects.getPositionAvailable, actor, [candidateX, candidateY, true])
      ) {
        position = { x: candidateX, y: candidateY };
        break;
      }
    }
    if (!position) return;
    x = position.x;
    y = position.y;
    if (!invoke(ports.effects.getPlaceItem, actor, [bomb, x, y])) return;
    if (ports.world.dungeon[y]?.[x]?.关联物品 !== bomb) return;
  }

  if (x !== null && y !== null) {
    if (!bomb.使用(false, x, y)) return;
    const setTimeout = ports.platform.getSetTimeout(actor);
    Reflect.apply(setTimeout, undefined, [() => (monster.基础移动距离 = 1), 1000]);
    if (ports.world.floor !== 10) {
      monster.携带炸弹 = false;
      monster.图标 = ports.view.getDefaultMonsterIcon(actor);
    }
  }
}
