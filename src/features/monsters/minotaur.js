import { captureMonsterAreaTargets, isMonsterAreaPetTargetCurrent } from './area-targets.js';

function assertActor(actor, ports) {
  if (actor !== ports.actor) throw new TypeError('Minotaur action requires this runtime local actor');
}

function invoke(selector, actor, ports, args) {
  assertActor(actor, ports);
  return Reflect.apply(selector(actor), undefined, args);
}

function resolveTarget(actor, monster, ports) {
  assertActor(actor, ports);
  return ports.target.resolve(actor, monster);
}

export function initializeMinotaurSkillCooldowns(random) {
  return {
    高速冲撞: 0,
    喷火: Math.floor(random() * 3),
    喷射毒液: Math.floor(random() * 4),
    战争践踏: Math.floor(random() * 5),
    异墙凸起: Math.floor(random() * 8),
  };
}

export function updateMinotaurSkillCooldown(actor, monster, ports) {
  assertActor(actor, ports);
  for (const skill in monster.技能冷却剩余) {
    if (monster.技能冷却剩余[skill] > 0 && invoke(ports.effects.getRandom, actor, ports, []) < 0.5) {
      monster.技能冷却剩余[skill]--;
    }
  }
}

export function chooseMinotaurTarget(actor, monster, ports) {
  const skillTarget = resolveTarget(actor, monster, ports);
  if (monster.当前生命值 < monster.生命值 * 0.7) {
    let nearestPotionPosition = null;
    let minimumDistance = Infinity;
    const Potion = ports.types.getHealingPotion(actor);
    for (let y = 0; y < ports.world.dungeonSize; y++) {
      for (let x = 0; x < ports.world.dungeonSize; x++) {
        const item = ports.world.dungeon[y]?.[x]?.关联物品;
        if (item instanceof Potion) {
          if (Math.abs(monster.x - x) + Math.abs(monster.y - y) === 1) {
            monster.目标 = { x: monster.x, y: monster.y, 药水本体X: x, 药水本体Y: y };
            return monster.目标;
          }
          const directions = [
            [0, -1],
            [0, 1],
            [-1, 0],
            [1, 0],
          ];
          for (const [dx, dy] of directions) {
            const adjacentX = x + dx;
            const adjacentY = y + dy;
            if (
              adjacentX >= 0 &&
              adjacentX < ports.world.dungeonSize &&
              adjacentY >= 0 &&
              adjacentY < ports.world.dungeonSize &&
              invoke(ports.effects.getPositionAvailable, actor, ports, [adjacentX, adjacentY, false])
            ) {
              const distance = Math.abs(monster.x - adjacentX) + Math.abs(monster.y - adjacentY);
              if (distance < minimumDistance) {
                minimumDistance = distance;
                nearestPotionPosition = { x: adjacentX, y: adjacentY, 药水本体X: x, 药水本体Y: y };
              }
            }
          }
        }
      }
    }
    if (nearestPotionPosition) {
      monster.目标 = nearestPotionPosition;
      return nearestPotionPosition;
    }
  }
  if (!skillTarget) {
    monster.目标 = null;
    return null;
  }
  monster.目标 = skillTarget.position;
  return { x: skillTarget.position.x, y: skillTarget.position.y };
}

function drinkAdjacentPotion(actor, monster, potionTarget, ports) {
  const potionCell = ports.world.dungeon[potionTarget.药水本体Y]?.[potionTarget.药水本体X];
  if (!potionCell || !(potionCell.关联物品 instanceof ports.types.getHealingPotion(actor))) return;

  monster.当前生命值 = Math.min(monster.生命值, monster.当前生命值 + 50);
  potionCell.关联物品 = null;
  if (potionCell.类型 === ports.data.cellTypes.物品) potionCell.类型 = null;
  invoke(ports.effects.getLog, actor, ports, [`${monster.类型} 喝下了治疗药水，恢复了生命！`, '信息']);
  monster.绘制血条();
  const mazeSize = 85;
  const offsetX = Math.floor((ports.world.dungeonSize - mazeSize) / 2);
  const offsetY = Math.floor((ports.world.dungeonSize - mazeSize) / 2);
  let placed = false;
  for (let attempt = 0; attempt < 100 && !placed; attempt++) {
    const potionX = offsetX + Math.floor(invoke(ports.effects.getRandom, actor, ports, []) * mazeSize);
    const potionY = offsetY + Math.floor(invoke(ports.effects.getRandom, actor, ports, []) * mazeSize);
    if (
      invoke(ports.effects.getPositionAvailable, actor, ports, [potionX, potionY, false]) &&
      ports.world.dungeon[potionY]?.[potionX]?.背景类型 === ports.data.cellTypes.走廊
    ) {
      const HealingPotion = ports.types.getHealingPotion(actor);
      invoke(ports.effects.getPlaceItem, actor, ports, [new HealingPotion({ 强化: true }), potionX, potionY]);
      placed = true;
    }
  }
  invoke(ports.effects.getRender, actor, ports, []);
}

