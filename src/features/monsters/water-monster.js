function assertActor(actor, ports) {
  if (!actor || actor !== ports.actor) throw new TypeError('Water monster actor does not match ports');
}

function isWater(cell, environments) {
  return cell.环境 === environments.水 || cell.环境 === environments.血水;
}

function invoke(selector, actor, args) {
  return Reflect.apply(selector(actor), undefined, args);
}

export function isWaterMonsterPositionValid(monster, x, y, ignoreMonster, ports, positionIsValid) {
  if (!positionIsValid(x, y, ignoreMonster)) return false;
  const cell = ports.world.dungeon[y]?.[x];
  return cell && isWater(cell, ports.data.environments);
}

export function findWaterMonsterPath(monster, targetX, targetY, ports) {
  const open = [{ x: monster.x, y: monster.y, g: 0, parent: null }];
  const visited = new Set([`${monster.x},${monster.y}`]);
  const directions = [
    { dx: 0, dy: -1 },
    { dx: 0, dy: 1 },
    { dx: -1, dy: 0 },
    { dx: 1, dy: 0 },
  ];

  while (open.length > 0) {
    const current = open.shift();
    if (current.x === targetX && current.y === targetY) {
      const path = [];
      for (let node = current; node.parent; node = node.parent) path.push({ x: node.x, y: node.y });
      return path.reverse();
    }
    if (current.g >= monster.跟踪距离) continue;

    for (const { dx, dy } of directions) {
      const x = current.x + dx;
      const y = current.y + dy;
      const key = `${x},${y}`;
      if (x < 0 || x >= ports.world.dungeonSize || y < 0 || y >= ports.world.dungeonSize || visited.has(key))
        continue;

      const cell = ports.world.dungeon[y]?.[x];
      if (!cell || [ports.data.cellTypes.墙壁, ports.data.cellTypes.上锁的门].includes(cell.背景类型))
        continue;
      if (!isWater(cell, ports.data.environments) && !(x === targetX && y === targetY)) continue;
      if (!ports.effects.getCheckAdjacentMove().call(void 0, current.x, current.y, x, y)) continue;

      visited.add(key);
      open.push({ x, y, g: current.g + 1, parent: current });
    }
  }
  return null;
}

export function isWaterwayConnected(monster, targetX, targetY, ports) {
  const queue = [{ x: monster.x, y: monster.y }];
  const visited = new Set([`${monster.x},${monster.y}`]);
  const directions = [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
  ];

  while (queue.length > 0) {
    const current = queue.shift();
    if (current.x === targetX && current.y === targetY) return true;
    for (const [dx, dy] of directions) {
      const x = current.x + dx;
      const y = current.y + dy;
      const key = `${x},${y}`;
      if (
        x >= 0 &&
        x < ports.world.dungeonSize &&
        y >= 0 &&
        y < ports.world.dungeonSize &&
        !visited.has(key)
      ) {
        const cell = ports.world.dungeon[y][x];
        if (
          isWater(cell, ports.data.environments) &&
          ports.effects.getCheckAdjacentMove().call(void 0, current.x, current.y, x, y)
        ) {
          visited.add(key);
          queue.push({ x, y });
        }
      }
    }
  }
  return false;
}

