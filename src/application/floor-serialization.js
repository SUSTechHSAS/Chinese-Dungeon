import { getLocalActor } from './actor-directory.js';

const localPorts = new WeakMap();

/** Local floor save assembly; no remote floor or player authority is implied. */
export function getLocalFloorSerializationPorts(runtime) {
  if (!localPorts.has(runtime))
    localPorts.set(runtime, {
      actor: getLocalActor(runtime),
      get console() {
        return runtime.platform.console;
      },
      effects: {
        getSerializeItem: () => runtime.rules.persistence.序列化物品,
        getSerializeCell: () => runtime.rules.persistence.序列化单元格,
        getSerializeMonster: () => runtime.rules.persistence.序列化怪物,
      },
    });
  return localPorts.get(runtime);
}
