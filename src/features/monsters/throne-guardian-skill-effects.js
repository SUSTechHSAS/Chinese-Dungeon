/** Actor-targeted damage effects shared by distinct guardian skill strategies. */
export function damageTargetPet(actor, pet, damage, ports) {
  const receiveDamage = ports.effects.getDamagePet(actor, pet);
  Reflect.apply(receiveDamage, pet, [damage]);
}

export function damageTargetPlayer(actor, target, damage, monster, ports) {
  const applyDamage = ports.effects.getPlayerDamage(actor);
  Reflect.apply(applyDamage, undefined, [damage, monster, target.actor]);
}
