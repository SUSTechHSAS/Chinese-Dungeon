function assertActor(actor, ports) {
  if (!actor || actor !== ports.actor) throw new TypeError('Monster attack actor does not match ports');
}

/** Resolve the victim and settle one base monster attack through the selected local capabilities. */
export function attackMonster(actor, monster, ports) {
  assertActor(actor, ports);
  const skillTarget = ports.target.resolveSkillTarget(actor, monster);
  const target = monster.目标;
  if (!target) return false;
  if (ports.world.getStatus(actor, monster)?.类型 === '冻结') return;

  const distance = Math.abs(monster.x - target.x) + Math.abs(monster.y - target.y);
  if (distance > monster.攻击范围) return;
  if (monster.通向目标路径 && monster.通向目标路径?.length > monster.攻击范围) return false;
  if (monster.攻击冷却回合剩余 > 0) {
    monster.攻击冷却回合剩余 -= 1;
    return false;
  }
  if (!monster.通向目标路径) return false;

  Reflect.apply(ports.effects.getHealthBar(actor, monster), monster, []);
  // Any player's body can be the one hit (v1535 compared with its single player).
  const bodies = ports.target.bodies?.(actor) ?? [actor];
  const body = bodies.find((entry) => target.x === entry.position.x && target.y === entry.position.y);
  if (body) {
    const victim = body === actor ? (skillTarget?.actor ?? body) : body;
    if (ports.target.canTargetActor?.(victim) === false) return false;
    const targetCurrent = ports.target.captureActor?.(victim);
    ports.effects.getPlayerDamage(actor).call(void 0, monster.攻击力, monster, victim);
    if (ports.target.canTargetActor?.(victim) === false || targetCurrent?.() === false) {
      // The hit happened, but its attack-success skill must not push/status a now-downed body.
      monster.攻击冷却回合剩余 = monster.攻击冷却;
      return true;
    }
  } else if (target instanceof ports.types.getPet(actor)) {
    // A retained item/old-floor pet is not a physical attack victim, even if a previous
    // chase callback still holds its object. Ordinary adapters without this port retain
    // their original target and callback order.
    if (ports.target.canTargetPet?.(target) === false) return false;
    Reflect.apply(target.受伤, target, [monster.攻击力, monster]);
    const otherOwner =
      bodies.length > 1 && bodies.some((body) => body !== actor && body.activePets?.includes(target));
    if (!otherOwner)
      ports.effects.getLog(actor).call(void 0, `${monster.类型} 攻击了你的宠物 ${target.名称}！`, '警告');
  } else if (target instanceof ports.types.getMonster(actor)) {
    Reflect.apply(target.受伤, target, [monster.攻击力, monster]);
  } else {
    return false;
  }

  Reflect.apply(ports.effects.getTriggerSkill(actor, monster), monster, [
    '攻击成功后',
    { 目标: monster.目标, 伤害: monster.攻击力 },
  ]);
  monster.攻击冷却回合剩余 = monster.攻击冷却;
  if (monster.通向目标路径) ports.effects.getCellEffect(actor).call(void 0, monster.通向目标路径);

  return true;
}
