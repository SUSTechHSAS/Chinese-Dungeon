import { getLocalActor } from './actor-directory.js';

const localPorts = new WeakMap();

/** Local save compatibility, not a remote actor resolver or room authorization boundary. */
export function getLocalFloorRestorationPorts(runtime) {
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
      get console() {
        return runtime.platform.console;
      },
      effects: {
        getRestoreItem: () => runtime.rules.persistence.恢复物品,
        getRestoreCell: () => runtime.rules.persistence.恢复单元格,
        getRestoreMonster: () => runtime.rules.persistence.恢复怪物,
      },
    });
  return localPorts.get(runtime);
}
