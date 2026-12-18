import { roundDurability } from '../items/durability.js';
function invoke(selector, actor, args) {
  return Reflect.apply(selector(actor), undefined, args);
}

function ownerPosition(minion) {
  return minion.主人;
}

const casting = new WeakMap();

function canTarget(monster, ports) {
  return (
    monster?.状态 === ports.data.monsterStates.活跃 &&
    monster.当前生命值 > 0 &&
    !(monster instanceof ports.types.skeletonMinion) &&
    !(monster instanceof ports.types.rangedTrap) &&
    !(monster instanceof ports.types.patrolMonster) &&
    (!ports.canTarget || ports.canTarget(monster))
  );
}

function findPath(actor, minion, x, y, ports) {
  const path = ports.navigation.getPath(actor, minion);
  return Reflect.apply(path, minion, [x, y]);
}

export function findNearestSkeletonMonsterTarget(actor, minion, ports) {
  let nearestDistance = Infinity;
  const owner = ownerPosition(minion);
  // Keep the captured owner identity for exclusion checks, but preserve the old
  // fallback value shape as a fresh coordinate object.
  let nearestTarget = { x: owner.x, y: owner.y };

  ports.world.monsters.forEach((monster) => {
    if (canTarget(monster, ports)) {
      const distance = Math.abs(minion.x - monster.x) + Math.abs(minion.y - monster.y);
      if (
        distance < nearestDistance &&
        invoke(ports.effects.getLineOfSight, actor, [
          minion.x,
          minion.y,
          monster.x,
          monster.y,
          minion.跟踪距离,
        ])
      ) {
        nearestDistance = distance;
        nearestTarget = monster;
      }
    }
  });
  minion.仇恨 = nearestTarget;
  return nearestTarget;
}

export function selectSkeletonTarget(actor, minion, ports) {
  if (ports.world.monsters.includes(minion.仇恨) && canTarget(minion.仇恨, ports)) {
    const distance = Math.abs(minion.x - minion.仇恨.x) + Math.abs(minion.y - minion.仇恨.y);
    if (
      distance < minion.跟踪距离 &&
      invoke(ports.effects.getLineOfSight, actor, [
        minion.x,
        minion.y,
        minion.仇恨.x,
        minion.仇恨.y,
        minion.跟踪距离,
      ])
    )
      return minion.仇恨;
  }
  return findNearestSkeletonMonsterTarget(actor, minion, ports);
}

export function moveSkeletonMinion(actor, minion, ports, moveBase) {
  if (!ports.managedLifetime) {
    if (minion.生命周期 > 0) minion.生命周期--;
    else {
      if (ports.retire) ports.retire(minion);
      else minion.受伤(999, '消散');
      return;
    }
  }
  if (minion.当前生命值 <= 0) return;
  if (!actor.summons.some((summon) => summon === minion)) {
    if (ports.retire) ports.retire(minion);
    else minion.受伤(999, '消散');
    return;
  }
  minion.战斗爽 = true;

  const target = selectSkeletonTarget(actor, minion, ports);
  if (!target) {
    const owner = ownerPosition(minion);
    const distance = Math.abs(minion.x - owner.x) + Math.abs(minion.y - owner.y);
    if (distance > 2) {
      minion.目标路径 = findPath(actor, minion, owner.x, owner.y, ports);
      if (minion.目标路径 && minion.目标路径.length > 0) moveBase();
    }
    return;
  }

  const distance = Math.abs(minion.x - target.x) + Math.abs(minion.y - target.y);
  if (distance) {
    minion.目标路径 = findPath(actor, minion, target.x, target.y, ports);
    if (minion.目标路径 && minion.目标路径.length > 0) moveBase();
  }
}

export function moveMercenaryMinion(actor, minion, ports, moveSkeletonBase) {
  if (minion.当前生命值 <= 0 || !actor.summons.includes(minion)) return;
  const target = selectSkeletonTarget(actor, minion, ports);
  if (!target) {
    const owner = ownerPosition(minion);
    const distance = Math.abs(minion.x - owner.x) + Math.abs(minion.y - owner.y);
    if (distance > 2) {
      minion.目标路径 = findPath(actor, minion, owner.x, owner.y, ports);
      if (minion.目标路径 && minion.目标路径.length > 0) moveSkeletonBase();
    }
    return;
  }
  minion.目标路径 = findPath(actor, minion, target.x, target.y, ports);
  if (minion.目标路径 && minion.目标路径.length > 0) moveSkeletonBase();
}

