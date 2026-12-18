function invoke(selector, actor, args) {
  return Reflect.apply(selector(actor), undefined, args);
}

export function moveDollMonster(actor, monster, ports, moveBase) {
  monster.生命周期--;
  if (monster.生命周期 <= 0) {
    monster.变形();
    return;
  }

  const escape = ports.navigation.findEscape(actor, monster, actor.position.x, actor.position.y, 99);
  if (escape) {
    monster.目标路径 = ports.navigation.findPath(actor, monster, escape.x, escape.y);
    moveBase();
  }
}

function assertTeleportActor(actor, ports) {
  if (actor !== ports.actor) throw new TypeError('Teleport monster actor does not match ports');
}

function availableTeleportPositions(actor, monster, targetX, targetY, range, ports) {
  const positions = [];
  for (let dx = -range; dx <= range; dx++) {
    for (let dy = -range; dy <= range; dy++) {
      if (dx === 0 && dy === 0) continue;
      const x = targetX + dx;
      const y = targetY + dy;
      if (
        x >= 0 &&
        x < ports.world.dungeonSize &&
        y >= 0 &&
        y < ports.world.dungeonSize &&
        invoke(ports.effects.getPositionAvailable, actor, [x, y, false])
      ) {
        positions.push({ x, y });
      }
    }
  }
  return positions;
}

function reachableTeleportPositions(actor, monster, positions, ports) {
  return positions.filter((position) =>
    invoke(ports.effects.getStraightMovementCheck, actor, [
      monster.x,
      monster.y,
      position.x,
      position.y,
      true,
    ]),
  );
}

function commitTeleport(monster, destination, ports) {
  const oldX = monster.x;
  const oldY = monster.y;
  monster.恢复背景类型();
  monster.保存新位置类型(destination.x, destination.y);
  monster.x = destination.x;
  monster.y = destination.y;
  const cell = ports.world.dungeon[monster.y][monster.x];
  cell.类型 = ports.data.monsterCell;
  cell.关联怪物 = monster;
  return { oldX, oldY };
}

