const portsByRuntime = new WeakMap();

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) {
    const world = {};
    Object.defineProperties(world, {
      dungeon: { get: () => runtime.state.world.地牢 },
      dungeonSize: { get: () => runtime.state.world.地牢大小 },
    });

    const data = {};
    Object.defineProperty(data, 'cellTypes', { get: () => runtime.data.单元格类型 });

    portsByRuntime.set(runtime, { world, data });
  }
  return portsByRuntime.get(runtime);
}

export function getLocalGhostNavigationPorts(runtime) {
  return getPorts(runtime);
}
