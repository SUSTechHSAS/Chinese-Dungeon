const localPorts = new WeakMap();

export function getLocalWorldUpdateItemPorts(runtime) {
  if (!localPorts.has(runtime)) {
    localPorts.set(runtime, {
      get world() {
        return runtime.state.world;
      },
      effects: {
        getRestoreItem: () => runtime.rules.persistence.恢复物品,
      },
    });
  }
  return localPorts.get(runtime);
}
