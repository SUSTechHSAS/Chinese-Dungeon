function invoke(method, receiver, args = []) {
  return Reflect.apply(method, receiver, args);
}

export function removeDeployedPlant(plant, ports) {
  const bound = ports.seedPlant?.(plant);
  if (bound) return bound.finish();
  if (plant.x !== null && plant.y !== null && ports.world.dungeon[plant.y]?.[plant.x]?.关联物品 === plant) {
    ports.world.dungeon[plant.y][plant.x].关联物品 = null;
    ports.world.dungeon[plant.y][plant.x].类型 = null;
  }
  ports.world.timers = ports.world.timers.filter((item) => item !== plant);
  invoke(ports.effects.getRender(), undefined);
}

export function reclaimPlantSeed(actor, plant, seedKind, messages, ports, remove) {
  const bound = ports.seedPlant?.(plant);
  if (bound) return ports.reclaimSeedPlant(actor, plant);
  if (actor.position.x !== plant.x || actor.position.y !== plant.y) return false;

  const collect = ports.effects.getCollect(actor);
  const collectCall = collect.call;
  const Seed = ports.types.getSeedType(seedKind);
  const seed = new Seed({ 耐久: plant.自定义数据.get('耐久'), 强化: plant.强化 });
  if (invoke(collectCall, collect, [undefined, seed, true])) {
    remove();
    invoke(ports.effects.getNotify(), undefined, [messages.success, '成功']);
    return true;
  }
  invoke(ports.effects.getNotify(), undefined, [messages.failure, '错误']);
  return false;
}

function damageTarget(plant, target, ports) {
  const damage = ports.monster.getDamage(target);
  invoke(damage, target, [plant.自定义数据.get('攻击力'), plant]);
}

export function updateGuardPlant(plant, ports, remove) {
  const bound = ports.seedPlant?.(plant);
  if (bound) return bound.update();
  ports.check?.();
  let cooldown = plant.自定义数据.get('冷却剩余');
  if (cooldown > 0) {
    plant.自定义数据.set('冷却剩余', cooldown - 1);
    return;
  }
  const durability = plant.自定义数据.get('耐久');
  if (durability <= 0) {
    remove();
    invoke(ports.effects.getNotify(), undefined, [`${plant.名称} 枯萎了。`, '信息']);
    return;
  }

  const attackRange = 1;
  for (let dy = -attackRange; dy <= attackRange; dy++) {
    for (let dx = -attackRange; dx <= attackRange; dx++) {
      const targetX = plant.x + dx;
      const targetY = plant.y + dy;
      if (
        targetX >= 0 &&
        targetX < ports.world.dungeonSize &&
        targetY >= 0 &&
        targetY < ports.world.dungeonSize
      ) {
        const cell = ports.world.dungeon[targetY]?.[targetX];
        if (cell?.关联怪物 && cell.关联怪物.当前生命值 > 0 && (ports.canTarget?.(cell.关联怪物) ?? true)) {
          const monster = cell.关联怪物;
          damageTarget(plant, monster, ports);
          ports.check?.();
          plant.自定义数据.set('耐久', durability - 1);
          plant.自定义数据.set('冷却剩余', plant.自定义数据.get('冷却'));
          invoke(ports.effects.getPlanCellEffects(), undefined, [[{ x: targetX, y: targetY }], '00FF00']);
          ports.check?.();
          return;
        }
      }
    }
  }
}

