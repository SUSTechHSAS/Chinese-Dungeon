function invoke(selector, actor, args) {
  return Reflect.apply(selector(actor), undefined, args);
}

function assertActor(actor, ports) {
  if (!actor || actor !== ports.actor) throw new TypeError('Tracking missile actor does not match ports');
}

export function findNearestTrackingWindTarget(actor, missile, ports) {
  assertActor(actor, ports);
  let nearestDistance = Infinity;
  let nearestTarget = null;
  ports.world.monsters.forEach((monster) => {
    if (
      monster.状态 === ports.data.activeMonsterState &&
      !(monster instanceof ports.types.trackingWindMissile) &&
      (!ports.canTarget || ports.canTarget(monster))
    ) {
      const distance = Math.abs(missile.x - monster.x) + Math.abs(missile.y - monster.y);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearestTarget = monster;
      }
    }
  });
  return nearestTarget;
}

export function moveTrackingWindMissile(actor, missile, ports, operations) {
  assertActor(actor, ports);
  missile.生命周期--;
  if (missile.生命周期 <= 0) {
    if (ports.retire) ports.retire('消散');
    else missile.受伤(999, '消散');
    return;
  }

  const target = operations.findTarget();
  if (!target) {
    if (ports.retire) ports.retire('无目标');
    else missile.受伤(999, '无目标');
    return;
  }

  missile.目标路径 = operations.findPath(target.x, target.y);
  operations.moveBase();
  if (
    (!ports.alive || ports.alive()) &&
    Math.abs(missile.x - target.x) <= 1 &&
    Math.abs(missile.y - target.y) <= 1
  )
    operations.explode();
}

export function explodeTrackingWindMissile(actor, missile, ports) {
  assertActor(actor, ports);
  const radius = 1 + (missile.强化 ? 1 : 0);
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const x = missile.x + dx;
      const y = missile.y + dy;
      if (x < 0 || x >= ports.world.dungeonSize || y < 0 || y >= ports.world.dungeonSize) continue;

      invoke(ports.effects.getPlanCellEffects, actor, [[{ x, y }], 'ADD8E6']);
      const target = ports.world.dungeon[y]?.[x]?.关联怪物;
      if (
        target?.当前生命值 > 0 &&
        !(target instanceof ports.types.trackingWindMissile) &&
        (!ports.canTarget || ports.canTarget(target))
      ) {
        new ports.types.statusEffect(
          '眩晕',
          ports.data.stunColor,
          ports.data.stunIcon,
          4 + (missile.强化 ? 2 : 0),
          null,
          null,
          target,
        );
        if (ports.damage) ports.damage(target, 9, missile);
        else target?.受伤(9, missile);
      }
    }
  }
  if (ports.retire) ports.retire('命中');
  else missile.受伤(999, '命中');
}
