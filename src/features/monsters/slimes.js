function invoke(selector, actor, args) {
  return Reflect.apply(selector(actor), undefined, args);
}

function addSlowStatus(actor, target, duration, icon, ports, remainingTurns = null) {
  const Status = ports.effects.getStatusType(actor);
  return new Status('缓慢', '#888888', icon, duration, remainingTurns, null, target ?? null);
}

function isCharmed(monster, ports) {
  return ports.world.monsterStatuses.get(monster)?.类型 === '魅惑';
}

/** Small slimes keep their three-turn slow and charm-target branches distinct. */
export function attackSmallSlime(actor, monster, ports, attackBase) {
  const captured = ports.target?.captureVictim?.(actor, monster);
  const success = attackBase();
  if (!success) return false;

  if (isCharmed(monster, ports)) {
    if (monster.魅惑目标怪物) {
      addSlowStatus(actor, monster.魅惑目标怪物, 3, ports.data.slowIcon, ports);
    }
  } else {
    if (captured && captured.current() === false) return true;
    // The slowed player is the one hit (another player's body in co-op); otherwise the actor.
    const victim = captured?.actor ?? ports.target?.victim?.(actor, monster) ?? actor;
    addSlowStatus(victim, null, 3, ports.data.slowIcon, ports, 3);
  }
  return true;
}

/** Big slimes only slow a player body in the ordinary branch; charm targets stay entity-owned. */
export function attackBigSlime(actor, monster, ports, attackBase) {
  const captured = ports.target?.captureVictim?.(actor, monster);
  const success = attackBase();
  if (!success) return false;

  if (isCharmed(monster, ports)) {
    if (monster.魅惑目标怪物) {
      // The legacy charm branch used the literal short icon rather than the mapped icon.
      addSlowStatus(actor, monster.魅惑目标怪物, 5, '慢', ports);
    }
  } else {
    if (captured && captured.current() === false) return true;
    const victim = captured?.actor ?? ports.target?.victim?.(actor, monster) ?? actor;
    if (monster.目标?.x == victim.position.x && monster.目标?.y == victim.position.y)
      addSlowStatus(victim, null, 5, ports.data.slowIcon, ports, 5);
  }
  return true;
}

function createSplitChild(actor, monster, x, y, ports) {
  const config = {
    x,
    y,
    房间ID: monster.房间ID,
    状态: ports.data.activeMonsterState,
    强化: monster.强化,
    等级: monster.等级,
  };
  const makeBig = invoke(ports.effects.getRandom, actor, []) < 0.15 && monster.强化;
  const child = makeBig ? new ports.types.bigSlime(config) : new ports.types.smallSlime(config);

  // Children inherit the parent's self-destruct. v1535 pushed `新怪物.携带药水` here: whatever
  // potion (or undefined) the last *generated* monster carried, via a leaked global.
  const selfDestruct = monster.永久增益.find((buff) => buff.类型 === '自爆');
  if (selfDestruct) child.永久增益.push({ ...selfDestruct });
  return child;
}

/** Preserve fixed direction order, one-shot directions, placement gates and log timing. */
export function splitBigSlime(actor, monster, ports) {
  let successCount = 0;
  const directions = [
    { dx: -1, dy: 0 },
    { dx: 1, dy: 0 },
    { dx: 0, dy: -1 },
    { dx: 0, dy: 1 },
    { dx: -1, dy: -1 },
    { dx: 1, dy: -1 },
    { dx: -1, dy: 1 },
    { dx: 1, dy: 1 },
  ];

  for (let index = 0; index < monster.分裂数量; index++) {
    let placed = false;
    for (const { dx, dy } of directions) {
      const x = monster.x + dx;
      const y = monster.y + dy;
      if (
        invoke(ports.effects.getPositionAvailable, actor, [x, y]) &&
        invoke(ports.effects.getAdjacentMove, actor, [monster.x, monster.y, x, y])
      ) {
        const child = createSplitChild(actor, monster, x, y, ports);
        invoke(ports.effects.getPlaceMonster, actor, [child, x, y]);
        successCount++;
        placed = true;
        directions.splice(
          directions.findIndex((direction) => direction.dx === dx && direction.dy === dy),
          1,
        );
        break;
      }
    }
    if (!placed) break;
  }

  if (successCount > 0) {
    invoke(ports.effects.getAddLog, actor, [`${monster.类型} 分裂成了 ${successCount} 个小史莱姆！`, '警告']);
  }
  return successCount;
}

/** Damage remains a separate rule from splitting and preserves the crossing-zero gate. */
export function damageBigSlime(actor, monster, amount, source, ports, damageBase) {
  const originalHealth = monster.当前生命值;
  damageBase(amount, source);
  if (originalHealth > 0 && monster.当前生命值 <= 0) splitBigSlime(actor, monster, ports);
}
