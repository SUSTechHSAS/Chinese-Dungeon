function invoke(selector, actor, args) {
  return Reflect.apply(selector(actor), undefined, args);
}

function assertActor(actor, ports) {
  if (!actor || actor !== ports.actor) throw new TypeError('Moving spirit actor does not match ports');
}

export function moveMovingSpirit(actor, monster, ports, findPath, moveBase) {
  assertActor(actor, ports);
  monster.生命周期--;
  if (monster.生命周期 <= 0) {
    monster.受伤(999, '消散');
    return;
  }
  // Several players: it homes in on the player it is after. Without the capability, the actor.
  const body = typeof ports.targeting.body === 'function' ? ports.targeting.body(actor, monster) : actor;
  if (!body) {
    monster.目标路径 = null;
    return false;
  }
  monster.目标路径 = findPath(body.position.x, body.position.y);
  moveBase();
}

export function attackMovingSpirit(actor, monster, ports) {
  assertActor(actor, ports);
  const target = ports.targeting.resolve(actor, monster);
  if (!target) return false;
  // It bursts on the player it is after, whose body must be the one next to it.
  const distance = Math.abs(monster.x - target.position.x) + Math.abs(monster.y - target.position.y);
  if (distance <= 1) {
    invoke(ports.effects.getPlayerDamage, actor, [monster.攻击力, monster, target.actor]);
    monster.受伤(999, '撞击');
    invoke(ports.effects.getPlanCellEffects, actor, [[{ x: monster.x, y: monster.y }], '8A2BE2']);
  }
  return false;
}

export function removeMovingSpirit(monster, ports) {
  ports.world.restoreMonsterBackground(monster);
  ports.ui.removeHealthBar(monster);
  ports.world.removeMonster(monster);
  ports.world.removeMonsterStatus(monster);
}
