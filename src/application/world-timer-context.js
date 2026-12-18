import { ActorDirectory } from '../core/player-directory.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';
import { getRegisteredDamageCapabilityProvider } from './player-damage-selectors.js';
import { shouldTickWorldSurvivalSource } from './world-survival-stone.js';

const active = new WeakMap();

export function isWorldTimerBusy(runtime) {
  return (active.get(runtime)?.size ?? 0) > 0;
}

/** Shared timer effects are synchronous and pin the actual floor object, not merely its class. */
export function runWorldTimer(runtime, item, run) {
  if (shouldTickWorldSurvivalSource(runtime, item) === false) return false;
  if (
    runtime.state.network?.联机模式 &&
    (runtime.session?.ready === false || runtime.session?.protocol?.enabled)
  )
    return false;
  const directory = runtime.players;
  if (!(directory instanceof ActorDirectory)) return run(null);
  if (!item || typeof item !== 'object') return false;
  let running = active.get(runtime);
  if (!running) active.set(runtime, (running = new Set()));
  if (running.has(item)) return false;
  running.add(item);
  try {
    const world = runtime.state.world,
      dungeon = world.地牢,
      floor = world.当前层数,
      x = item.x,
      y = item.y,
      data = item.自定义数据;
    const current = () =>
      runtime.players === directory &&
      runtime.state.world === world &&
      world.地牢 === dungeon &&
      world.当前层数 === floor &&
      item.x === x &&
      item.y === y &&
      item.自定义数据 === data &&
      Number.isSafeInteger(x) &&
      Number.isSafeInteger(y) &&
      dungeon[y]?.[x]?.关联物品 === item;
    if (!current()) return false;
    const context = {
      world,
      dungeon,
      floor,
      x,
      y,
      data,
      current,
      actorTargets() {
        if (!current()) return [];
        return directory.list().map((actor) => {
          const position = actor.position,
            attributes = actor.attributes;
          const contact = () =>
            current() &&
            (actor === getLocalActor(runtime) || isWorldActor(runtime, actor)) &&
            actor.position === position &&
            actor.attributes === attributes &&
            position.x === x &&
            position.y === y &&
            attributes.当前生命值 > 0;
          return {
            actor,
            current: contact,
            notify(message, level) {
              if (contact()) runtime.events?.emit?.('actor:notification', { id: actor.id, message, level });
            },
            kill(cause) {
              if (!contact()) return false;
              if (actor === getLocalActor(runtime))
                return runtime.rules.lifecycle.玩家死亡.call(void 0, cause);
              const death = getRegisteredDamageCapabilityProvider(runtime, actor)?.getDeath(actor);
              if (typeof death !== 'function') throw new TypeError('World timer requires actor-owned death');
              if (!contact()) return false;
              attributes.当前生命值 = 0;
              death(cause);
              return true;
            },
          };
        });
      },
    };
    return run(context);
  } finally {
    running.delete(item);
  }
}