export function moveMinotaur(actor, monster, ports, moveBase) {
  assertActor(actor, ports);
  monster.更新技能冷却(actor);
  // The turn already scanned the floor for this potion. Direct skill calls can lack a route.
  const target = monster.通向目标路径 && monster.目标?.药水本体X !== undefined
    ? monster.目标
    : monster.选择目标(actor);
  if (!target) {
    monster.目标路径 = null;
    monster.通向目标路径 = null;
    return false;
  }
  if (target.药水本体X !== undefined) {
    if (Math.abs(monster.x - target.药水本体X) + Math.abs(monster.y - target.药水本体Y) === 1) {
      drinkAdjacentPotion(actor, monster, target, ports);
      return;
    }
    monster.目标路径 = monster.计算路径(target.x, target.y);
    if (monster.目标路径) {
      moveBase();
      const distanceToPotion =
        Math.abs(monster.x - target.药水本体X) + Math.abs(monster.y - target.药水本体Y);
      if (distanceToPotion === 1) drinkAdjacentPotion(actor, monster, target, ports);
    }
  } else {
    monster.目标路径 = monster.计算路径(target.x, target.y);
    moveBase();
  }
}

export function attackMinotaur(actor, monster, ports, attackBase) {
  const skillTarget = resolveTarget(actor, monster, ports);
  if (!skillTarget) return false;
  const targetDistance =
    Math.abs(monster.x - skillTarget.position.x) + Math.abs(monster.y - skillTarget.position.y);
  const availableSkills = [];
  if (targetDistance >= 8 && monster.技能冷却剩余.高速冲撞 <= 0) availableSkills.push('高速冲撞');
  if (targetDistance <= 4 && monster.技能冷却剩余.喷火 <= 0) availableSkills.push('喷火');
  if (targetDistance <= 5 && monster.技能冷却剩余.喷射毒液 <= 0) availableSkills.push('喷射毒液');
  if (targetDistance <= 3 && monster.技能冷却剩余.战争践踏 <= 0) availableSkills.push('战争践踏');
  if (targetDistance > 2 && targetDistance < 7 && monster.技能冷却剩余.异墙凸起 <= 0)
    availableSkills.push('异墙凸起');

  if (availableSkills.length > 0) {
    const selectedSkill =
      availableSkills[Math.floor(invoke(ports.effects.getRandom, actor, ports, []) * availableSkills.length)];
    switch (selectedSkill) {
      case '高速冲撞':
        return monster.高速冲撞(actor);
      case '喷火':
        return monster.喷火(actor);
      case '喷射毒液':
        return monster.喷射毒液(actor);
      case '战争践踏':
        return monster.战争践踏(actor);
      case '异墙凸起':
        return monster.异墙凸起(actor);
    }
  } else if (targetDistance <= monster.攻击范围) {
    return attackBase();
  }
  return false;
}

function applyStun(
  actor,
  ports,
  duration,
  { target, includeTarget = false, strength, includeStrength = false } = {},
) {
  const StatusEffect = ports.types.getStatusEffect(actor);
  const args = [
    '眩晕',
    ports.data.effectColorNumbers[ports.data.effectNameNumbers.眩晕],
    ports.data.effectIcons.眩晕,
    duration,
  ];
  if (includeTarget) args.push(null, null, target);
  if (includeStrength) args.push(strength);
  return new StatusEffect(...args);
}

