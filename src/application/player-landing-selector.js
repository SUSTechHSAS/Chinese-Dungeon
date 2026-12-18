const landingCalls = new WeakMap();

export function selectActorLanding(runtime, actor) {
  if (!actor || typeof actor !== 'object' || typeof actor.id !== 'string') {
    throw new TypeError('Landing actor must be explicit');
  }
  if (!landingCalls.has(runtime)) landingCalls.set(runtime, new WeakMap());
  const actorCalls = landingCalls.get(runtime);
  const landing = runtime.rules.turns.处理玩家着陆效果;
  const cached = actorCalls.get(actor);
  if (cached?.landing === landing) return cached.call;
  const call = (...coordinates) => Reflect.apply(landing, undefined, [...coordinates, actor]);
  actorCalls.set(actor, { landing, call });
  return call;
}
