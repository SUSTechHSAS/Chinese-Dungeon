function assertActor(actor, ports) {
  if (!actor || actor !== ports.actor) throw new TypeError('Centipede attack actor does not match ports');
}

export function attackCentipede(actor, monster, ports) {
  assertActor(actor, ports);
  if (monster.当前生命值 / monster.生命值 < 0.4) monster.基础攻击力 = 9;
  return ports.combat.attack(actor, monster);
}

export function attackCentipedePart(actor, part, ports) {
  assertActor(actor, ports);
  // A segment whose body link was lost (e.g. a failed restore link) has nothing to attack for; its
  // movement step removes it. v1535 dereferenced the missing body here and threw every turn.
  if (!part.主体) return false;
  if (part.主体.状态 === ports.data.dormantMonsterStatus) return false;
  if (part.当前生命值 / part.生命值 < 0.4) part.基础攻击力 = 8;
  return ports.combat.attack(actor, part);
}
