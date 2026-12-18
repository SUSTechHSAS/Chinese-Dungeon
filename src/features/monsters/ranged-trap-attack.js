function invoke(selector, actor, args) {
  return Reflect.apply(selector(actor), undefined, args);
}

/** Keep the ranged trap's line/path attack and its distinct straight knockback policy intact. */
export function fireRangedTrap(actor, trap, ports, resolveVictim) {
  if (!actor || actor !== ports.actor) throw new TypeError('Ranged-trap actor does not match ports');

  if (trap.攻击冷却回合剩余 > 0) {
    trap.攻击冷却回合剩余--;
    return false;
  }
  if (
    !ports.world.visitedRooms.has(ports.world.roomMap[trap.y][trap.x]) &&
    ports.world.roomMap[trap.y][trap.x] !== -1
  ) {
    return false;
  }

  // Several players: the trap shoots the first player in its line of fire, the actor first.
  const body = (ports.bodies?.(actor) ?? [actor]).find((entry) =>
    invoke(ports.effects.getFastLineCheck, actor, [
      trap.x,
      trap.y,
      entry.position.x,
      entry.position.y,
      trap.攻击范围,
    ]),
  );
  if (!body) return false;

  const path = invoke(ports.effects.getStraightPath, actor, [
    trap.x,
    trap.y,
    body.position.x,
    body.position.y,
  ]);
  if (!path || path.length <= 1) return false;

  invoke(ports.effects.getPlanCellEffects, actor, [path.slice(1), 'FF8C00']);
  const victim = resolveVictim(actor, body.position.x, body.position.y);
  if (!victim) throw new TypeError('Ranged trap requires the actor resolved at its target cell');
  if (ports.canTargetActor?.(victim) === false) return false;
  const current = ports.captureActor?.(victim);
  invoke(ports.effects.getDamagePlayer, victim, [trap.攻击力, trap.类型, victim]);
  trap.攻击冷却回合剩余 = trap.攻击冷却;
  if (ports.canTargetActor?.(victim) === false || current?.() === false) return true;

  const knockbackDistance = 1 + (trap.强化 ? 1 : 0);
  const dx = victim.position.x - trap.x;
  const dy = victim.position.y - trap.y;
  let directionX = 0;
  let directionY = 0;

  if (Math.abs(dx) > Math.abs(dy)) directionX = Math.sign(dx);
  else directionY = Math.sign(dy);

  if (directionX !== 0 || directionY !== 0) {
    let finalX = victim.position.x;
    let finalY = victim.position.y;

    for (let index = 1; index <= knockbackDistance; index++) {
      const attemptX = victim.position.x + directionX * index;
      const attemptY = victim.position.y + directionY * index;
      if (
        invoke(ports.effects.getCheckMovement, victim, [finalX, finalY, attemptX, attemptY, true]) &&
        // Two players never share a cell (application/world-actors.js).
        !ports.playerAt?.(attemptX, attemptY, victim)
      ) {
        finalX = attemptX;
        finalY = attemptY;
      } else {
        break;
      }
    }

    if (finalX !== victim.position.x || finalY !== victim.position.y) {
      const oldX = victim.position.x;
      const oldY = victim.position.y;
      victim.position.x = finalX;
      victim.position.y = finalY;
      invoke(ports.effects.getLanding, victim, [oldX, oldY, victim.position.x, victim.position.y]);

      invoke(ports.effects.getAddLog, victim, [`你被 ${trap.类型} 击退了！`, '警告']);
      invoke(ports.effects.getRender, victim, []);
    }
  }

  return true;
}
