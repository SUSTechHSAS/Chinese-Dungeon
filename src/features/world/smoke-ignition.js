/** Connected smoke ignition is shared-world work; actor ownership is supplied only for player effects. */
export function igniteSmokeNetwork(startingSmoke, ports) {
  if (!startingSmoke) return;
  const pending = [startingSmoke];
  const processedIds = new Set([startingSmoke.唯一标识]);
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
      const nx = currentSmoke.x + dx;
      const ny = currentSmoke.y + dy;
      if (nx >= 0 && nx < ports.world.dungeonSize && ny >= 0 && ny < ports.world.dungeonSize) {
        const neighborItem = ports.world.dungeon[ny][nx]?.关联物品;
        if (
          (neighborItem instanceof ports.types.smoke || neighborItem instanceof ports.types.smokeBomb) &&
          !processedIds.has(neighborItem.唯一标识)
        ) {
          processedIds.add(neighborItem.唯一标识);
          pending.push(neighborItem);
          queue.push(neighborItem);
        }
      }
    }
  }

  pending.forEach((smoke) => {
    const x = smoke.x;
    const y = smoke.y;
    ports.world.removeSmoke(smoke);

    const fire = ports.types.createFireItem({
      强化: true,
      倒计时: 5,
      火焰强度: 4,
    });

    if (ports.effects.placeFire(fire, x, y)) {
      const cell = ports.world.dungeon[y]?.[x];
      if (
        cell &&
        cell.关联怪物 &&
        (!ports.effects.canDamageMonster || ports.effects.canDamageMonster(cell.关联怪物))
      ) {
        const StatusEffect = ports.types.statusEffect;
        new StatusEffect(
          '火焰',
          ports.data.effectColors[ports.data.effectNames.火焰],
          '火',
          5,
          null,
          null,
          cell.关联怪物,
          4,
        );
        if (ports.effects.damageMonster) ports.effects.damageMonster(cell.关联怪物, 5, '烈焰');
        else cell.关联怪物.受伤(5, '烈焰');
      }

      // The flame owns its cell; only the actor standing there may receive a local player status.
      const victims = ports.effects.getVictimsAtCell?.(x, y) ?? [ports.effects.getVictimAtCell(x, y)];
      for (const victim of victims)
        if (victim && victim.position.x === x && victim.position.y === y) {
          const createStatusEffect = ports.effects.createPlayerStatusEffectForActor(victim);
          createStatusEffect(
            '火焰',
            ports.data.effectColors[ports.data.effectNames.火焰],
            '火',
            5,
            null,
            null,
            4,
          );
          ports.effects.damagePlayer(victim, 5, '烈焰');
        }
    }
  });

  if (pending.length > 0) {
    ports.effects.notify('烟雾被火焰点燃了！', '警告');
    ports.effects.planCellEffect(
      pending.map((smoke) => ({ x: smoke.x, y: smoke.y })),
      'FF4500',
      20,
    );
  }
}