function writeTeleportAnimation(actor, monster, oldX, oldY, ports) {
  ports.world.monsterAnimationState.set(monster, {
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

export function teleportMonsterTo(actor, monster, targetX, targetY, range, ports) {
  assertTeleportActor(actor, ports);
  const candidates = availableTeleportPositions(actor, monster, targetX, targetY, range, ports);
  const reachable = reachableTeleportPositions(actor, monster, candidates, ports);
  if (reachable.length === 0) return;

  const destination = reachable[Math.floor(invoke(ports.effects.getRandom, actor, []) * reachable.length)];
  const { oldX, oldY } = commitTeleport(monster, destination, ports);
  monster.处理地形效果();
  writeTeleportAnimation(actor, monster, oldX, oldY, ports);
  invoke(ports.effects.getLog, actor, [`${monster.类型} 瞬移了！`, '信息']);
}

export function teleportMonsterEscape(actor, monster, ports) {
  assertTeleportActor(actor, ports);
  const range = 8;
  const candidates = [];
  for (let dx = -range; dx <= range; dx++) {
    for (let dy = -range; dy <= range; dy++) {
      if (dx === 0 && dy === 0) continue;
      const x = monster.x + dx;
      const y = monster.y + dy;
      if (
        x >= 0 &&
        x < ports.world.dungeonSize &&
        y >= 0 &&
        y < ports.world.dungeonSize &&
        invoke(ports.effects.getPositionAvailable, actor, [x, y, false])
      ) {
        const distanceToActor = Math.abs(x - actor.position.x) + Math.abs(y - actor.position.y);
        const distanceFromMonster = Math.abs(dx) + Math.abs(dy);
        if (
          distanceToActor >
          Math.abs(monster.x - actor.position.x) + Math.abs(monster.y - actor.position.y)
        ) {
          candidates.push({ x, y, 距离玩家: distanceToActor, 距离自身: distanceFromMonster });
        }
      }
    }
  }

  const reachable = reachableTeleportPositions(actor, monster, candidates, ports);
  if (reachable.length === 0) return;
  reachable.sort((a, b) => b.距离玩家 - a.距离玩家);
  const { oldX, oldY } = commitTeleport(monster, reachable[0], ports);
  invoke(ports.effects.getLog, actor, [`${monster.类型} 瞬移逃跑了！`, '信息']);
  monster.处理地形效果();
  writeTeleportAnimation(actor, monster, oldX, oldY, ports);
}

export function moveTeleportMonster(actor, monster, ports, moveBase, teleportNear) {
  assertTeleportActor(actor, ports);
  const status = ports.world.monsterStatuses.get(monster);
  if (status?.类型 === '冻结') return;
  if (monster.当前生命值 <= 0) return;
  // Several players: it hunts the player it is after. Without the capability, the actor.
  const body = typeof ports.target.body === 'function' ? ports.target.body(actor, monster) : actor;
  if (!body) return false;
  if (ports.world.roomMap[body.position.y][body.position.x] === 0) return;

  if (status?.类型 === '魅惑') {
    const target = monster.寻找最近怪物目标();
    if (target && invoke(ports.effects.getRandom, actor, []) < monster.瞬移几率) {
      teleportNear(target.x, target.y, 5);
    } else if (target) {
      monster.目标路径 = monster.计算路径(target.x, target.y);
      moveBase();
    }
    monster.绘制血条();
    return;
  }

  const distanceToActor = Math.abs(monster.x - body.position.x) + Math.abs(monster.y - body.position.y);
  if (distanceToActor <= monster.跟踪距离 && invoke(ports.effects.getRandom, actor, []) < monster.瞬移几率) {
    teleportNear(body.position.x, body.position.y, 3);
  } else if (monster.目标路径?.length > 0 && monster.追击玩家中) {
    moveBase();
  }
  monster.绘制血条();
}

export function attackTeleportMonster(actor, monster, ports) {
  assertTeleportActor(actor, ports);
  const skillTarget = ports.target.resolveSkillTarget(actor, monster);
  if (ports.world.monsterStatuses.get(monster)?.类型 === '冻结') return false;
  if (monster.攻击冷却回合剩余 > 0) {
    monster.攻击冷却回合剩余 -= 1;
    return false;
  }

  if (ports.world.monsterStatuses.get(monster)?.类型 === '魅惑') {
    const { x, y } = monster.寻找最近怪物目标();
    monster.通向目标路径 = monster.计算目标路径(x, y);
    if (monster.通向目标路径 === null) return false;
    if (monster.通向目标路径.length <= monster.攻击范围 && monster.魅惑目标怪物) {
      monster.魅惑目标怪物.受伤(monster.攻击力, monster);
      monster.攻击冷却回合剩余 = monster.攻击冷却;
      invoke(ports.effects.getPlanCellEffects, actor, [monster.通向目标路径]);
      return true;
    }
  } else {
    if (!skillTarget) return false;
    // The path leads to the victim's own body (another player's in co-op).
    monster.通向目标路径 = monster.计算目标路径(skillTarget.position.x, skillTarget.position.y);
    if (monster.通向目标路径 === null) return false;
    if (monster.通向目标路径.length <= monster.攻击范围) {
      invoke(ports.effects.getPlayerDamage, actor, [monster.攻击力, monster, skillTarget.actor]);
      monster.攻击冷却回合剩余 = monster.攻击冷却;
      invoke(ports.effects.getPlanCellEffects, actor, [monster.通向目标路径]);
      return true;
    }
  }
  return false;
}

export function damageTeleportMonster(actor, monster, damage, source, ports, damageBase, escape) {
  assertTeleportActor(actor, ports);
  const originalHealth = monster.当前生命值;
  if (ports.types.isSniperGoldGun(source)) {
    damageBase(damage, source);
    return;
  }

  if (
    originalHealth > 0 &&
    monster.当前生命值 > 0 &&
    invoke(ports.effects.getRandom, actor, []) < monster.受击瞬移几率
  ) {
    escape();
    return;
  }
  damageBase(damage, source);
}
