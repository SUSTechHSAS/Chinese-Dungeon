import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';

// A synchronous cause, not a replacement for the runtime local execution actor.
const contexts = new WeakMap();

export function getSwitchActionContext(runtime) {
  return contexts.get(runtime) ?? null;
}

export function withSwitchActionActor(runtime, actor, run) {
  const previous = contexts.get(runtime);
  if (previous && !previous.current()) return false;
  if (!actor || previous?.actor === actor) return run(previous ?? null);
  if (actor !== getLocalActor(runtime) && !isWorldActor(runtime, actor)) return false;
  const world = runtime.state.world,
    dungeon = world.地牢,
    floor = world.当前层数,
    position = actor.position,
    attributes = actor.attributes,
    inventory = actor.inventory;
  const context = {
    actor,
    world,
    dungeon,
    floor,
    current: () =>
      (actor === getLocalActor(runtime) || isWorldActor(runtime, actor)) &&
      runtime.state.world === world &&
      world.地牢 === dungeon &&
      world.当前层数 === floor &&
      actor.position === position &&
      actor.attributes === attributes &&
      actor.inventory === inventory,
  };
  contexts.set(runtime, context);
  try {
    return run(context);
  } finally {
    if (previous) contexts.set(runtime, previous);
    else contexts.delete(runtime);
  }
}
