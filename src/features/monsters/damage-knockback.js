/** Keep the original asymmetric tie/coincident rules and post-landing double health-bar refresh. */
export function knockBackDamagedMonster(actor, monster, origin, { world, data, effects }) {
  const sourceX = origin.x;
  const sourceY = origin.y;
  const distance = Math.abs(monster.x - origin.x) + Math.abs(monster.y - origin.y);
  const maxDistance = monster.基础攻击范围 * 2;
  if (distance <= maxDistance) {
    const dx = monster.x - sourceX;
    const dy = monster.y - sourceY;
    let directionX = 0,
      directionY = 0;
    if (Math.abs(dx) > Math.abs(dy)) directionX = Math.sign(dx);
    else if (Math.abs(dy) > Math.abs(dx)) directionY = Math.sign(dy);
    else if (dx !== 0) {
      if (effects.getRandom(actor).call(void 0) < 0.5) directionX = Math.sign(dx);
      else directionY = Math.sign(dy);
    } else {
      if (effects.getRandom(actor).call(void 0) < 0.5) directionX = 1;
      else directionY = 1;
    }
    if (directionX === 0 && directionY === 0 && (dx !== 0 || dy !== 0)) {
      directionX = Math.sign(dx);
      directionY = Math.sign(dy);
      if (Math.abs(dx) > Math.abs(dy)) directionY = 0;
      else directionX = 0;
    }
    if (directionX !== 0 || directionY !== 0) {
      const { x, y } = Reflect.apply(effects.getKnockbackDestination(actor, monster), monster, [
        monster.x,
        monster.y,
        directionX,
        directionY,
        1,
      ]);
      if (x !== monster.x || y !== monster.y) {
        // These unused reads are observable on existing entity accessors.
        const oldX = monster.x;
        const oldY = monster.y;
        Reflect.apply(effects.getRestoreBackground(actor, monster), monster, []);
        monster.x = x;
        monster.y = y;
        Reflect.apply(effects.getSavePosition(actor, monster), monster, [x, y]);
        world.dungeon[y][x].类型 = data.cellTypes.怪物;
        world.dungeon[y][x].关联怪物 = monster;
        Reflect.apply(effects.getTerrainEffect(actor, monster), monster, []);
        Reflect.apply(effects.getHealthBar(actor, monster), monster, []);
        effects.getLog(actor).call(void 0, `${monster.类型} 被击退了！`, '信息');
      }
    }
  }
}
