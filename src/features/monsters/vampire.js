function invoke(selector, actor, args) {
  return Reflect.apply(selector(actor), undefined, args);
}

/**
 * Vampire attacks keep the base hit lifecycle and add a monster-owned post-hit
 * recovery phase. This is intentionally separate from the weapon life-steal rule:
 * the vampire always restores from its configured attack ratio after a successful
 * base attack, while the weapon has its own probability and buff timing.
 */
export function attackVampireMonster(actor, monster, ports, attackBase) {
  if (actor !== ports.actor) throw new TypeError('Vampire actor does not match ports');
  const success = attackBase();
  if (!success) return success;

  const damage = monster.攻击力;
  const amount = Math.ceil(damage * monster.吸血比例);
  monster.当前生命值 = Math.min(monster.生命值, monster.当前生命值 + amount);
  invoke(ports.effects.getLog, actor, [`${monster.类型} 吸取了你的生命，恢复了 ${amount} 点生命！`, '警告']);
  invoke(ports.effects.getHealthBar, actor, [monster]);
  return success;
}
