import { victimAtCell } from './effect-victim.js';

export function triggerSpikeTrap(actor, trap, capabilities) {
  if (actor == null) throw new TypeError('Spike trap requires an explicit actor');

  const victim = victimAtCell(capabilities.getActors(actor), trap.x, trap.y);
  capabilities.assertVictim(actor, victim);
  const current = capabilities.captureActor?.(victim);
  capabilities.getDamageRule(actor).call(void 0, trap.自定义数据.get('伤害'), trap.名称, victim);
  // A lethal native hit has already retired this body's statuses. The ordinary local
  // adapter keeps its original post-hit callback sequence, including a lethal contact.
  if (current?.() === false) return;

  const StatusEffect = capabilities.getStatusEffectType(actor);
  new StatusEffect(
    '缓慢',
    capabilities.getStatusEffectColor(actor, '缓慢'),
    '慢',
    trap.自定义数据.get('减速回合'),
  );
}
