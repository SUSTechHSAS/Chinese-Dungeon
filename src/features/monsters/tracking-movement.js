/**
 * One direct tracking step for monsters that permanently follow an actor.
 *
 * This is intentionally separate from normal turn movement: tracking uses a strict Manhattan
 * distance reduction, a fixed direction tie-breaker and performs its own cell/animation settlement.
 * The entity remains responsible for its save/restore hooks; the feature only supplies the rule.
 */
export function trackMonster(actor, monster, ports) {
  const target = actor?.position;
  if (!target) throw new TypeError('Monster tracking requires an actor position');

  if (monster.受伤冻结回合剩余 > 0) {
    monster.受伤冻结回合剩余--;
    return;
  }

  const 当前距离 = Math.abs(monster.x - target.x) + Math.abs(monster.y - target.y);
  if (当前距离 <= 1) return;

  const 移动选项 = [];
  const 方向 = [
    { dx: 0, dy: -1 },
    { dx: 0, dy: 1 },
    { dx: -1, dy: 0 },
    { dx: 1, dy: 0 },
  ];
  for (const { dx, dy } of 方向) {
    const 新X = monster.x + dx;
    const 新Y = monster.y + dy;
    if (新X < 0 || 新X >= ports.world.size || 新Y < 0 || 新Y >= ports.world.size) continue;
    const 新距离 = Math.abs(新X - target.x) + Math.abs(新Y - target.y);
    const 目标单元格 = ports.world.dungeon[新Y]?.[新X];
    if (
      新距离 < 当前距离 &&
      目标单元格 &&
      ![ports.data.cellTypes.墙壁, ports.data.cellTypes.上锁的门].includes(目标单元格.背景类型) &&
      !(目标单元格.关联物品 && 目标单元格.关联物品.阻碍怪物) &&
      !目标单元格.关联怪物
    ) {
      移动选项.push({ dx, dy, 新距离 });
    }
  }
  if (移动选项.length === 0) return;
  移动选项.sort((a, b) => a.新距离 - b.新距离);

  const 最佳移动 = 移动选项[0];
  const 旧X = monster.x;
  const 旧Y = monster.y;
  monster.恢复背景类型();
  monster.x += 最佳移动.dx;
  monster.y += 最佳移动.dy;
  monster.保存新位置类型(monster.x, monster.y);

  const destination = ports.world.dungeon[monster.y][monster.x];
  destination.类型 = ports.data.cellTypes.怪物;
  destination.关联怪物 = monster;
  ports.world.animations.set(monster, {
    旧逻辑X: 旧X,
    旧逻辑Y: 旧Y,
    目标逻辑X: monster.x,
    目标逻辑Y: monster.y,
    视觉X: 旧X,
    视觉Y: 旧Y,
    动画开始时间: ports.effects.now(),
    正在动画: true,
  });

  const 开关 = destination.关联物品;
  if (开关 && (开关 instanceof ports.types.redBlueSwitch || 开关 instanceof ports.types.greenPurpleSwitch)) {
    开关.使用();
  }
}
