import { clearRoomContents } from '../features/world/room-cleanup.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  return {
    world: {
      get dungeon() {
        return runtime.state.world.地牢;
      },
      get timers() {
        return runtime.state.world.所有计时器;
      },
      get monsters() {
        return runtime.state.world.所有怪物;
      },
      set monsters(value) {
        runtime.state.world.所有怪物 = value;
      },
    },
    renderer: {
      get draw() {
        return runtime.rules.renderer.绘制;
      },
      get legacyReceiver() {
        return runtime.compat.thisValue(undefined);
      },
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function clearRoomContentsWithRuntime(runtime, room) {
  return clearRoomContents(room, getPorts(runtime));
}
