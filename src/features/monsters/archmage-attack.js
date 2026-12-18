import { captureMonsterAreaTargets, isMonsterAreaPetTargetCurrent } from './area-targets.js';

function invokeMonsterMethod(actor, monster, name, ports) {
  const method = ports.effects.getMonsterMethod(actor, monster, name);
  if (ports.effects.isActorBoundSpell(actor, monster, name, method)) return method.call(monster, actor);
  return method.call(monster);
}

function attackPlayer(actor, monster, target, ports) {
  ports.effects.getPlayerDamage(actor).call(void 0, monster.攻击力, monster, target.actor);
}

function hitCell(actor, monster, area, index, x, y, cell, ports, excludeArchmage = false) {
  if (!area.current()) return null;
  if (
    cell?.关联怪物 &&
    cell.类型 === ports.data.cellTypes.怪物 &&
    cell.关联怪物?.状态 === ports.data.monsterStates.活跃 &&
    (!excludeArchmage || !(cell.关联怪物 instanceof ports.types.archmage))
  ) {
    cell.关联怪物.受伤(monster.攻击力, monster);
    index.invalidate();
    return 'monster';
  }
  const bodies = index.bodiesAt(x, y);
  if (bodies.length) {
    for (const body of bodies) {
      if (!body.current()) continue;
      attackPlayer(actor, monster, body, ports);
      index.invalidate();
    }
    return 'player';
  }
  const pets = index.petsAt(x, y);
  if (pets.length) {
    for (const candidate of pets) {
      if (!isMonsterAreaPetTargetCurrent(candidate)) continue;
      candidate.pet.受伤(monster.攻击力);
      index.invalidate();
    }
    return 'pet';
  }
  return null;
}

function canMove(actor, x, y, nextX, nextY, ports) {
  return ports.effects.getMovementCheck(actor).call(void 0, x, y, nextX, nextY);
}

function drawPath(actor, path, ports) {
  ports.effects.getPlanCellEffects(actor).call(void 0, path);
}

function attackStraightPattern(actor, monster, area, index, directions, ports) {
  directions.forEach((direction) => {
    if (!area.current()) return;
    let x = monster.x + direction.dx;
    let y = monster.y + direction.dy;
    const path = [];

    while (Math.abs(x - monster.x) + Math.abs(y - monster.y) <= monster.攻击范围) {
      if (!area.current()) return;
      if (!canMove(actor, x - direction.dx, y - direction.dy, x, y, ports)) break;

      const cell = ports.world.dungeon[y]?.[x];
      const hit = hitCell(actor, monster, area, index, x, y, cell, ports);
      if (hit === 'monster' || hit === 'player') break;

      path.push({ x, y });
      x += direction.dx;
      y += direction.dy;
    }
    if (area.current()) drawPath(actor, path, ports);
  });
}

function attackSpiralPattern(actor, monster, area, areaIndex, clockwise, ports) {
  const startingDirections = [
    { dx: 0, dy: -1 },
    { dx: 1, dy: 0 },
    { dx: 0, dy: 1 },
    { dx: -1, dy: 0 },
  ];
  const clockwiseDirections = [
    { dx: 1, dy: 0 },
    { dx: 0, dy: 1 },
    { dx: -1, dy: 0 },
    { dx: 0, dy: -1 },
  ];
  const counterclockwiseDirections = [
    { dx: 0, dy: -1 },
    { dx: -1, dy: 0 },
    { dx: 0, dy: 1 },
    { dx: 1, dy: 0 },
  ];

  startingDirections.forEach((startingDirection) => {
    if (!area.current()) return;
    let direction = startingDirection;
    let x = monster.x;
    let y = monster.y;
    const path = [];
    let layer = 0;

    while (Math.abs(x - monster.x) + Math.abs(y - monster.y) <= monster.攻击范围) {
      if (!area.current()) return;
      layer++;
      let steps = layer * 2 - 1;

      if (layer > 1) {
        const changes = clockwise ? clockwiseDirections : counterclockwiseDirections;
        let directionIndex = changes.findIndex(
          (entry) => entry.dx === direction.dx && entry.dy === direction.dy,
        );
        directionIndex = (directionIndex + 1) % 4;
        direction = changes[directionIndex];

        x += direction.dx;
        y += direction.dy;
        if (!canMove(actor, x - direction.dx, y - direction.dy, x, y, ports)) break;

        const cell = ports.world.dungeon[y]?.[x];
        hitCell(actor, monster, area, areaIndex, x, y, cell, ports, true);
        path.push({ x, y });
        steps--;
      }

      for (let index = 0; index < steps; index++) {
        if (!area.current()) return;
        x += direction.dx;
        y += direction.dy;
        if (!canMove(actor, x - direction.dx, y - direction.dy, x, y, ports)) break;

        const cell = ports.world.dungeon[y]?.[x];
        hitCell(actor, monster, area, areaIndex, x, y, cell, ports);
        path.push({ x, y });
      }

      if (Math.abs(x - monster.x) + Math.abs(y - monster.y) > monster.攻击范围) break;
    }

    if (area.current()) drawPath(actor, path, ports);
  });
}

