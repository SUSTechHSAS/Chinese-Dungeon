function invoke(selector, actor, args) {
  return Reflect.apply(selector(actor), undefined, args);
}

/**
 * Preserve the original stepwise pull, including diagonal PRNG and first-blocked-cell rules. The
 * pulled body is the leech's target (another player's in co-op); the capabilities stay the actor's.
 */
export function suckEnergyLeechPlayer(actor, monster, ports, body = actor) {
  if (!body || ports.target?.canTargetActor?.(body) === false || body.attributes?.当前生命值 <= 0)
    return { 成功吸附: false, 新玩家X: body?.position.x, 新玩家Y: body?.position.y };
  const targetCurrent = ports.target?.captureActor?.(body) ?? (() => true);
  const bodyMovement = ports.target?.getPullMovement?.(actor, body);
  let success = false;
  let currentX = body.position.x;
  let currentY = body.position.y;
  let nextX = currentX;
  let nextY = currentY;

  for (let index = 0; index < monster.吸附距离; index++) {
    if (!targetCurrent()) break;
    const dx = monster.x - currentX;
    const dy = monster.y - currentY;
    if (dx === 0 && dy === 0) break;

    let moveX = currentX;
    let moveY = currentY;
    if (Math.abs(dx) > Math.abs(dy)) moveX += Math.sign(dx);
    else if (Math.abs(dy) > Math.abs(dx)) moveY += Math.sign(dy);
    else if (invoke(ports.effects.getRandom, actor, []) < 0.5) moveX += Math.sign(dx);
    else moveY += Math.sign(dy);

    if (moveX === monster.x && moveY === monster.y) break;
    if (ports.target?.canPullTo?.(body, moveX, moveY) === false) break;
    const allowed = typeof bodyMovement === 'function'
      ? Reflect.apply(bodyMovement, undefined, [currentX, currentY, moveX, moveY])
      : invoke(ports.effects.getCheckMovement, actor, [currentX, currentY, moveX, moveY]);
    if (!allowed) break;

    const cell = ports.world.dungeon[moveY]?.[moveX];
    if (
      !cell ||
      [ports.data.cellTypes.墙壁, ports.data.cellTypes.上锁的门].includes(cell.背景类型) ||
      cell.关联怪物
    )
      break;

    nextX = moveX;
    nextY = moveY;
    currentX = moveX;
    currentY = moveY;
    success = true;
  }

  return { 成功吸附: success && targetCurrent(), 新玩家X: nextX, 新玩家Y: nextY };
}

export function moveEnergyLeechMonster(actor, monster, ports, moveBase) {
  if (monster.吸附冷却剩余 > 0) monster.吸附冷却剩余--;

  // Several players: the leech pulls the player it is after. Without the capability, the actor.
  const body = typeof ports.target?.body === 'function' ? ports.target.body(actor, monster) : actor;
  if (!body) return false;
  const targetCurrent = ports.target?.captureActor?.(body) ?? (() => true);
  const distance = Math.abs(monster.x - body.position.x) + Math.abs(monster.y - body.position.y);
  if (distance <= monster.吸附距离 && monster.吸附冷却剩余 <= 0) {
    const path = invoke(ports.effects.getStraightPath, actor, [
      body.position.x,
      body.position.y,
      monster.x,
      monster.y,
    ]);
    if (path && path.length > 1) {
      invoke(ports.effects.getPlanCellEffects, actor, [path.slice(1, -1), '8A2BE2']);
      const result = suckEnergyLeechPlayer(actor, monster, ports, body);
      if (result.成功吸附 && targetCurrent()) {
        const oldX = body.position.x;
        const oldY = body.position.y;
        body.position.x = result.新玩家X;
        body.position.y = result.新玩家Y;
        body.playerAnimation = {
          正在动画: true,
          旧逻辑X: oldX,
          旧逻辑Y: oldY,
          目标逻辑X: body.position.x,
          目标逻辑Y: body.position.y,
          视觉X: oldX,
          视觉Y: oldY,
          动画开始时间: invoke(ports.effects.getNow, actor, []),
        };
        if (body === actor) invoke(ports.effects.getAddLog, actor, ['你被吸能怪物拉近了！', '警告']);
        invoke(ports.effects.getLanding, body, [oldX, oldY, body.position.x, body.position.y]);
        if (!targetCurrent()) return false;
        if (body === actor) invoke(ports.effects.getUpdateCamera, actor, []);
        invoke(ports.effects.getRender, actor, []);
        monster.吸附冷却剩余 = monster.吸附冷却;
      }
    }
  }
  moveBase();
}

export function attackEnergyLeechMonster(actor, monster, ports, attackBase) {
  if (ports.world.monsterStatuses.get(monster)?.类型 === '冻结') return false;
  if (monster.攻击冷却回合剩余 > 0) {
    monster.攻击冷却回合剩余 -= 1;
    return false;
  }

  invoke(ports.effects.getHealthBar, actor, [monster]);
  if (!monster.通向目标路径 || monster.通向目标路径.length > monster.攻击范围) return false;

  if (ports.world.monsterStatuses.get(monster)?.类型 === '魅惑') {
    if (monster.魅惑目标怪物 !== monster && monster.魅惑目标怪物 !== null) {
      monster.魅惑目标怪物?.受伤(monster.攻击力, monster);
      monster.攻击冷却回合剩余 = monster.攻击冷却;
      invoke(ports.effects.getPlanCellEffects, actor, [monster.通向目标路径]);
      return true;
    }
    return false;
  }

  const victim = typeof ports.target?.victim === 'function' ? ports.target.victim(actor, monster) : actor;
  const targetCurrent = victim && ports.target?.captureActor?.(victim);
  const success = attackBase();
  if (success) {
    // The energy drained is the hit player's own (another player's body in co-op).
    if (!victim || ports.target?.canTargetActor?.(victim) === false || targetCurrent?.() === false)
      return success;
    const amount = Math.max(monster.最小吸能, Math.ceil(monster.攻击力 * monster.吸能比例));
    if (invoke(ports.effects.getSpendEnergy, victim, [amount])) invoke(ports.effects.getShowHud, victim, []);
  }
  return success;
}
