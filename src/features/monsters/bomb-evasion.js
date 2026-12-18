function assertActor(actor, ports) {
  if (!actor || actor !== ports.actor) throw new TypeError('Monster bomb evasion actor does not match ports');
}

function distance(monster, bomb) {
  return Math.abs(monster.x - bomb.x) + Math.abs(monster.y - bomb.y);
}

/** Redirect a shared monster using its current navigation methods and the selected local actor scope. */
export function evadeDangerousMonsterBomb(actor, monster, ports) {
  assertActor(actor, ports);
  const dangerousBombs = [];
  ports.world.getTimers(actor).forEach((timer) => {
    if (ports.effects.isBomb(actor, timer) && ports.effects.getBombSource(actor, timer) === '怪物') {
      if (distance(monster, timer) <= (ports.effects.getExplosionRadius(actor, timer) || 3)) {
        dangerousBombs.push(timer);
      }
    }
  });

  if (dangerousBombs.length === 0) return false;

  const nearestBomb = dangerousBombs.sort((a, b) => distance(monster, a) - distance(monster, b))[0];
  const escape = Reflect.apply(ports.effects.getEscapeTarget(actor, monster), monster, [
    nearestBomb.x,
    nearestBomb.y,
    10,
    actor,
  ]);
  if (!escape) return false;

  const path = Reflect.apply(ports.effects.getPath(actor, monster), monster, [escape.x, escape.y]);
  if (!path) return false;
  monster.目标路径 = path;
  if (path.length === 0) return false;

  Reflect.apply(ports.effects.getLog(actor), undefined, [`${monster.类型} 正在逃离炸弹！`, '信息']);
  return true;
}
