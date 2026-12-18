function clearThroneRoom(monster, ports) {
  const room = ports.world.getFinalRoom();
  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      const cell = ports.world.getCell(y, x);
      if (!cell) continue;
      if (cell.关联物品) {
        ports.world.removeFirstTimerForItem(cell.关联物品.唯一标识);
        cell.关联物品 = null;
      }
      if (cell.关联怪物) {
        ports.world.removeMonster(cell.关联怪物);
        cell.关联怪物 = null;
      }
      if (cell.类型 !== null) cell.类型 = null;
    }
  }
  if (ports.game.mode() !== '图鉴') {
    ports.placement.placeTrophy(ports.types.createTrophy(), ports.world.getFinalRoom());
  }
}

/** Preserve the guardian's damage gate and every settlement step in source order. */
export function damageThroneGuardian(actor, monster, damage, source, ports, settleDamage) {
  const attacker = ports.player.resolveDamageSource(actor, source);
  const bodySource =
    ports.player.isActorBodySource?.(actor, source) ?? ports.player.standsOnActorBody(actor, source);
  if (!ports.types.isWeapon(source) && !ports.types.isPet(source) && !bodySource) return;

  if (monster.当前阶段 === 3 && ports.random.next() < 0.75) {
    ports.notifications.show('守护者的身影变得虚幻，躲开了攻击！', '信息');
    monster.裂隙跳跃(attacker);
    return;
  }
  if (monster.无敌) {
    ports.notifications.show('守护者被无形的力量保护着！', '警告');
    return;
  }

  let actualDamage = damage;
  const nearbyGuards = monster.皇家守卫列表.filter(
    (guard) => guard.当前生命值 > 0 && Math.abs(monster.x - guard.x) + Math.abs(monster.y - guard.y) <= 3,
  ).length;
  if (nearbyGuards > 0) {
    const reductionRate = 1 - 0.4 * nearbyGuards;
    actualDamage *= Math.max(0.1, reductionRate);
    ports.notifications.log(`${monster.类型} 被皇家守卫保护，伤害被大幅削弱！`, '警告');
  }

  settleDamage(actualDamage);
  if (
    monster.当前生命值 > 0 &&
    (source === '玩家' ||
      ports.types.isWeapon(source) ||
      ports.types.isPet(source) ||
      ports.player.isActorBodySource?.(actor, source)) &&
    !monster.无敌
  ) {
    monster.强制释放随机技能(attacker);
  }

  if (monster.当前生命值 <= 0) {
    monster.皇家守卫列表.forEach((guard) => guard?.受伤(9999, '守护者陨落'));
    ports.notifications.show('破碎的王座终于迎来了安息...', '成功', true, 5000);
    clearThroneRoom(monster, ports);
    return;
  }

  if (monster.当前阶段 === 1 && monster.当前生命值 / monster.生命值 <= 0.65) {
    monster.无敌次数 = 0;
    monster.当前阶段 = 2;
    monster.王座崩坏(attacker);
  } else if (monster.当前阶段 === 2 && monster.当前生命值 / monster.生命值 <= 0.3) {
    monster.无敌次数 = 4;
    monster.当前阶段 = 3;
    monster.混沌化身(attacker);
  }
}
