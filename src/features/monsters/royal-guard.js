const excludedSummonNames = new Set([
  '大魔法师',
  '米诺陶',
  '皇家守卫',
  '复活怪物',
  '萨满怪物',
  '巨人怪物',
  '蜈蚣怪物',
]);

function invoke(selector, actor, args) {
  return Reflect.apply(selector(actor), undefined, args);
}

function resolveTarget(actor, guard, ports) {
  return typeof ports.targeting?.resolve === 'function'
    ? ports.targeting.resolve(actor, guard)
    : { actor, position: actor.position, pets: actor.activePets };
}

export function updateRoyalGuardSkillCooldown(guard) {
  for (const skillName in guard.技能冷却剩余) {
    if (guard.技能冷却剩余[skillName] > 0) guard.技能冷却剩余[skillName]--;
  }
}

export function moveRoyalGuard(actor, guard, ports, moveBase) {
  const throne = ports.world.monsters.find((monster) => monster instanceof ports.types.throneGuardian);
  let target = resolveTarget(actor, guard, ports)?.position;
  if (throne && !guard.独立) {
    const distance = Math.abs(guard.x - throne.x) + Math.abs(guard.y - throne.y);
    if (distance > guard.守护距离) target = throne;
  }
  if (!target) {
    guard.目标路径 = null;
    return false;
  }
  guard.目标路径 = guard.计算路径(target.x, target.y);
  moveBase();
}

export function executeRoyalGuardSlash(actor, guard, ports, resolvedTarget) {
  const skillTarget = resolvedTarget ?? resolveTarget(actor, guard, ports);
  if (!skillTarget) return false;
  const targetCurrent = ports.targeting.captureActor?.(skillTarget.actor) ?? (() => true);
  if (!targetCurrent()) return false;
  const dx = skillTarget.position.x - guard.x;
  const dy = skillTarget.position.y - guard.y;
  if (dx === 0 && dy === 0) return false;

  const length = Math.sqrt(dx * dx + dy * dy);
  const endX = Math.round(guard.x + (dx / length) * 10);
  const endY = Math.round(guard.y + (dy / length) * 10);
  const chargePath = invoke(ports.effects.getStraightPath, actor, [guard.x, guard.y, endX, endY]).slice(1);
  if (chargePath.length === 0) return false;

  let landing = { x: guard.x, y: guard.y };
  const actualPath = [];
  for (const point of chargePath) {
    const cell = ports.world.dungeon[point.y]?.[point.x];
    if (
      !cell ||
      cell.背景类型 === ports.data.cellTypes.墙壁 ||
      (cell.关联物品 && cell.关联物品.阻碍怪物) ||
      !invoke(ports.effects.getPositionAvailable, actor, [point.x, point.y, false])
    )
      break;
    actualPath.push(point);
    landing = point;
  }
  if (actualPath.length === 0) return false;

  invoke(ports.effects.getPlanCellEffects, actor, [actualPath, 'FFFFFF', 10]);
  if (actualPath.some((point) => point.x === skillTarget.position.x && point.y === skillTarget.position.y))
    invoke(ports.effects.getDamageActor, skillTarget.actor, [guard.攻击力 * 1.2, guard, skillTarget.actor]);

  for (const pet of skillTarget.pets) {
    if (
      pet &&
      (ports.targeting.isPetCurrent?.(skillTarget.actor, pet) ?? targetCurrent()) &&
      pet.是否已放置 &&
      !pet.自定义数据.get('休眠中') &&
      actualPath.some((point) => point.x === pet.x && point.y === pet.y) &&
      pet.层数 == ports.world.currentFloor
    ) {
      const damagePet = ports.effects.getDamagePet(skillTarget.actor, pet);
      Reflect.apply(damagePet, pet, [guard.攻击力 * 1.2]);
      invoke(ports.effects.getLog, actor, [`${pet.名称} 被王权冲锋击中了！`, '警告']);
    }
  }

  const oldX = guard.x;
  const oldY = guard.y;
  ports.world.monsterAnimations.set(guard, {
    旧逻辑X: oldX,
    旧逻辑Y: oldY,
    目标逻辑X: landing.x,
    目标逻辑Y: landing.y,
    视觉X: oldX,
    视觉Y: oldY,
    动画开始时间: invoke(ports.effects.getNow, actor, []),
    正在动画: true,
  });
  guard.恢复背景类型();
  guard.x = landing.x;
  guard.y = landing.y;
  guard.保存新位置类型(guard.x, guard.y);
  const landingCell = ports.world.dungeon[guard.y][guard.x];
  landingCell.类型 = ports.data.cellTypes.怪物;
  landingCell.关联怪物 = guard;
  guard.技能冷却剩余.居合斩 = guard.技能冷却.居合斩;
  invoke(ports.effects.getNotify, actor, [`${guard.类型} 发动了居合斩！`, '警告']);
  return true;
}

export function executeRoyalGuardSummon(actor, guard, ports) {
  const position = invoke(ports.effects.getFindPosition, actor, [guard.x, guard.y]);
  if (!position || ports.world.monsters.length > 15) return false;
  const candidates = ports.world.monsterPool.上锁房间.filter(
    (entry) => !excludedSummonNames.has(entry.类.name),
  );
  const selected = candidates[Math.floor(invoke(ports.effects.getRandom, actor, []) * candidates.length)];
  const summoned = new selected.类({ 状态: ports.data.monsterStates.活跃 });
  if (!invoke(ports.effects.getPlaceMonster, actor, [summoned, position.x, position.y])) return false;
  invoke(ports.effects.getPlanCellEffects, actor, [[{ x: position.x, y: position.y }], '483D8B']);
  invoke(ports.effects.getNotify, actor, [`${guard.类型} 召唤了 ${summoned.类型}！`, '警告']);
  guard.技能冷却剩余.召唤 = guard.技能冷却.召唤;
  return true;
}

export function attackRoyalGuard(actor, guard, ports, attackBase) {
  updateRoyalGuardSkillCooldown(guard);
  const skillTarget = resolveTarget(actor, guard, ports);
  if (!skillTarget) return attackBase();
  const distance = Math.abs(guard.x - skillTarget.position.x) + Math.abs(guard.y - skillTarget.position.y);
  if (guard.技能冷却剩余.居合斩 <= 0 && distance > 1 && distance <= 6) {
    if (executeRoyalGuardSlash(actor, guard, ports, skillTarget)) return true;
  }
  if (guard.技能冷却剩余.召唤 <= 0 && executeRoyalGuardSummon(actor, guard, ports)) return true;
  return attackBase();
}

export function damageRoyalGuard(actor, guard, amount, source, ports, damageBase) {
  if (invoke(ports.effects.getRandom, actor, []) < guard.闪避几率) {
    invoke(ports.effects.getNotify, actor, [`${guard.类型} 灵巧地闪开了攻击！`, '成功']);
    invoke(ports.effects.getPlanCellEffects, actor, [[{ x: guard.x, y: guard.y }], 'FFFFFF']);
    return;
  }
  damageBase(amount, source);
  if (guard.当前生命值 <= 0)
    invoke(ports.effects.getLog, actor, [`${guard.类型} 倒下了，守护者的护盾产生了一丝裂痕...`, '信息']);
}