/** `body` is the player in the water: the actor, or another player's body in co-op. */
export function activateWaterMonster(actor, monster, ports, body = actor) {
  assertActor(actor, ports);
  if (!body || ports.target?.canTargetActor?.(body) === false || body.attributes?.当前生命值 <= 0)
    return false;
  const targetCurrent = ports.target?.captureActor?.(body);
  monster.已激活 = true;
  monster.图标 = ports.view.getWaterIcon();
  monster.状态 = ports.data.monsterStatuses.活跃;
  if (body === actor) invoke(ports.effects.getNotify, actor, ['水面下有什么东西抓住了你！', '警告']);

  const signX = Math.sign(monster.x - body.position.x);
  const signY = Math.sign(monster.y - body.position.y);
  const targetX = body.position.x + signX;
  const targetY = body.position.y + signY;
  if (
    ports.target?.canPullTo?.(body, targetX, targetY) !== false &&
    ports.effects.getPositionAvailable(actor).call(void 0, targetX, targetY, false) &&
    targetCurrent?.() !== false
  ) {
    const oldX = body.position.x;
    const oldY = body.position.y;
    body.position.x = targetX;
    body.position.y = targetY;
    ports.effects.getLanding(actor).call(void 0, oldX, oldY, body.position.x, body.position.y, body);
    if (
      ports.target?.canTargetActor?.(body) === false ||
      targetCurrent?.() === false ||
      body.attributes?.当前生命值 <= 0
    )
      return false;
    if (body === actor) ports.effects.getUpdateCamera(actor).call(void 0);
  }
}

export function moveWaterMonster(actor, monster, ports, moveBase) {
  assertActor(actor, ports);
  if (monster.当前生命值 <= 0) return;

  if (!monster.已激活) {
    ports.view.syncDormantIcon(monster);
    // Any player wading into its connected water wakes it (the actor first).
    for (const body of ports.target?.bodies?.(actor) ?? [actor]) {
      const cell = ports.world.dungeon[body.position.y]?.[body.position.x];
      if (
        isWater(cell, ports.data.environments) &&
        isWaterwayConnected(monster, body.position.x, body.position.y, ports)
      ) {
        activateWaterMonster(actor, monster, ports, body);
        break;
      }
    }
    return;
  }

  moveBase();
  invoke(ports.effects.getHealthBar, actor, [monster]);
}

export function attackWaterMonster(actor, monster, ports, attackBase) {
  assertActor(actor, ports);
  if (!monster.已激活) return false;
  const target = monster.目标;
  // Native base attacks retain their body-first overlap rule. The original water-specific
  // pet poison still belongs to the real pet, never the other body/observer at that coordinate.
  const petVictim = ports.target?.capturePetVictim?.(actor, monster);
  const victim = petVictim ? petVictim.actor :
    typeof ports.target?.victim === 'function' ? ports.target.victim(actor, monster) : actor;
  const targetCurrent = petVictim?.current ?? (victim && ports.target?.captureActor?.(victim));
  const result = attackBase();
  if (!result) return result;

  // The poisoned player is the one hit (another player's body in co-op).
  if (
    !victim ||
    ports.target?.canTargetActor?.(victim) === false ||
    targetCurrent?.() === false ||
    victim.attributes?.当前生命值 <= 0
  )
    return result;
  if (target === victim.position) {
    if (!victim.statuses.some((status) => status.类型 === '中毒')) {
      const Status = ports.effects.getStatusType(victim);
      new Status('中毒', ports.data.poisonColor, '☠️', 2, null, null, null, 1);
    }
    const Status = ports.effects.getStatusType(victim);
    new Status('缓慢', '#888888', ports.view.getSlowIcon(), 3, null, null, null, 2);
    if (victim === actor) invoke(ports.effects.getLog, actor, ['水怪的攻击让你中毒且行动迟缓！', '警告']);
  } else if (target instanceof ports.types.pet) {
    // A pet holds a single status and slowness has no pet effect, so the pet itself is poisoned.
    if (victim.petStatuses.get(target)?.类型 !== '中毒') {
      const Status = ports.effects.getStatusType(victim);
      new Status('中毒', ports.data.poisonColor, '☠️', 2, null, null, target, 1);
    }
  }
  return result;
}

export function damageWaterMonster(monster, damage, source, damageBase, ports) {
  damageBase(damage, source);
  if (!monster.已激活) {
    monster.已激活 = true;
    monster.图标 = ports.view.getWaterIcon();
    monster.状态 = ports.data.monsterStatuses.活跃;
  }
}