export function updateRangedPlant(plant, ports, remove) {
  const bound = ports.seedPlant?.(plant);
  if (bound) return bound.update();
  ports.check?.();
  let cooldown = plant.自定义数据.get('冷却剩余');
  if (cooldown > 0) {
    plant.自定义数据.set('冷却剩余', cooldown - 1);
    return;
  }
  let durability = plant.自定义数据.get('耐久');
  if (durability <= 0) {
    remove();
    invoke(ports.effects.getNotify(), undefined, [`${plant.名称} 枯萎了。`, '信息']);
    return;
  }

  let nearestMonster = null;
  let minimumDistance = Infinity;
  ports.world.monsters.forEach((monster) => {
    if (
      monster.状态 === ports.types.getActiveMonsterStatus() &&
      monster.当前生命值 > 0 &&
      (ports.canTarget?.(monster) ?? true)
    ) {
      const distance = Math.abs(plant.x - monster.x) + Math.abs(plant.y - monster.y);
      if (distance < minimumDistance && distance <= plant.自定义数据.get('攻击范围')) {
        const checkLineOfSight = ports.effects.getCheckLineOfSight();
        if (
          invoke(checkLineOfSight, undefined, [
            plant.x,
            plant.y,
            monster.x,
            monster.y,
            plant.自定义数据.get('攻击范围'),
          ])
        ) {
          minimumDistance = distance;
          nearestMonster = monster;
        }
      }
    }
  });
  ports.check?.();

  if (nearestMonster) {
    damageTarget(plant, nearestMonster, ports);
    ports.check?.();
    const getStraightPath = ports.effects.getStraightPath();
    const path = invoke(getStraightPath, undefined, [plant.x, plant.y, nearestMonster.x, nearestMonster.y]);
    invoke(ports.effects.getPlanCellEffects(), undefined, [path, 'FFA500']);
    ports.check?.();

    if (
      nearestMonster.当前生命值 > 0 &&
      ports.world.dungeon[nearestMonster.y]?.[nearestMonster.x]?.关联怪物 === nearestMonster
    ) {
      const dx = nearestMonster.x - plant.x;
      const dy = nearestMonster.y - plant.y;
      let directionX = dx === 0 ? 0 : Math.sign(dx);
      let directionY = dy === 0 ? 0 : Math.sign(dy);
      if (Math.abs(dx) > Math.abs(dy)) directionY = 0;
      else directionX = 0;

      if (ports.monster.moveTarget) ports.monster.moveTarget(nearestMonster, directionX, directionY);
      else {
        const getKnockbackPosition = ports.monster.getKnockbackPosition(nearestMonster);
        const destination = invoke(getKnockbackPosition, nearestMonster, [
          nearestMonster.x,
          nearestMonster.y,
          directionX,
          directionY,
          1,
        ]);
        const finalX = destination.x;
        const finalY = destination.y;
        if (finalX !== nearestMonster.x || finalY !== nearestMonster.y) {
          const oldX = nearestMonster.x;
          const oldY = nearestMonster.y;
          invoke(ports.monster.getRestoreBackground(nearestMonster), nearestMonster);
          nearestMonster.x = finalX;
          nearestMonster.y = finalY;
          invoke(ports.monster.getSavePositionType(nearestMonster), nearestMonster, [finalX, finalY]);
          ports.world.dungeon[finalY][finalX].类型 = ports.types.getMonsterCellType();
          ports.world.dungeon[finalY][finalX].关联怪物 = nearestMonster;
          invoke(ports.monster.getTerrainEffects(nearestMonster), nearestMonster);
          invoke(ports.monster.getHealthBar(nearestMonster), nearestMonster);
          if (
            nearestMonster.当前生命值 > 0 &&
            ports.world.dungeon[nearestMonster.y]?.[nearestMonster.x]?.关联怪物 === nearestMonster
          )
            ports.world.monsterAnimations.set(nearestMonster, {
              旧逻辑X: oldX,
              旧逻辑Y: oldY,
              目标逻辑X: finalX,
              目标逻辑Y: finalY,
              视觉X: oldX,
              视觉Y: oldY,
              动画开始时间: ports.getNow(),
              正在动画: true,
            });
        }
      }
    }

    ports.check?.();
    plant.自定义数据.set('耐久', durability - 1);
    plant.自定义数据.set('冷却剩余', plant.自定义数据.get('冷却'));
  }
}

export function updateMagicRangedPlant(plant, updateBase, remove) {
  if (plant.自定义数据.get('耐久') <= 0 || plant.自定义数据.get('倒计时') <= 0) {
    remove();
    return;
  }
  updateBase();
  let countdown = plant.自定义数据.get('倒计时');
  if (countdown > 0) plant.自定义数据.set('倒计时', countdown - 1);
  if (countdown <= 1) remove();
}