export function attackSkeletonMinion(actor, minion, ports) {
  const target = minion.仇恨;
  if (
    target &&
    typeof target.受伤 === 'function' &&
    (!ports.canTarget || ports.canTarget(target)) &&
    !invoke(ports.effects.getDeepCompare, actor, [target, ownerPosition(minion)])
  ) {
    const distance = Math.abs(minion.x - target.x) + Math.abs(minion.y - target.y);
    if (distance <= minion.攻击范围) {
      const damage = minion.攻击力;
      if (!Number.isFinite(damage) || damage < 0) return false;
      if (ports.damage) ports.damage(target, damage, minion);
      else target.受伤(damage, minion);
      invoke(ports.effects.getPlanCellEffects, actor, [
        invoke(ports.effects.getStraightPath, actor, [minion.x, minion.y, target.x, target.y]),
      ]);
      return true;
    }
  }
  return false;
}

function knockBackSkeletonMinion(actor, minion, source, ports) {
  let dx = minion.x - source.x;
  let dy = minion.y - source.y;
  let directionX = 0;
  let directionY = 0;

  if (Math.abs(dx) > Math.abs(dy)) {
    directionX =
      Math.sign(dx) || (dy === 0 ? (invoke(ports.effects.getRandom, actor, []) < 0.5 ? 1 : -1) : 0);
  } else if (Math.abs(dy) > Math.abs(dx)) {
    directionY =
      Math.sign(dy) || (dx === 0 ? (invoke(ports.effects.getRandom, actor, []) < 0.5 ? 1 : -1) : 0);
  } else if (dx !== 0) directionX = Math.sign(dx);
  else if (dy !== 0) directionY = Math.sign(dy);

  const nextX = minion.x + directionX;
  const nextY = minion.y + directionY;
  if (
    invoke(ports.effects.getPositionAvailable, actor, [nextX, nextY, true, false]) &&
    invoke(ports.effects.getCheckMovement, actor, [minion.x, minion.y, nextX, nextY])
  ) {
    const oldX = minion.x;
    const oldY = minion.y;
    minion.恢复背景类型();
    minion.保存新位置类型(nextX, nextY);
    minion.x = nextX;
    minion.y = nextY;
    const cell = ports.world.dungeon?.[nextY]?.[nextX];
    if (cell) {
      cell.关联怪物 = minion;
      cell.类型 = ports.data.cellTypes.怪物;
    }
    ports.world.monsterAnimations.set(minion, {
      旧逻辑X: oldX,
      旧逻辑Y: oldY,
      目标逻辑X: nextX,
      目标逻辑Y: nextY,
      视觉X: oldX,
      视觉Y: oldY,
      动画开始时间: invoke(ports.effects.getNow, actor, []),
      正在动画: true,
    });
  }
}

export function damageSkeletonMinion(actor, minion, amount, source, ports) {
  if (!Number.isFinite(amount) || amount < 0) return;
  const owner = ownerPosition(minion);
  if (source === owner || source instanceof ports.types.skeletonMinion) return;
  minion.当前生命值 -= amount;
  if (minion.当前生命值 <= 0) {
    if (ports.retire) {
      ports.retire(minion);
      return;
    }
    minion.恢复背景类型();
    ports.world.monsters = ports.world.monsters.filter((monster) => monster !== minion);
    actor.summons = actor.summons.filter((summon) => summon !== minion);
    ports.world.monsterAnimations?.delete(minion);
    ports.world.monsterStatuses?.delete(minion);
    minion.血条元素?.remove();
    minion.血条元素 = null;
    invoke(ports.effects.getPlanCellEffects, actor, [[{ x: minion.x, y: minion.y }], 'FFFFFF']);
    return;
  }
  if (source instanceof ports.types.monster) knockBackSkeletonMinion(actor, minion, source, ports);
}

