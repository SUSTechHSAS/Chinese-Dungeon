import { triggerInvisibleGasTrap } from '../features/world/invisible-gas-trap.js';

import { assertRuleActor, messageFor, protectionFor, statusTypeFor } from './actor-rules.js';
import { isWorldEnvironmentTarget, worldEnvironmentContactActors } from './world-environment-targets.js';

function assertLocalActor(runtime, actor) {
  // The local player, or another player's body (application/world-actors.js).
  assertRuleActor(runtime, actor, 'Gas trap');
}

function createCapabilities(runtime) {
  return {
    assertActor(actor) {
      assertLocalActor(runtime, actor);
    },
    getActors(actor) {
      assertLocalActor(runtime, actor);
      return worldEnvironmentContactActors(runtime, actor);
    },
    assertVictim(actor, victim) {
      assertLocalActor(runtime, actor);
      if (victim !== actor) throw new TypeError('Gas trap cannot affect a foreign actor');
    },
    getProtectionRule(actor) {
      assertLocalActor(runtime, actor);
      return protectionFor(runtime, actor);
    },
    getNotificationRule(actor) {
      assertLocalActor(runtime, actor);
      return messageFor(runtime, actor, runtime.rules.notifications.显示通知);
    },
    getStatusEffectType(actor) {
      assertLocalActor(runtime, actor);
      return statusTypeFor(runtime, actor);
    },
    getPoisonColor(actor) {
      assertLocalActor(runtime, actor);
      const colors = runtime.data.效果颜色编号映射;
      const poison = runtime.data.效果名称编号映射.中毒;
      return colors[poison];
    },
    getLogRule(actor) {
      assertLocalActor(runtime, actor);
      return messageFor(runtime, actor, runtime.rules.notifications.添加日志);
    },
    getRevealTrapClusterRule(actor) {
      assertLocalActor(runtime, actor);
      return runtime.rules.traps.揭示并激活陷阱群;
    },
  };
}

export function triggerInvisibleGasTrapForRuntime(runtime, entrant, actor, trap) {
  if (entrant === '玩家') {
    assertLocalActor(runtime, actor);
    if (!isWorldEnvironmentTarget(runtime, actor)) return false;
  }
  return triggerInvisibleGasTrap(actor, entrant, trap, createCapabilities(runtime));
}
