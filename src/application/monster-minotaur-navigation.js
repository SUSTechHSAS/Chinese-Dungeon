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

    const effects = {
      getBuildWalls: () => runtime.rules.rooms.生成墙壁,
    };

    portsByRuntime.set(runtime, { world, data, effects });
  }
  return portsByRuntime.get(runtime);
}

export function getLocalMinotaurNavigationPorts(runtime) {
  return getPorts(runtime);
}
