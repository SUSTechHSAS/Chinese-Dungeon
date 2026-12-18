import { createRuntimeDate, runtimeDateNow } from './runtime-clock.js';
import { getLocalActor } from './actor-directory.js';

const cache = new WeakMap();
/** A local save capability, not a remote actor or server-authoritative snapshot API. */
export function getLocalGameSavePorts(runtime) {
  if (!cache.has(runtime))
    cache.set(runtime, {
      actor: getLocalActor(runtime),
      get world() {
        return runtime.state.world;
      },
      get game() {
        return runtime.state.game;
      },
      get render() {
        return runtime.state.render;
      },
      get editor() {
        return runtime.state.editor;
      },
      get ui() {
        return runtime.state.ui;
      },
      get console() {
        return runtime.platform.console;
      },
      get data() {
        return runtime.data;
      },
      get types() {
        return runtime.types;
      },
      now: () => runtimeDateNow(runtime),
      createDate: () => createRuntimeDate(runtime),
      effects: {
        getSerializeItem: () => runtime.rules.persistence.序列化物品,
        getSerializeFloor: () => runtime.rules.persistence.序列化楼层,
        getNotify: () => runtime.rules.notifications.显示通知,
      },
    });
  return cache.get(runtime);
}
