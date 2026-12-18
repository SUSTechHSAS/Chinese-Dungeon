function assertActor(actor, ports) {
  if (!actor || actor !== ports.actor) throw new TypeError('Corrosion attack actor does not match ports');
}

export function attackCorrosiveMonster(actor, monster, ports, attackBase) {
  assertActor(actor, ports);
  const skillTarget = ports.targeting.resolve(actor, monster);
  const attacked = monster.目标;
  const petTarget = attacked instanceof ports.types.pet;
  const targetCurrent =
    skillTarget &&
    (petTarget
      ? ports.targeting.capturePet?.(skillTarget.actor, attacked)
      : ports.targeting.captureActor?.(skillTarget.actor));
  const attackSucceeded = attackBase();
  if (!attackSucceeded) return false;
  if (ports.world.monsterStatuses.get(monster)?.类型 === '魅惑') return true;
  if (!skillTarget || targetCurrent?.() === false) return true;

  if (petTarget) {
    const effectActor = skillTarget.actor;
    if (ports.effects.getProtection(effectActor, attacked)) return false;
    const Status = ports.effects.getStatusType(effectActor);
    new Status('腐蚀', '#8FBC8F', '☠️', monster.腐蚀持续, null, monster, attacked, monster.腐蚀强度);
    ports.effects.getLog(effectActor).call(void 0, `你的宠物 ${attacked.名称} 被腐蚀了！`, '错误');
  } else if (attacked === skillTarget.position) {
    const effectActor = skillTarget.actor;
    if (ports.effects.getProtection(effectActor, skillTarget.position)) return false;
    const Status = ports.effects.getStatusType(effectActor);
    new Status('腐蚀', '#8FBC8F', '☠️', monster.腐蚀持续, null, monster, null, monster.腐蚀强度);
    ports.effects.getLog(effectActor).call(void 0, '你的装备被腐蚀了！', '错误');
  }
  return true;
}
