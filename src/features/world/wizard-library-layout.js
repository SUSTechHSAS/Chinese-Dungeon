const roomDefinitions = [
  ['中央大厅', 0, 45, 45, 11, 11],
  ['火焰之径', 1, 58, 48, 20, 5],
  ['火焰宝库', 2, 80, 48, 7, 7],
  ['冰霜书库', 3, 47, 15, 7, 25],
  ['冰霜宝库', 4, 48, 5, 7, 7],
  ['奥术回廊', 5, 22, 48, 21, 5],
  ['奥术宝库', 6, 13, 48, 7, 7],
  ['剧毒档案室', 7, 48, 58, 5, 11],
  ['剧毒宝库', 8, 48, 71, 7, 7],
  ['最终秘室', 9, 60, 10, 15, 15],
];

const roomConnections = [
  ['中央大厅', '火焰之径'],
  ['火焰之径', '火焰宝库'],
  ['中央大厅', '冰霜书库'],
  ['冰霜书库', '冰霜宝库'],
  ['中央大厅', '奥术回廊'],
  ['奥术回廊', '奥术宝库'],
  ['中央大厅', '剧毒档案室'],
  ['剧毒档案室', '剧毒宝库'],
];

export function createWizardLibraryRooms() {
  return roomDefinitions.map(([名称, id, x, y, w, h]) => ({ 名称, id, x, y, w, h, 门: [] }));
}

export function connectWizardLibraryRooms(ports, getRoom) {
  const connectedRoomPairs = new Set();
  const connectAndGenerateCorridor = (roomNameA, roomNameB) => {
    const roomA = getRoom(roomNameA);
    const roomB = getRoom(roomNameB);
    if (!roomA || !roomB) return;
    const roomPairId = [roomA.id, roomB.id].sort().join('-');
    if (connectedRoomPairs.has(roomPairId)) return;
    const path = Reflect.apply(ports.rooms.connect, undefined, [roomA, roomB]);
    if (path) {
      Reflect.apply(ports.rooms.generateCorridor, undefined, [path]);
      connectedRoomPairs.add(roomPairId);
    }
  };

  for (const [roomA, roomB] of roomConnections) connectAndGenerateCorridor(roomA, roomB);
}

export function carveWizardIceLibrary(ports, room) {
  let connected = false;
  let attempts = 0;
  do {
    for (let y = room.y; y < room.y + room.h; y++) {
      for (let x = room.x; x < room.x + room.w; x++) {
        ports.world.地牢[y][x].背景类型 = ports.cellTypes.room;
      }
    }
    for (let y = room.y; y < room.y + room.h; y++) {
      for (let x = room.x; x < room.x + room.w; x++) {
        if (ports.random() < 0.3) ports.world.地牢[y][x].背景类型 = ports.cellTypes.wall;
      }
    }
    connected = Reflect.apply(ports.specialLevels.checkRoomConnectivity, undefined, [room]);
    attempts++;
  } while (!connected && attempts < 1000);
}

export function carveWizardFinalRoom(ports, room) {
  let connected = false;
  let attempts = 0;
  do {
    for (let y = room.y; y < room.y + room.h; y++) {
      for (let x = room.x; x < room.x + room.w; x++) {
        ports.world.地牢[y][x].背景类型 = ports.cellTypes.room;
      }
    }
    const wallCount = 4 + Math.round(ports.random() * 4);
    for (let i = 0; i < wallCount; i++) {
      const isHorizontal = ports.random() < 0.5;
      const wallLength = 2 + Math.floor(ports.random() * (room.w - 3));
      if (isHorizontal) {
        const y = room.y + Math.floor(ports.random() * room.h);
        const xStart = room.x + Math.floor(ports.random() * (room.w - wallLength));
        for (let x = xStart; x < xStart + wallLength; x++) {
          if (ports.world.地牢[y]?.[x]) ports.world.地牢[y][x].背景类型 = ports.cellTypes.wall;
        }
      } else {
        const x = room.x + Math.floor(ports.random() * room.w);
        const yStart = room.y + Math.floor(ports.random() * (room.h - wallLength));
        for (let y = yStart; y < yStart + wallLength; y++) {
          if (ports.world.地牢[y]?.[x]) ports.world.地牢[y][x].背景类型 = ports.cellTypes.wall;
        }
      }
    }
    connected = Reflect.apply(ports.specialLevels.checkRoomConnectivity, undefined, [room]);
    attempts++;
  } while (!connected && attempts < 2000);
}
