import { isWorldActor } from './actor-rules.js';

const callbacks = new WeakMap();
const current = (runtime, actor) =>
  !runtime.disposed && !runtime.state.network?.联机模式 && isWorldActor(runtime, actor);

/** Original per-player UI callbacks become private feedback, never observer UI or broadcasts. */
function forActor(runtime, actor) {
  let actors = callbacks.get(runtime);
  if (!actors) callbacks.set(runtime, (actors = new WeakMap()));
  let effects = actors.get(actor);
  if (!effects) {
    effects = Object.freeze({
      notify(content, type = '信息', force = false, duration = 1500) {
        if (!current(runtime, actor) || typeof content !== 'string') return;
        runtime.events?.emit?.('actor:notification', {
          id: actor.id,
          content,
          type,
          force: Boolean(force),
          duration,
        });
      },
      log(content, type = '信息') {
        if (!current(runtime, actor) || typeof content !== 'string') return;
        runtime.events?.emit?.('actor:logging', { id: actor.id, content, type });
      },
    });
    actors.set(actor, effects);
  }
  return effects;
}

export const getWorldActorNotification = (runtime, actor) => forActor(runtime, actor).notify;
export const getWorldActorLog = (runtime, actor) => forActor(runtime, actor).log;
