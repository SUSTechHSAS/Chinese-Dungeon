/** Announcing death and starting death are distinct: showing a panel announces again, without locking. */
export function announceActorDeath(actor, effects) {
  effects.playDeathSound(actor);
  effects.getEmit(actor).call(void 0, '玩家死亡', { x: actor.position.x, y: actor.position.y });
}

/** The event may replace attributes; acquire the movement lock only after its callback. */
export function beginActorDeath(actor, effects) {
  announceActorDeath(actor, effects);
  actor.attributes.允许移动++;
}
