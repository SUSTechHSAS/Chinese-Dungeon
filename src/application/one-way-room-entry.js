import { processOneWayRoomEntry } from '../features/world/one-way-room-entry.js';

export function processLocalOneWayRoomEntry(runtime, oldX, oldY, x, y) {
  const world = {
    get dungeon() {
      return runtime.state.world.地牢;
    },
    get roomMap() {
      return runtime.state.world.房间地图;
    },
    get rooms() {
      return runtime.state.world.房间列表;
    },
  };

  return processOneWayRoomEntry(oldX, oldY, x, y, {
    world,
    isNetworkMode: () => runtime.state.network.联机模式,
    getCellTypes: () => runtime.data.单元格类型,
    getRandomOneWayDirection: () => runtime.rules.rooms.randomlySetOneWayDirection,
  });
}
