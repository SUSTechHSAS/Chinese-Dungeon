import { getLocalActor } from './actor-directory.js';

const localPorts = new WeakMap();

/** Legacy constructors and item codecs remain local capabilities, not remote authority. */
export function getLocalMonsterCodecPorts(runtime) {
  if (!localPorts.has(runtime))
    localPorts.set(runtime, {
      actor: getLocalActor(runtime),
      get world() {
        return runtime.state.world;
      },
      get types() {
        return runtime.types;
      },
      get data() {
        return runtime.data;
      },
      get constructors() {
        return runtime.registry.constructors;
      },
      get icons() {
        return runtime.state.render.图标映射;
      },
      get customLevel() {
        return runtime.state.game.是否是自定义关卡;
      },
      get console() {
        return runtime.platform.console;
      },
      effects: {
        getRandom: () => runtime.state.game.prng,
        getSerializeItem: () => runtime.rules.persistence.序列化物品,
        getRestoreItem: () => runtime.rules.persistence.恢复物品,
      },
    });
  return localPorts.get(runtime);
}
