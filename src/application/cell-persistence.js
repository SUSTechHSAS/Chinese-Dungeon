import { getLocalActor } from './actor-directory.js';

const localPorts = new WeakMap();

/** Local save wiring; cell codecs receive the actor and live rule capabilities explicitly. */
export function getLocalCellPersistencePorts(runtime) {
  if (!localPorts.has(runtime))
    localPorts.set(runtime, {
      actor: getLocalActor(runtime),
      get data() {
        return runtime.data;
      },
      get render() {
        return runtime.state.render;
      },
      get world() {
        return runtime.state.world;
      },
      get types() {
        return runtime.types;
      },
      get console() {
        return runtime.platform.console;
      },
      effects: {
        getSerializeItem: () => runtime.rules.persistence.序列化物品,
        getSwitchFloor: () => runtime.rules.floors.切换楼层,
      },
    });
  return localPorts.get(runtime);
}
