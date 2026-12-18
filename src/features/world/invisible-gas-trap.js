import { victimAtCell } from './effect-victim.js';

function revealTrapCluster(actor, trap, capabilities) {
  const trapId = trap.自定义数据.get('关联陷阱ID');
  if (trapId === undefined) return;

  const reveal = capabilities.getRevealTrapClusterRule(actor);
  reveal.call(void 0, trapId, trap.自定义数据.get('中毒持续'), trap.自定义数据.get('中毒强度'));
}

export function triggerInvisibleGasTrap(actor, entrant, trap, capabilities) {
  if (entrant !== '玩家') return false;
  capabilities.assertActor(actor);

  if (trap.自定义数据.get('已触发') || actor.position.x !== trap.x || actor.position.y !== trap.y)
    return false;

  trap.自定义数据.set('已触发', true);

  const victim = victimAtCell(capabilities.getActors(actor), trap.x, trap.y);
  if (victim) capabilities.assertVictim(actor, victim);
  if (victim && capabilities.getProtectionRule(actor).call(void 0, victim.position, victim)) {
    capabilities.getNotificationRule(actor).call(void 0, '防化服抵挡了陷阱的毒气喷射！', '成功');
    revealTrapCluster(actor, trap, capabilities);
    return false;
  }

  const strength = trap.自定义数据.get('中毒强度');
  const duration = trap.自定义数据.get('中毒持续');
  const StatusEffect = capabilities.getStatusEffectType(actor);
  const color = capabilities.getPoisonColor(actor);
  new StatusEffect('中毒', color, '☠️', duration, null, null, null, strength);
  capabilities.getLogRule(actor).call(void 0, '你踩中了隐藏的毒气陷阱！', '错误');
  revealTrapCluster(actor, trap, capabilities);
  return false;
}