function createAndPlaceMinion(actor, configuration, position, ports) {
  ports.check?.();
  const minion = ports.createMinion
    ? ports.createMinion(configuration)
    : new ports.types.skeletonMinion(configuration);
  let committed = false;
  try {
    ports.check?.();
    if (!invoke(ports.effects.getPlaceMonster, actor, [minion, position.x, position.y])) return false;
    ports.check?.();
    actor.summons.push(minion);
    ports.commitMinion?.(minion);
    committed = true;
    return minion;
  } finally {
    if (!committed) ports.discardMinion?.(minion);
  }
}

function findSummonPosition(actor, staff, userPosition, ports) {
  return invoke(ports.effects.getFindPosition, actor, [userPosition.x, userPosition.y]);
}

function noSpace(actor, ports) {
  invoke(ports.effects.getNotify, actor, ['周围没有空间召唤仆从！', '错误']);
}

export function useNecromancerStaff(actor, staff, userPosition, ports) {
  if (casting.has(staff)) return false;
  casting.set(staff, true);
  try {
    return castNecromancerStaff(actor, staff, userPosition, ports);
  } finally {
    casting.delete(staff);
  }
}

function castNecromancerStaff(actor, staff, userPosition, ports) {
  ports.check?.();
  if (userPosition === undefined) userPosition = actor.position;
  if (ports.canStart && !ports.canStart(userPosition)) return false;
  const data = staff.自定义数据;
  const remaining = data.get('冷却剩余');
  const limit = data.get('最大仆从数');
  if (!Number.isFinite(remaining) || remaining < 0 || !Number.isSafeInteger(limit) || limit <= 0)
    return false;
  if (remaining > 0) {
    invoke(ports.effects.getNotify, actor, ['法杖还未准备好！', '错误']);
    return false;
  }
  if (actor.summons.length >= limit) {
    invoke(ports.effects.getNotify, actor, ['你无法控制更多的仆从！', '警告']);
    return false;
  }

  const durability = data.get('耐久');
  const wear = ports.getDurabilityCost ? ports.getDurabilityCost() : staff.耐久消耗;
  const cooldown = ports.getCooldown ? ports.getCooldown() : staff.最终冷却回合;
  ports.check?.();
  if (
    !Number.isFinite(durability) ||
    durability <= 0 ||
    !Number.isFinite(wear) ||
    wear < 0 ||
    !Number.isFinite(cooldown) ||
    cooldown < 0
  )
    return false;
  const configuration = { 强化: staff.强化, 主人: actor.position };

  let position = findSummonPosition(actor, staff, userPosition, ports);
  if (!position) {
    noSpace(actor, ports);
    return false;
  }
  let minion = createAndPlaceMinion(actor, configuration, position, ports);
  let placed = false;
  if (minion) {
    invoke(ports.effects.getNotify, actor, ['骷髅仆从响应了你的召唤！', '成功']);
    invoke(ports.effects.getPlanCellEffects, actor, [[{ x: position.x, y: position.y }], '8A2BE2']);
    data.set('冷却剩余', cooldown);
    invoke(ports.effects.getUpdateEquipment, actor, []);
    placed = true;
  }
  if (!placed) return false;

  data.set('耐久', roundDurability(durability - wear));
  ports.commitCast?.();
  if (data.get('耐久') <= 0) {
    invoke(ports.effects.getDestroyItem, actor, [staff.唯一标识, true]);
    invoke(ports.effects.getNotify, actor, [`${staff.名称} 已损坏！`, '警告']);
  }
  if (invoke(ports.effects.getRandom, actor, []) < 0.5 && actor.summons.length < limit) {
    position = findSummonPosition(actor, staff, userPosition, ports);
    if (!position) {
      noSpace(actor, ports);
      return true;
    }
    minion = createAndPlaceMinion(actor, configuration, position, ports);
    if (minion) {
      invoke(ports.effects.getPlanCellEffects, actor, [[{ x: position.x, y: position.y }], '8A2BE2']);
      return true;
    }
  }
  return true;
}
