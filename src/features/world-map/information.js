export function selectWorldMapInformationFloor(ports) {
  return ports.state.当前查看楼层 === ports.world.当前层数
    ? { 房间列表: ports.world.房间列表, 房间地图: ports.world.房间地图, 已访问房间: ports.actor.visitedRooms }
    : ports.world.所有地牢层.get(ports.state.当前查看楼层);
}

export function updateWorldMapInformation(ports, floor, roomId, x, y) {
  if (
    roomId !== undefined &&
    roomId !== -1 &&
    (floor?.已访问房间.has(roomId) || ports.developer || ports.mode == '地图编辑器')
  ) {
    const room = floor?.房间列表?.find((r) => r && r.id === roomId);
    if (room) {
      ports.state.悬停信息 = `房间 ${room.id}: ${room.名称 || '未命名'} (${room.类型 || '普通'})`;
      return;
    }
  }
  ports.state.悬停信息 = `(${x}, ${y})`;
}
