function invoke(callback, ...args) {
  return Reflect.apply(callback, undefined, args);
}

export function solvePuzzleSuccess(ports, room) {
  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      const cell = ports.world.dungeon[y][x];
      if (cell.类型 === ports.cellTypes.item && cell.关联物品 instanceof ports.types.chessPiece) {
        cell.类型 = null;
        cell.关联物品 = null;
      }
    }
  }

  if (room.自定义奖励 && room.自定义奖励.length > 0) {
    room.自定义奖励.forEach((rewardConfig) => {
      const RewardType = ports.registry.constructors[rewardConfig.类名];
      if (!RewardType) return;
      const item = new RewardType(rewardConfig.配置 || {});
      invoke(ports.placement.placeItemInRoom, item, room, ports.cellTypes.item, false, true);
    });
  } else {
    invoke(ports.rooms.generateRewards, room);
  }

  invoke(ports.notifications.show, '解谜成功！获得了丰厚奖励！', '成功');
  invoke(ports.renderer.draw);
}

export async function generateSpecialRooms(ports, editorMode = false) {
  let roomWidth;
  let roomHeight;
  let roomStartX;
  let roomStartY;
  let placed = false;
  let attempts = 0;

  const roomThemes = [
    { 类型: '隐藏解谜棋盘', 概率: 0.15 },
    { 类型: '隐藏罐子房间', 概率: 0.25 },
    { 类型: '隐藏植物房间', 概率: 0.2 },
    { 类型: '隐藏书库房间', 概率: 0.25 },
    { 类型: '隐藏药水房间', 概率: 0.15 },
    { 类型: '隐藏推箱子房间', 概率: 0.2 },
  ];

  const selectedTheme = invoke(
    ports.spawning.chooseWeighted,
    roomThemes.map((theme) => ({ 值: theme.类型, 权重: theme.概率 })),
  );

  while (!placed && attempts < 100) {
    attempts++;
    roomWidth = Math.floor(ports.random() * 3) + 7;
    roomHeight = roomWidth;
    roomStartX = Math.floor(ports.random() * (ports.world.dungeonSize - roomWidth - 2)) + 1;
    roomStartY = Math.floor(ports.random() * (ports.world.dungeonSize - roomHeight - 2)) + 1;

    if (!invoke(ports.rooms.isRegionAvailable, roomStartX, roomStartY, roomWidth, roomHeight)) continue;

    const room = {
      x: roomStartX,
      y: roomStartY,
      w: roomWidth,
      h: roomHeight,
      id: ports.world.roomList.length,
      门: [],
      已连接: false,
      类型: selectedTheme,
    };
    ports.world.roomList.push(room);
    ports.world.roomList.sort((a, b) => a.id - b.id);
    invoke(ports.rooms.placeRoom, room);

    if (selectedTheme === '隐藏推箱子房间') {
      ports.game.sokobanTasks.push(invoke(ports.sokoban.generatePuzzle, room, editorMode));
    } else {
      switch (selectedTheme) {
        case '隐藏解谜棋盘':
          invoke(ports.chess.generatePuzzle, room);
          break;
        case '隐藏罐子房间':
          invoke(ports.generation.generateJarRoomContents, room);
          break;
        case '隐藏植物房间':
          invoke(ports.generation.generatePlantRoomContents, room);
          break;
        case '隐藏书库房间':
          invoke(ports.generation.generateLibraryRoomContents, room);
          break;
        case '隐藏药水房间':
          invoke(ports.generation.generatePotionRoomContents, room);
          break;
      }
    }
    placed = true;
  }
}

export function generateTreasureRing(ports) {
  const availableRooms = ports.world.roomList.filter((room) => room.类型 == '房间');
  if (availableRooms.length === 0) return;

  const targetRoom = availableRooms[Math.floor(ports.random() * availableRooms.length)];
  const ring = new ports.types.treasureRing({ 生效层数: ports.world.currentFloor });
  invoke(ports.placement.placeItemInRoom, ring, targetRoom);
}

export function connectSpecialRoom(ports, specialRoom) {
  let nearestRoom = null;
  let shortestDistance = Infinity;

  for (const room of ports.world.roomList) {
    if (room === specialRoom || room.已连接) continue;
    const distance = Math.abs(specialRoom.x - room.x) + Math.abs(specialRoom.y - room.y);
    if (distance < shortestDistance) {
      shortestDistance = distance;
      nearestRoom = room;
    }
  }

  if (nearestRoom) {
    const path = invoke(ports.rooms.connectRooms, specialRoom, nearestRoom);
    if (path) {
      invoke(ports.rooms.generateCorridor, path);
      specialRoom.已连接 = true;
    } else {
      invoke(ports.notifications.addLog, `无法将特殊房间连接到地牢！房间 ID: ${specialRoom.id}`, '错误');
    }
  } else {
    invoke(ports.notifications.addLog, `没有找到可连接的房间！房间 ID: ${specialRoom.id}`, '错误');
  }
}
