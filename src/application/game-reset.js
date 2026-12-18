import { getLocalPlayerFieldSetter } from './player-context.js';
import { getLocalActor } from './actor-directory.js';

const cache = new WeakMap();
/** Local whole-session reset. Shared world cleanup is not a per-player reset command. */
export function getLocalGameResetPorts(runtime) {
  if (!cache.has(runtime))
    cache.set(runtime, {
      actor: getLocalActor(runtime),
      get world() {
        return runtime.state.world;
      },
      get game() {
        return runtime.state.game;
      },
      get editor() {
        return runtime.state.editor;
      },
      get input() {
        return runtime.state.input;
      },
      get ui() {
        return runtime.state.ui;
      },
      get document() {
        return runtime.platform.document;
      },
      get types() {
        return runtime.types;
      },
      get data() {
        return runtime.data;
      },
      effects: {
        getCollectItem: () => runtime.rules.inventory.尝试收集物品,
        getSetPlayerField: (_actor, field) => getLocalPlayerFieldSetter(runtime, field),
      },
    });
  return cache.get(runtime);
}
