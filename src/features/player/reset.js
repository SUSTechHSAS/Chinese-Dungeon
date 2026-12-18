import { createPlayerState, playerContextFields } from './context.js';
export function fillResetPlayerResources(ports) {
  ports.actor.attributes.当前生命值 = ports.game.自定义全局设置.初始生命值;
  ports.actor.attributes.当前能量值 = ports.game.自定义全局设置.初始能量值;
}
export function releaseResetPlayerEffects(ports) {
  Reflect.apply(ports.effects.getSetPlayerField(ports.actor, 'permanentBuffs'), undefined, [
    { 已获得效果: new Set() },
  ]);
  ports.actor.statuses.forEach((m) => {
    m.移除状态();
  });
  if (ports.actor.activeScrolls.size > 0) {
    ports.actor.activeScrolls.forEach((卷轴) => {
      ports.actor.activeScrolls.delete(卷轴);
      卷轴.卸下();
    });
  }
}
export function replaceResetPlayerAttributes(ports) {
  Reflect.apply(ports.effects.getSetPlayerField(ports.actor, 'attributes'), undefined, [
    { ...ports.actor.initialAttributes },
  ]);
  ports.actor.statuses = [];
}
export function resetPlayerRunStatistics(ports) {
  ports.actor.inventoryCapacity = 12;
  ports.actor.totalTurns = 0;
  ports.actor.totalDamageTaken = 0;
}

/**
 * Room cleanup for one actor (for example a player leaving a multiplayer room). It releases that
 * actor's statuses and active scrolls, then replaces every per-actor field with fresh defaults.
 * Unlike 重置所有游戏状态 it never touches the shared dungeon, monster table, timers, weather or any
 * other actor. The profession is kept unless the caller asks otherwise.
 */
export function resetActorRunState(actor, { keepProfession = true } = {}) {
  for (const status of [...actor.statuses]) status.移除状态?.();
  for (const scroll of [...actor.activeScrolls]) {
    actor.activeScrolls.delete(scroll);
    scroll.卸下?.();
  }
  const fresh = createPlayerState();
  for (const field of playerContextFields) {
    if (field === 'profession' && keepProfession) continue;
    actor[field] = fresh[field];
  }
}
