function invoke(capability, args) {
  return Reflect.apply(capability, undefined, args);
}

export function detonateSmokeNetwork(actor, startingSmoke, ports) {
  'use strict';
  if (!startingSmoke) return;
  invoke(ports.effects.assertActor, [actor]);

  const pending = [startingSmoke];
  const handledIds = new Set([startingSmoke.唯一标识]);
  const queue = [startingSmoke];

  while (queue.length > 0) {
    const currentSmoke = queue.shift();
    const directions = [
      [0, 1],
      [0, -1],
      [1, 0],
      [-1, 0],
    ];

    for (const [dx, dy] of directions) {
      const nextX = currentSmoke.x + dx;
      const nextY = currentSmoke.y + dy;
      if (nextX >= 0 && nextX < ports.world.dungeonSize && nextY >= 0 && nextY < ports.world.dungeonSize) {
        const neighbor = ports.world.dungeon[nextY][nextX]?.关联物品;
        if (
          (neighbor instanceof ports.types.smoke || neighbor instanceof ports.types.smokeBomb) &&
          !handledIds.has(neighbor.唯一标识)
        ) {
          handledIds.add(neighbor.唯一标识);
          pending.push(neighbor);
          queue.push(neighbor);
        }
      }
    }
  }

  pending.forEach((smoke) => {
    const x = smoke.x;
    const y = smoke.y;
    Reflect.apply(smoke.移除自身, smoke, []);

    const temporaryBomb = Reflect.construct(ports.types.bomb, [
      {
        伤害: 15,
        爆炸范围: 1,
        强化: true,
        能否拾起: false,
      },
    ]);
    temporaryBomb.x = x;
    temporaryBomb.y = y;

    const cell = ports.world.dungeon[y]?.[x];
    if (cell && cell.关联怪物) {
      if (ports.effects.damageMonster) ports.effects.damageMonster(cell.关联怪物, 15, '燃气爆炸');
      else cell.关联怪物.受伤(15, '燃气爆炸');
    }

    const victims = ports.effects.getVictimsAtCell?.(x, y) ?? [
      invoke(ports.effects.getVictimAtCell, [actor, x, y]),
    ];
    for (const victim of victims) {
      if (victim && victim.position.x === x && victim.position.y === y)
        invoke(ports.effects.damagePlayer, [actor, victim, 15, '燃气爆炸']);
    }

    invoke(ports.effects.planCellEffect, [[{ x, y }], 'FF4500', 0]);
  });

  if (pending.length > 0) {
    invoke(ports.effects.notify, ['烟雾被引爆了！', '错误']);
    invoke(ports.effects.playSound, ['武器命中']);
  }
}
