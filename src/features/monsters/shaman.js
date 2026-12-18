function assertActor(actor, ports) {
  if (!actor || actor !== ports.actor) throw new TypeError('Shaman actor does not match ports');
}

function invoke(selector, actor, args) {
  return Reflect.apply(selector(actor), undefined, args);
}

export function findShamanHealingTarget(actor, shaman, ports) {
  assertActor(actor, ports);
  if (ports.shouldTickEntity?.(shaman) === false) return null;
  let priorityTarget = null;
  let lowestHealthRatio = shaman.优先治疗阈值;
  const isCharmed = ports.world.monsterStatuses.get(shaman)?.类型 === '魅惑';

  let potentialAllies = [];
  if (isCharmed) {
    potentialAllies = ports.world.monsters.filter(
      (monster) => ports.world.monsterStatuses.get(monster)?.类型 === '魅惑' && monster !== shaman,
    );
    potentialAllies.push(
      ...(ports.getHealingPets?.() ?? actor.activePets).filter(
        (pet) => pet.是否已放置 && !pet.自定义数据.get('休眠中'),
      ),
    );
  } else {
    potentialAllies = ports.world.monsters;
  }

  potentialAllies.forEach((ally) => {
    if (
      ports.shouldTickEntity?.(ally) === false ||
      ally === shaman ||
      (ally instanceof ports.types.monster && (ally.当前生命值 <= 0 || ally.当前生命值 >= ally.生命值)) ||
      (ally instanceof ports.types.pet &&
        (ally.自定义数据.get('当前生命值') <= 0 ||
          ally.自定义数据.get('当前生命值') >= ally.自定义数据.get('最大生命值')))
    )
      return;

    if (!isCharmed && ports.world.monsterStatuses.get(ally)?.类型 === '魅惑') return;

    const distance = Math.abs(shaman.x - ally.x) + Math.abs(shaman.y - ally.y);
    if (distance <= shaman.治疗范围 + 3) {
      const healthRatio =
        ally instanceof ports.types.monster
          ? ally.当前生命值 / ally.生命值
          : ally.自定义数据.get('当前生命值') / ally.自定义数据.get('最大生命值');
      if (healthRatio < lowestHealthRatio) {
        lowestHealthRatio = healthRatio;
        priorityTarget = ally;
      }
    }
  });
  return priorityTarget;
}

export function healShamanTarget(actor, shaman, target, ports) {
  assertActor(actor, ports);
  if (ports.shouldTickEntity?.(shaman) === false || ports.shouldTickEntity?.(target) === false) return;
  const healing = shaman.治疗量;
  if (target instanceof ports.types.pet) {
    target.自定义数据.set(
      '当前生命值',
      Math.min(target.自定义数据.get('最大生命值'), target.自定义数据.get('当前生命值') + healing),
    );
  } else target.当前生命值 = Math.min(target.生命值, target.当前生命值 + healing);
  shaman.治疗冷却剩余 = shaman.治疗冷却;
  invoke(ports.effects.getLog, actor, [
    `${shaman.类型} 治疗了 ${target.类型}，恢复了 ${healing} 点生命！`,
    '信息',
  ]);
  invoke(ports.effects.getHealthBar, actor, [target]);
  target.接受萨满治疗 = true;
}

export function moveShaman(actor, shaman, ports, moveBase) {
  assertActor(actor, ports);
  if (ports.shouldTickEntity?.(shaman) === false) return;
  const status = ports.world.monsterStatuses.get(shaman);
  if (status?.类型 === '冻结') {
    moveBase();
    invoke(ports.effects.getHealthBar, actor, [shaman]);
    return;
  }
  if (shaman.当前生命值 <= 0) return;
  if (shaman.受伤冻结回合剩余 > 0) {
    shaman.受伤冻结回合剩余--;
    invoke(ports.effects.getHealthBar, actor, [shaman]);
    return;
  }

  if (shaman.治疗冷却剩余 > 0) shaman.治疗冷却剩余--;

  const healingTarget = findShamanHealingTarget(actor, shaman, ports);
  if (healingTarget && shaman.治疗冷却剩余 <= 0) {
    const distance = Math.abs(shaman.x - healingTarget.x) + Math.abs(shaman.y - healingTarget.y);
    if (distance <= shaman.治疗范围) healShamanTarget(actor, shaman, healingTarget, ports);

    const targetPath = invoke(ports.effects.getTargetPath, actor, [shaman]);
    shaman.目标路径 = Reflect.apply(targetPath, shaman, [healingTarget.x, healingTarget.y]);
    if (shaman.目标路径) moveBase();

    invoke(ports.effects.getHealthBar, actor, [shaman]);
    return;
  }

  if (status?.类型 === '魅惑') {
    moveBase();
    invoke(ports.effects.getHealthBar, actor, [shaman]);
    return;
  }
  const body = ports.target?.body ? ports.target.body(actor, shaman) : actor;
  if (!body) {
    shaman.目标路径 = null;
    invoke(ports.effects.getHealthBar, actor, [shaman]);
    return;
  }
  const path = invoke(ports.effects.getPath, actor, [shaman]);
  shaman.目标路径 = Reflect.apply(path, shaman, [body.position.x, body.position.y]);
  moveBase();
  invoke(ports.effects.getHealthBar, actor, [shaman]);
}

export function attackShaman(actor, shaman, ports, attackBase) {
  assertActor(actor, ports);
  if (ports.shouldTickEntity?.(shaman) === false) return false;
  if (
    ports.world.monsterStatuses.get(shaman)?.类型 === '魅惑' ||
    ports.world.monsterStatuses.get(shaman)?.类型 === '冻结'
  )
    return false;
  if (shaman.治疗冷却剩余 > 0) return;

  const healingTarget = findShamanHealingTarget(actor, shaman, ports);
  if (healingTarget && shaman.治疗冷却剩余 <= 0) {
    const distance = Math.abs(shaman.x - healingTarget.x) + Math.abs(shaman.y - healingTarget.y);
    if (distance <= shaman.治疗范围) return false;
  }

  return attackBase();
}
