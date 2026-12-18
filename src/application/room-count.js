import { getRoomCountElement, updateRoomCount } from '../ui/hud/room-count-panel.js';
import { updateHudBonuses } from './hud-bonuses.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  return {
    getElement() {
      return getRoomCountElement(runtime.platform.document);
    },
    getVisitedRooms() {
      return runtime.state.world.已访问房间;
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function updateRoomCountWithRuntime(runtime) {
  updateHudBonuses(runtime);
  return updateRoomCount(getPorts(runtime));
}