export function chargeMinotaur(actor, monster, ports) {
  const skillTarget = resolveTarget(actor, monster, ports);
  if (!skillTarget || monster.技能冷却剩余.高速冲撞 > 0 || monster.选择目标(actor)?.药水本体X !== undefined)
    return false;

  const damage = monster.攻击力 * 1.5;
  const targets = captureMonsterAreaTargets(actor, monster, skillTarget, ports).index();
  const chargeRange = 10;
  const landingRange = 4;
  const dx = skillTarget.position.x - monster.x;
  const dy = skillTarget.position.y - monster.y;
  if (dx === 0 && dy === 0) return false;

  let dirX;
  let dirY;
  if (Math.abs(dx) > Math.abs(dy)) {
    dirX = Math.sign(dx);
    dirY = 0;
  } else {
    dirX = 0;
    dirY = Math.sign(dy);
  }

  const chargePath = [];
  let hitActor = false;
  let collisionPosition = skillTarget.position;
  let hitObsidian = false;
  for (let i = 1; i <= chargeRange; i++) {
    const x = monster.x + i * dirX;
    const y = monster.y + i * dirY;
    const cell = ports.world.dungeon[y]?.[x];
    if (cell?.关联物品 instanceof ports.types.getBlackObsidian(actor)) {
      hitObsidian = true;
      break;
    }
    if (!cell || cell.关联怪物 || cell.关联物品?.阻碍怪物) break;
    chargePath.push({ x, y });
    const body = targets.bodiesAt(x, y)[0];
    if (body) {
      collisionPosition = body.position;
      invoke(ports.effects.getPlayerDamage, actor, ports, [damage, monster, body.actor]);
      targets.invalidate();
      hitActor = true;
      break;
    }
    for (const candidate of targets.petsAt(x, y)) {
      if (!isMonsterAreaPetTargetCurrent(candidate)) continue;
      const receiveDamage = ports.effects.getDamagePet(candidate.owner.actor, candidate.pet);
      Reflect.apply(receiveDamage, candidate.pet, [damage]);
      targets.invalidate();
    }
  }

  if (hitActor) {
    for (let i = 1; i <= landingRange; i++) {
      const x = collisionPosition.x + i * dirX;
      const y = collisionPosition.y + i * dirY;
      if (x < 0 || x >= ports.world.dungeonSize || y < 0 || y >= ports.world.dungeonSize) break;
      const cell = ports.world.dungeon[y]?.[x];
      if (!cell || cell.关联怪物 || cell.关联物品?.阻碍怪物 ||
          cell.关联物品 instanceof ports.types.getBlackObsidian(actor)) break;
      chargePath.push({ x, y });
    }
  }

  let landing = { x: monster.x, y: monster.y };
  for (const point of chargePath) {
    const cell = ports.world.dungeon[point.y]?.[point.x];
    if (monster.位置合法(point.x, point.y)) landing = { x: point.x, y: point.y };
    else break;
    if (cell.背景类型 === ports.data.cellTypes.墙壁) cell.背景类型 = ports.data.cellTypes.走廊;
  }
  if (chargePath.length === 0 && !hitObsidian) return false;

  const oldX = monster.x;
  const oldY = monster.y;
  monster.恢复背景类型();
  monster.x = landing.x;
  monster.y = landing.y;
  monster.保存新位置类型(monster.x, monster.y);
  ports.world.dungeon[monster.y][monster.x].类型 = ports.data.cellTypes.怪物;
  ports.world.dungeon[monster.y][monster.x].关联怪物 = monster;
  invoke(ports.effects.getBuildWalls, actor, ports, []);
  ports.world.monsterAnimations.set(monster, {
    旧逻辑X: oldX,
    旧逻辑Y: oldY,
    目标逻辑X: monster.x,
    目标逻辑Y: monster.y,
    视觉X: oldX,
    视觉Y: oldY,
    动画开始时间: invoke(ports.effects.getNow, actor, ports, []),
    正在动画: true,
  });
  invoke(ports.effects.getPlanCellEffects, actor, ports, [chargePath, 'FF4500']);

  if (hitObsidian) {
    applyStun(actor, ports, 3, { target: monster, includeTarget: true, strength: 1, includeStrength: true });
    invoke(ports.effects.getNotify, actor, ports, [`${monster.类型} 撞到了黑曜石，晕了过去！`, '成功']);
    invoke(ports.effects.getLog, actor, ports, [`${monster.类型} 撞击黑曜石眩晕了！`, '成功']);
  } else {
    invoke(ports.effects.getLog, actor, ports, ['米诺陶发动了高速冲撞！', '警告']);
  }
  monster.技能冷却剩余.高速冲撞 = monster.技能冷却.高速冲撞;
  return true;
}

