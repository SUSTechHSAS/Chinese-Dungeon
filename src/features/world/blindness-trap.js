import { victimAtCell } from './effect-victim.js';

export function triggerBlindnessTrap(actor, trap, capabilities) {
  if (actor == null) throw new TypeError('Blindness trap requires an explicit actor');

  const victim = victimAtCell(capabilities.getActors(actor), trap.x, trap.y);
  if (!victim) {
    capabilities.notify(actor, '防化服阻挡了致盲粉尘！', '成功');
    return;
  }
  capabilities.assertVictim(actor, victim);
  if (capabilities.isProtected(actor, victim)) {
    capabilities.notify(actor, '防化服阻挡了致盲粉尘！', '成功');
    return;
  }

  const StatusEffect = capabilities.getStatusEffectType(actor);
  new StatusEffect('失明', '#333333', '👁️‍🗨️', trap.自定义数据.get('失明持续'));
}