/** Preserve the four distinct ray/spiral attack patterns and their different hit stopping rules. */
export function attackArchmageNormally(actor, monster, ports) {
  const target = ports.target.resolveSkillTarget(actor, monster);
  if (!target) return false;
  const area = captureMonsterAreaTargets(actor, monster, target, ports),
    index = area.index();
  const mode = Math.floor(ports.effects.getRandom(actor).call(void 0) * 4);

  if (mode === 0 || mode === 1) {
    const directions =
      mode === 0
        ? [
            { dx: 0, dy: -1 },
            { dx: 0, dy: 1 },
            { dx: -1, dy: 0 },
            { dx: 1, dy: 0 },
          ]
        : [
            { dx: -1, dy: -1 },
            { dx: 1, dy: -1 },
            { dx: -1, dy: 1 },
            { dx: 1, dy: 1 },
          ];
    attackStraightPattern(actor, monster, area, index, directions, ports);
    return;
  }

  attackSpiralPattern(actor, monster, area, index, mode === 2, ports);
}

function attackNormally(actor, monster, ports) {
  ports.effects.getOrdinaryAttack(actor, monster).call(monster, actor);
  monster.攻击冷却回合剩余 = monster.攻击冷却;
}

function cast(actor, monster, name, ports) {
  return invokeMonsterMethod(actor, monster, name, ports);
}

/** Own the attack-turn gates and choice; spell effects remain their distinct entity capabilities. */
export function attemptArchmageAttack(actor, monster, ports) {
  if (ports.world.monsterStatuses.get(monster)?.类型 === '冻结') return;

  if (monster.攻击冷却回合剩余 > 0) {
    monster.攻击冷却回合剩余 -= 1;
    return false;
  }
  if (!monster.通向目标路径 || monster.通向目标路径.length > monster.攻击范围) return false;
  if (!monster.isClone) {
    if (monster.当前生命值 < monster.生命值 * 0.3 && !monster.隐身中) {
      cast(actor, monster, '隐身术', ports);
      cast(actor, monster, '分身术', ports);
      ports.effects.getLog(actor).call(void 0, `${monster.类型} 负伤逃跑了!`, '信息');
      return true;
    }
    if (monster.隐身中) return true;
  }

  if (ports.effects.getRandom(actor).call(void 0) < 0.5) {
    const skills = ['火球术', '冰冻术', '传送术', '召唤术'];
    const skill = skills[Math.floor(ports.effects.getRandom(actor).call(void 0) * skills.length)];
    switch (skill) {
      case '火球术':
        if (!cast(actor, monster, skill, ports)) attackNormally(actor, monster, ports);
        break;
      case '冰冻术':
        if (!cast(actor, monster, skill, ports)) attackNormally(actor, monster, ports);
        break;
      case '传送术':
        cast(actor, monster, skill, ports);
        break;
      case '召唤术':
        if (!cast(actor, monster, skill, ports)) attackNormally(actor, monster, ports);
        break;
    }
    return true;
  }

  attackNormally(actor, monster, ports);
  return true;
}
