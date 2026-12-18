const roomDefinitions = [
  ['中央大厅', 0, 45, 45, 11, 11],
  ['北翼大门', 1, 48, 38, 5, 5],
  ['东翼大门', 2, 58, 48, 5, 5],
  ['南翼大门', 3, 48, 58, 5, 5],
  ['西翼大门', 4, 38, 48, 5, 5],
  ['北翼_冰霜回廊', 5, 46, 28, 9, 7],
  ['北翼_冰封大殿', 6, 47, 15, 7, 9],
  ['北翼_守卫室', 7, 40, 16, 5, 5],
  ['北翼_宝库', 8, 56, 16, 5, 5],
  ['东翼_灼热通道', 9, 66, 47, 9, 7],
  ['东翼_爆裂熔炉', 10, 79, 46, 9, 9],
  ['东翼_守卫室', 11, 80, 39, 5, 5],
  ['东翼_宝库', 12, 80, 57, 5, 5],
  ['南翼_藤蔓走廊', 13, 46, 66, 9, 7],
  ['南翼_毒沼之心', 14, 47, 77, 7, 9],
  ['南翼_守卫室', 15, 56, 78, 5, 5],
  ['南翼_宝库', 16, 40, 78, 5, 5],
  ['西翼_幻影之道', 17, 26, 47, 9, 7],
  ['西翼_诡诈大厅', 18, 13, 46, 9, 9],
  ['西翼_守卫室', 19, 14, 57, 5, 5],
  ['西翼_宝库', 20, 14, 39, 5, 5],
  ['四色祭坛', 21, 25, 25, 9, 9],
  ['最终秘室', 22, 26, 13, 7, 7],
];

const roomConnections = [
  ['中央大厅', '北翼大门'],
  ['中央大厅', '东翼大门'],
  ['中央大厅', '南翼大门'],
  ['中央大厅', '西翼大门'],
  ['北翼大门', '北翼_冰霜回廊'],
  ['北翼_冰霜回廊', '北翼_冰封大殿'],
  ['北翼_冰封大殿', '北翼_守卫室'],
  ['北翼_冰封大殿', '北翼_宝库'],
  ['东翼大门', '东翼_灼热通道'],
  ['东翼_灼热通道', '东翼_爆裂熔炉'],
  ['东翼_爆裂熔炉', '东翼_守卫室'],
  ['东翼_爆裂熔炉', '东翼_宝库'],
  ['南翼大门', '南翼_藤蔓走廊'],
  ['南翼_藤蔓走廊', '南翼_毒沼之心'],
  ['南翼_毒沼之心', '南翼_守卫室'],
  ['南翼_毒沼之心', '南翼_宝库'],
  ['西翼大门', '西翼_幻影之道'],
  ['西翼_幻影之道', '西翼_诡诈大厅'],
  ['西翼_诡诈大厅', '西翼_守卫室'],
  ['西翼_诡诈大厅', '西翼_宝库'],
  ['四色祭坛', '最终秘室'],
  ['北翼_守卫室', '四色祭坛'],
  ['西翼_宝库', '四色祭坛'],
  ['东翼_灼热通道', '北翼_冰霜回廊'],
  ['南翼_藤蔓走廊', '西翼_幻影之道'],
];

export function createSunkenMazeRoomLayout() {
  return roomDefinitions.map(([名称, id, x, y, w, h]) => ({ 名称, id, x, y, w, h, 门: [] }));
}

export function connectSunkenMazeRooms(ports, getRoom) {
  const connectedRoomPairs = new Set();
  const connectAndGenerateCorridor = (roomA, roomB) => {
    const roomPairId = [roomA.id, roomB.id].sort().join('-');
    if (connectedRoomPairs.has(roomPairId)) return;
    const path = Reflect.apply(ports.rooms.connect, undefined, [roomA, roomB]);
    if (path) {
      Reflect.apply(ports.rooms.generateCorridor, undefined, [path]);
      connectedRoomPairs.add(roomPairId);
    } else {
      ports.console.warn(`无法连接房间 '${roomA.名称}' 和 '${roomB.名称}'`);
    }
  };

  for (const [roomA, roomB] of roomConnections) connectAndGenerateCorridor(getRoom(roomA), getRoom(roomB));
}

export function lockSunkenMazeRoomDoors(ports, getRoom) {
  const lockRoomDoors = (roomName, colorIndex) => {
    const room = getRoom(roomName);
    if (!room) return;
    ports.world.上锁房间列表.push({ ...room, 颜色索引: colorIndex });
    room.门.forEach((doorPosition) => {
      const doorCell = ports.world.地牢[doorPosition.y]?.[doorPosition.x];
      if (doorCell && doorCell.背景类型 === ports.cellTypes.door) {
        doorCell.背景类型 = ports.cellTypes.lockedDoor;
        doorCell.钥匙ID = room.id;
        doorCell.颜色索引 = colorIndex;
        const door = ports.world.门实例列表.get(doorCell.标识);
        if (door) {
          door.类型 = '上锁的门';
          door.是否上锁 = true;
        }
      }
    });
  };

  lockRoomDoors('东翼大门', 1);
  lockRoomDoors('南翼大门', 2);
  lockRoomDoors('西翼大门', 3);
  lockRoomDoors('最终秘室', 4);
}
