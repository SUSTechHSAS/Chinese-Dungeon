function invoke(selector, actor, args) {
  return Reflect.apply(selector(actor), undefined, args);
}

function applyFear(actor, monster, target, ports) {
  const Status = ports.effects.getStatusType(actor);
  return new Status(
    '恐惧',
    ports.data.fearColor,
    ports.data.fearIcon,
    monster.自定义数据.get('恐惧持续时间') || 3,
    null,
    null,
    target,
    1,
  );
}

function attackCharmedMonster(actor, monster, ports) {
  const target = monster.魅惑目标怪物;
  if (!target || target === monster || target.当前生命值 <= 0) return false;
  // The path is produced by monster-turn navigation; the charm branch does not
  // run the base player attack or the ordinary attack cooldown gate.
  if (!monster.通向目标路径 || monster.通向目标路径.length > monster.攻击范围) return false;

  target.受伤(monster.攻击力, monster);
  monster.攻击冷却回合剩余 = monster.攻击冷却;
  invoke(ports.effects.getPlanCellEffects, actor, [monster.通向目标路径, ports.data.fearColor.slice(1)]);

  if (target.当前生命值 > 0) {
    applyFear(actor, monster, target, ports);
    invoke(ports.effects.getLog, actor, [`${monster.类型} 使 ${target.类型} 陷入了恐惧！`, '信息']);
  }
  return true;
}

function chooseKnockbackDirection(actor, monster, target, ports) {
  let dx = target.position.x - monster.x;
  let dy = target.position.y - monster.y;
  let directionX = 0;
  let directionY = 0;

  if (Math.abs(dx) > Math.abs(dy))
    directionX =
      Math.sign(dx) || (dy === 0 ? (invoke(ports.effects.getRandom, actor, []) < 0.5 ? 1 : -1) : 0);
  else if (Math.abs(dy) > Math.abs(dx))
    directionY =
      Math.sign(dy) || (dx === 0 ? (invoke(ports.effects.getRandom, actor, []) < 0.5 ? 1 : -1) : 0);
  else if (dx !== 0 && dy !== 0) {
    if (invoke(ports.effects.getRandom, actor, []) < 0.5) directionX = Math.sign(dx);
    else directionY = Math.sign(dy);
  }
  if (directionX === 0 && directionY === 0) {
    if (invoke(ports.effects.getRandom, actor, []) < 0.5)
      directionX = invoke(ports.effects.getRandom, actor, []) < 0.5 ? 1 : -1;
    else directionY = invoke(ports.effects.getRandom, actor, []) < 0.5 ? 1 : -1;
  }
  return { dx, dy, directionX, directionY };
}

function findKnockbackLanding(actor, monster, ports, directionX, directionY) {
  let x = actor.position.x;
  let y = actor.position.y;
  for (let index = 1; index <= monster.击退距离; index++) {
    const attemptX = actor.position.x + directionX * index;
    const attemptY = actor.position.y + directionY * index;

    if (
      attemptX < 0 ||
      attemptX >= ports.world.dungeonSize ||
      attemptY < 0 ||
      attemptY >= ports.world.dungeonSize
    )
      break;
    if (!invoke(ports.effects.getCheckMovement, actor, [x, y, attemptX, attemptY, true])) break;
    const cell = ports.world.dungeon[attemptY]?.[attemptX];
    if (
      !cell ||
      [ports.data.cellTypes.墙壁, ports.data.cellTypes.上锁的门].includes(cell.背景类型) ||
      cell.关联怪物 ||
      (cell.关联物品 && cell.关联物品.阻碍怪物) ||
      ports.world.playerAt?.(attemptX, attemptY, actor)
    )
      break;
    x = attemptX;
    y = attemptY;
  }
  return { x, y };
}

function applyFearKnockback(actor, monster, ports, directionX, directionY) {
  const landing = findKnockbackLanding(actor, monster, ports, directionX, directionY);
  if (landing.x === actor.position.x && landing.y === actor.position.y) return false;

  const oldX = actor.position.x;
  const oldY = actor.position.y;
  actor.position.x = landing.x;
  actor.position.y = landing.y;
  const processLanding = ports.effects.getLanding(actor);
  Reflect.apply(processLanding, undefined, [oldX, oldY, actor.position.x, actor.position.y]);
  invoke(ports.effects.getUpdateCamera, actor, []);
  invoke(ports.effects.getLog, actor, [`你被 ${monster.类型} 击退了！`, '警告']);
  invoke(ports.effects.getRender, actor, []);
  return true;
}

/**
 * Fear-monster attack is a distinct attack strategy: charm attacks a monster using
 * its prepared path; ordinary attacks damage the resolved actor then push that actor.
 */
export function attackFearMonster(actor, monster, ports, attackBase) {
  if (actor !== ports.actor) throw new TypeError('Fear-monster actor does not match ports');
  const skillTarget = ports.targeting.resolve(actor, monster);
  const status = ports.world.monsterStatuses.get(monster);
  if (status?.类型 === '冻结') return false;
  if (monster.攻击冷却回合剩余 > 0) {
    monster.攻击冷却回合剩余--;
    return false;
  }

  if (status?.类型 === '魅惑') return attackCharmedMonster(actor, monster, ports);
  if (!skillTarget) return false;
  const targetCurrent = ports.targeting.captureActor?.(skillTarget.actor) ?? (() => true);

  const distance =
    Math.abs(monster.x - skillTarget.position.x) + Math.abs(monster.y - skillTarget.position.y);
  if (
    distance > monster.攻击范围 ||
    !invoke(ports.effects.getCheckLineOfSight, actor, [
      monster.x,
      monster.y,
      skillTarget.position.x,
      skillTarget.position.y,
      monster.攻击范围,
    ])
  )
    return false;

  invoke(ports.effects.getDamageActor, skillTarget.actor, [monster.攻击力, monster, skillTarget.actor]);
  monster.攻击冷却回合剩余 = monster.攻击冷却;
  if (!targetCurrent()) return true;
  const { directionX, directionY } = chooseKnockbackDirection(actor, monster, skillTarget, ports);
  if (directionX !== 0 || directionY !== 0) {
    if (applyFearKnockback(skillTarget.actor, monster, ports, directionX, directionY))
      monster.攻击冷却回合剩余++;
  }
  if (!targetCurrent()) return true;
  invoke(ports.effects.getPlanCellEffects, skillTarget.actor, [
    [{ x: skillTarget.actor.position.x, y: skillTarget.actor.position.y }],
    ports.data.fearColor.slice(1),
  ]);
  return true;
}
