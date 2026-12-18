export function createFinalBossSupplyRooms() {
  return [
    { id: 0, x: 10, y: 48, w: 7, h: 7, 门: [] },
    { id: 1, x: 20, y: 48, w: 7, h: 7, 门: [] },
    { id: 2, x: 30, y: 48, w: 7, h: 7, 门: [] },
  ];
}

export function connectFinalBossSupplyRooms(ports) {
  const connectedRooms = new Set();
  const connect = (roomA, roomB) => {
    const roomPairId = [roomA.id, roomB.id].sort().join('-');
    if (connectedRooms.has(roomPairId)) return;
    const path = Reflect.apply(ports.rooms.connect, undefined, [roomA, roomB]);
    if (path) {
      Reflect.apply(ports.rooms.generateCorridor, undefined, [path]);
      connectedRooms.add(roomPairId);
    }
  };

  connect(ports.world.房间列表[0], ports.world.房间列表[1]);
  connect(ports.world.房间列表[1], ports.world.房间列表[2]);
}

export function createFinalBossGuardRoom() {
  return { id: 3, x: 45, y: 75, w: 11, h: 11, 门: [], 名称: '皇家卫队室' };
}

export function createFinalBossThroneRoom() {
  return { id: 4, x: 80, y: 45, w: 17, h: 17, 门: [], 名称: '最终秘室' };
}
