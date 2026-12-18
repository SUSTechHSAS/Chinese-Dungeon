function getKnockbackDirection(actor, source, effects) {
  const dx = actor.position.x - source?.x;
  const dy = actor.position.y - source?.y;
  let x = 0;
  let y = 0;
  if (Math.abs(dx) > Math.abs(dy)) {
    x = Math.sign(dx) || (dy === 0 ? (effects.getRandom(actor).call(void 0) < 0.5 ? 1 : -1) : 0);
  } else if (Math.abs(dy) > Math.abs(dx)) {
    y = Math.sign(dy) || (dx === 0 ? (effects.getRandom(actor).call(void 0) < 0.5 ? 1 : -1) : 0);
  } else if (dx !== 0 && dy !== 0) {
    if (effects.getRandom(actor).call(void 0) < 0.5) x = Math.sign(dx);
    else y = Math.sign(dy);
  }
  if (x === 0 && y === 0) {
    if (effects.getRandom(actor).call(void 0) < 0.5) x = effects.getRandom(actor).call(void 0) < 0.5 ? 1 : -1;
    else y = effects.getRandom(actor).call(void 0) < 0.5 ? 1 : -1;
  }
  return { x, y };
}

export function knockBackDamagedActor(actor, source, world, types, effects) {
  let moved = false;
  // These apparently redundant reads precede the knockback guard in the original.
  let x = actor.position.x;
  const oldX = actor.position.x;
  let y = actor.position.y;
  const oldY = actor.position.y;
  if (
    actor.attributes.当前生命值 > 0 &&
    source instanceof types.monster &&
    effects.isKnockbackEnabled(actor)
  ) {
    const direction = getKnockbackDirection(actor, source, effects);
    if (direction.x !== 0 || direction.y !== 0) {
      const nextX = actor.position.x + direction.x;
      const nextY = actor.position.y + direction.y;
      if (
        nextX >= 0 &&
        nextX < world.size &&
        nextY >= 0 &&
        nextY < world.size &&
        effects.getCanMove(actor).call(void 0, actor.position.x, actor.position.y, nextX, nextY) &&
        ![world.cellTypes.墙壁, world.cellTypes.上锁的门].includes(world.dungeon[nextY]?.[nextX]?.背景类型)
      ) {
        const cell = world.dungeon[nextY]?.[nextX];
        const item = cell?.关联物品;
        const immovableTypes = ['楼梯'];
        const immovable = item && (immovableTypes.includes(item.类型) || item.能否拾起 === false);
        // Players share cells with monsters but not with each other (bugfix audit coop-player-cells).
        if (!immovable && !world.playerAt?.(nextX, nextY, actor)) {
          actor.position.x = nextX;
          actor.position.y = nextY;
          x = nextX;
          y = nextY;
          moved = true;
        }
      }
    }
  }
  if (moved) {
    const interrupted = effects.getLanding(actor).call(void 0, oldX, oldY, x, y);
    if (!interrupted) effects.getRefreshViewport(actor).call(void 0);
  }
}