export function breatheFire(actor, monster, ports) {
  const skillTarget = resolveTarget(actor, monster, ports);
  if (!skillTarget || monster.技能冷却剩余.喷火 > 0) return false;
  const area = captureMonsterAreaTargets(actor, monster, skillTarget, ports);
  const targets = area.index();
  const range = 4;
  const directions = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];
  const flameCells = [];
  for (const [dx, dy] of directions) {
    let lastX = monster.x;
    let lastY = monster.y;
    for (let i = 0; i <= range; i++) {
      const x = monster.x + i * dx;
      const y = monster.y + i * dy;
      if (x < 0 || x >= ports.world.dungeonSize || y < 0 || y >= ports.world.dungeonSize) break;
      const previousCell = ports.world.dungeon[lastY]?.[lastX];
      const cell = ports.world.dungeon[y]?.[x];
      if (!previousCell || !cell) break;
      const movement = invoke(ports.effects.getMoveDirection, actor, ports, [lastX, lastY, x, y]);
      if (previousCell.墙壁[movement.当前墙] || cell.墙壁[movement.反方向墙]) break;
      flameCells.push({ x, y });
      lastX = x;
      lastY = y;
    }
  }
  flameCells.forEach(({ x, y }) => {
    invoke(ports.effects.getPlanCellEffects, actor, ports, [[{ x, y }], 'FFA500']);
    for (const entry of targets.bodiesAt(x, y)) {
      if (!entry.current()) continue;
      invoke(ports.effects.getPlayerDamage, actor, ports, [monster.攻击力, monster, entry.actor]);
      targets.invalidate();
    }
    for (const candidate of targets.petsAt(x, y)) {
      const receiveDamage = ports.effects.getDamagePet(candidate.owner.actor, candidate.pet);
      Reflect.apply(receiveDamage, candidate.pet, [monster.攻击力]);
      targets.invalidate();
    }
  });
  invoke(ports.effects.getLog, actor, ports, [`${monster.类型} 喷出了火焰！`, '警告']);
  monster.技能冷却剩余.喷火 = monster.技能冷却.喷火;
  return true;
}

export function sprayPoison(actor, monster, ports) {
  assertActor(actor, ports);
  if (monster.技能冷却剩余.喷射毒液 > 0) return false;
  const range = 3;
  const poisonCount = 5;
  const candidates = [];
  for (let dx = -range; dx <= range; dx++) {
    for (let dy = -range; dy <= range; dy++) {
      const x = monster.x + dx;
      const y = monster.y + dy;
      if (
        x >= 0 &&
        x < ports.world.dungeonSize &&
        y >= 0 &&
        y < ports.world.dungeonSize &&
        invoke(ports.effects.getPositionAvailable, actor, ports, [x, y, false])
      ) {
        candidates.push({ x, y });
      }
    }
  }
  for (let i = 0; i < Math.min(poisonCount, candidates.length); i++) {
    const position =
      candidates[Math.floor(invoke(ports.effects.getRandom, actor, ports, []) * candidates.length)];
    const PoisonItem = ports.types.getPoisonItem(actor);
    invoke(ports.effects.getPlaceItem, actor, ports, [
      new PoisonItem({ 强化: monster.强化 }),
      position.x,
      position.y,
    ]);
    candidates.splice(candidates.indexOf(position), 1);
  }
  invoke(ports.effects.getLog, actor, ports, [`${monster.类型} 喷射了毒液！`, '警告']);
  monster.技能冷却剩余.喷射毒液 = monster.技能冷却.喷射毒液;
  return true;
}

