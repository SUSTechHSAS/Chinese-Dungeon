import { victimAtCell } from './effect-victim.js';

/** Apply the boulder trap's damage-only effect to the actor standing on its cell. */
export function triggerRockfallTrap(actor, trap, capabilities) {
  if (actor == null) throw new TypeError('Rockfall trap requires an explicit actor');

  const victim = victimAtCell(capabilities.getActors(actor), trap.x, trap.y);
  capabilities.assertVictim(actor, victim);
  capabilities.getDamageRule(actor).call(void 0, trap.自定义数据.get('伤害'), trap.名称, victim);
}
