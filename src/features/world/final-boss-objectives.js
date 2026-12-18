const portalOffsets = [
  { dx: 0, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: 0, dy: -1 },
  { dx: 1, dy: 0 },
  { dx: -1, dy: 0 },
  { dx: 1, dy: 1 },
  { dx: 1, dy: -1 },
  { dx: -1, dy: 1 },
  { dx: -1, dy: -1 },
];

export function attachRoyalGuardDeathPortal(ports, guard) {
  guard.受伤 = function 受伤(伤害, 来源 = null) {
    const damagedGuard = this;
    const originalMethod = ports.guard.getDamageMethod.bind(damagedGuard);
    originalMethod(伤害, 来源);
    if (damagedGuard.当前生命值 <= 0) {
      Reflect.apply(ports.specialLevels.generateFinalPortal, undefined, [damagedGuard.x, damagedGuard.y]);
    }
  };
}

export function generateFinalBossPortal(ports, actor, x, y) {
  const portal = Reflect.construct(ports.constructors.portal, [
    { 数据: { 是否随机: false, 目标X: 85, 目标Y: 47 } },
  ]);

  let placed = false;
  for (const offset of portalOffsets) {
    const targetX = x + offset.dx;
    const targetY = y + offset.dy;
    if (Reflect.apply(ports.placement.isPositionAvailable, undefined, [targetX, targetY, false])) {
      Reflect.apply(ports.placement.placeItemInCell, undefined, [portal, targetX, targetY]);
      Reflect.apply(ports.notifications.show, undefined, ['一个通往更深处的传送门出现了！', '成功']);
      placed = true;
      break;
    }
  }

  if (!placed) {
    Reflect.apply(ports.notifications.show, undefined, ['无法生成传送门，周围没有合适的空间！', '错误']);
    if (typeof ports.onPortalPlacementFailure === 'function')
      Reflect.apply(ports.onPortalPlacementFailure, undefined, [actor, 85, 47]);
    else {
      actor.position.x = 85;
      actor.position.y = 47;
    }
  }
  return { portal, placed };
}