export function stompWar(actor, monster, ports) {
  const skillTarget = resolveTarget(actor, monster, ports);
  if (!skillTarget || monster.技能冷却剩余.战争践踏 > 0) return false;
  const area = captureMonsterAreaTargets(actor, monster, skillTarget, ports);
  const targets = area.index();
  const bodyTargets = new Map();
  const range = 3;
  const hitTargets = new Set();
  for (let dx = -range; dx <= range; dx++) {
    for (let dy = -range; dy <= range; dy++) {
      if (Math.abs(dx) + Math.abs(dy) > range) continue;
      const x = monster.x + dx;
      const y = monster.y + dy;
      if (x >= 0 && x < ports.world.dungeonSize && y >= 0 && y < ports.world.dungeonSize) {
        invoke(ports.effects.getPlanCellEffects, actor, ports, [[{ x, y }], 'A52A2A']);
        for (const entry of targets.bodiesAt(x, y)) {
          hitTargets.add(entry.position);
          bodyTargets.set(entry.position, entry);
        }
        for (const candidate of targets.petsAt(x, y)) hitTargets.add(candidate.pet);
        const cell = ports.world.dungeon[y]?.[x];
        if (cell?.关联怪物 && cell.关联怪物 !== monster) hitTargets.add(cell.关联怪物);
      }
    }
  }

  hitTargets.forEach((target) => {
    const entry = bodyTargets.get(target);
    if (entry) {
      if (entry.current())
        invoke(ports.effects.getPlayerDamage, actor, ports, [monster.攻击力, monster, entry.actor]);
      if (entry.current()) applyStun(entry.actor, ports, 3);
    } else if (area.current() && target instanceof ports.types.getMonster(actor)) {
      applyStun(actor, ports, 2, { target, includeTarget: true });
    }
  });
  invoke(ports.effects.getLog, actor, ports, [`${monster.类型} 发动了战争践踏！`, '警告']);
  monster.技能冷却剩余.战争践踏 = monster.技能冷却.战争践踏;
  return true;
}

export function raiseOddWall(actor, monster, ports) {
  const skillTarget = resolveTarget(actor, monster, ports);
  if (!skillTarget || monster.技能冷却剩余.异墙凸起 > 0) return false;
  // Downed teammates still occupy their cell and need to remain reachable for rescue.
  const bodies = ports.target.listWallBodies?.() ?? [skillTarget.actor];
  for (let i = 0; i < 15; i++) {
    const angle = invoke(ports.effects.getRandom, actor, ports, []) * Math.PI * 2;
    const distance = 2.5 + invoke(ports.effects.getRandom, actor, ports, []) * 2;
    const halfLength = 4 + invoke(ports.effects.getRandom, actor, ports, []) * 8;
    const centerX = skillTarget.position.x + Math.cos(angle) * distance;
    const centerY = skillTarget.position.y + Math.sin(angle) * distance;
    const wallDirX = -Math.sin(angle);
    const wallDirY = Math.cos(angle);
    const startX = centerX - wallDirX * halfLength;
    const startY = centerY - wallDirY * halfLength;
    const endX = centerX + wallDirX * halfLength;
    const endY = centerY + wallDirY * halfLength;
    const cells = invoke(ports.effects.getLineCells, actor, ports, [startX, startY, endX, endY]);
    if (
      cells.some((point) => bodies.some((body) => point.x === body.position.x && point.y === body.position.y))
    )
      continue;
    const validWallCells = cells.filter(({ x, y }) => {
      if (x < 0 || x >= ports.world.dungeonSize || y < 0 || y >= ports.world.dungeonSize) return false;
      const cell = ports.world.dungeon[y]?.[x];
      return (
        cell &&
        (cell.背景类型 === ports.data.cellTypes.走廊 || cell.背景类型 === ports.data.cellTypes.房间) &&
        !cell.关联物品 &&
        !cell.关联怪物
      );
    });
    if (validWallCells.length >= 4) {
      validWallCells.forEach(({ x, y }) => {
        const cell = ports.world.dungeon[y][x];
        const originalBackground = cell.背景类型;
        const TemporaryWall = ports.types.getTemporaryWallTimer(actor);
        const timer = new TemporaryWall({ 原背景类型: originalBackground });
        invoke(ports.effects.getPlaceItem, actor, ports, [timer, x, y]);
        cell.背景类型 = ports.data.cellTypes.墙壁;
        ports.world.allTimers.push(timer);
      });
      invoke(ports.effects.getBuildWalls, actor, ports, []);
      invoke(ports.effects.getPlanCellEffects, actor, ports, [validWallCells, '8B4513']);
      invoke(ports.effects.getLog, actor, ports, [`${monster.类型} 发动了异墙凸起！`, '警告']);
      monster.技能冷却剩余.异墙凸起 = monster.技能冷却.异墙凸起;
      return true;
    }
  }
  return false;
}
