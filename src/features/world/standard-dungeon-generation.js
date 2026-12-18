function chooseRoomSize(ports) {
  return (
    ports.roomSizeRange[0] +
    2 * Math.floor((ports.random() * (ports.roomSizeRange[1] - ports.roomSizeRange[0])) / 2)
  );
}

function createInitialRoom(ports) {
  const width = chooseRoomSize(ports);
  const height = chooseRoomSize(ports);
  const x = Math.floor(ports.world.dungeonSize / 2 - width / 2);
  const y = Math.floor(ports.world.dungeonSize / 2 - height / 2);
  const room = { x, y, w: width, h: height, id: 0, 名称: '房间_0', 门: [] };
  ports.world.roomList.push(room);
  ports.rooms.placeRoom.call(void 0, room);
  return room;
}

function placeRooms(ports, connectedPairs) {
  let backtracking = false;
  for (let index = 1; index < ports.world.maxRooms + ports.world.currentFloor; index++) {
    let placed = false;
    let attempts = 0;
    while (!placed && attempts < 300) {
      attempts++;
      let previous = ports.world.roomList[index - 1];
      if (!previous) break;
      if (backtracking) {
        previous =
          ports.world.roomList[
            index - Math.floor((Math.max(0, attempts - 10) / 40) * (ports.world.roomList.length - 2)) - 2
          ];
        if (!previous) break;
      }
      const width = chooseRoomSize(ports);
      const height = chooseRoomSize(ports);
      const direction = Math.floor(ports.random() * 4);
      const extension = Math.floor(ports.random() * Math.max(0, attempts - 10)) + ports.roomSizeRange[1] + 2;
      let x;
      let y;
      switch (direction) {
        case 0:
          x = previous.x + Math.floor((previous.w - width) / 2);
          y = previous.y - height - extension;
          break;
        case 1:
          x = previous.x + previous.w + extension;
          y = previous.y + Math.floor((previous.h - height) / 2);
          break;
        case 2:
          x = previous.x + Math.floor((previous.w - width) / 2);
          y = previous.y + previous.h + extension;
          break;
        default:
          x = previous.x - width - extension;
          y = previous.y + Math.floor((previous.h - height) / 2);
          break;
      }
      x = Math.max(5, Math.min(x, ports.world.dungeonSize - width - 5));
      y = Math.max(5, Math.min(y, ports.world.dungeonSize - height - 5));
      if (!ports.rooms.isRegionAvailable.call(void 0, x, y, width, height)) continue;

      let type = '房间';
      if (ports.world.roomList.length > 2 && ports.random() < 0.12) type = '挑战房间';
      else if (ports.world.roomList.length > 2 && ports.random() < 0.15) type = '单向房间';
      else if (ports.world.roomList.length > 2 && ports.random() < 0.1) type = '黑暗房间';
      const room = {
        x,
        y,
        w: width,
        h: height,
        id: index,
        名称: `房间_${index}`,
        门: [],
        类型: type,
        已连接: true,
      };
      if (type === '挑战房间') {
        room.挑战状态 = {
          进行中: false,
          已完成: false,
          当前波次: 0,
          总波次:
            4 +
            Math.round(ports.random() * Math.floor(ports.world.currentFloor / 2)) +
            (ports.actor.attributes.挑战波数增加 || 0),
          波次最大回合数: 30 + ports.world.currentFloor * 3,
          波次当前回合数: 0,
          波次内怪物: [],
          原始门数据: [],
          挑战怪物层级: ports.world.currentFloor,
        };
      }
      ports.world.roomList.push(room);
      ports.rooms.placeRoom.call(void 0, room);
      const pairId = [ports.world.roomList[index - 1].id, room.id].sort().join('-');
      if (!connectedPairs.has(pairId)) {
        const path = ports.rooms.connectRooms.call(void 0, ports.world.roomList[index - 1], room);
        if (path) {
          ports.rooms.generateCorridor.call(void 0, path);
          connectedPairs.add(pairId);
        }
      }
      placed = true;
    }
    backtracking = false;
    if (!placed) {
      ports.console.log(`第${index}个房间多次尝试后仍然放置失败`);
      backtracking = true;
    }
  }
}

function finishStandardDungeon(ports, editorMode, connectedPairs) {
  ports.rooms.addExtraCorridors.call(
    void 0,
    ports.world.roomList,
    5 + ports.world.currentFloor,
    connectedPairs,
  );
  let specialGenerated = false;
  if (ports.random() < 0.5) {
    ports.game.sokobanTasks = [];
    ports.rooms.generateSpecialRooms.call(void 0, editorMode);
    specialGenerated = true;
  }
  ports.rooms.generateWalls.call(void 0);
  const firstRoom = ports.world.roomList[0];
  ports.world.roomList[1].类型 = '房间';
  ports.actor.spawnPosition.x = firstRoom.x + Math.floor(firstRoom.w / 2);
  ports.actor.spawnPosition.y = firstRoom.y + Math.floor(firstRoom.h / 2);
  ports.actor.position.x = ports.actor.spawnPosition.x;
  ports.actor.position.y = ports.actor.spawnPosition.y;
  if (ports.world.roomList.length > 4) {
    ports.rooms.processLockedDoors.call(void 0);
    ports.rooms.generateKeys.call(void 0);
  }
  ports.caves.generateBarricades.call(void 0);
  if (specialGenerated) ports.rooms.generateTreasureRing.call(void 0);
  ports.rooms.generateGold.call(void 0);
  ports.spawning.generateItems.call(void 0);
  if (
    ports.world.currentFloor >= 7 &&
    ports.world.currentFloor % 5 !== 0 &&
    ports.game.redBluePuzzleEnabled
  ) {
    for (let index = 0; index <= ports.world.currentFloor - 5; index++)
      ports.generation.generateRedBlueSwitchPuzzle.call(
        void 0,
        ports.generation.calculateDistanceMap.call(
          void 0,
          ports.actor.spawnPosition.x,
          ports.actor.spawnPosition.y,
        ),
      );
  }
  ports.spawning.generateMonsters.call(void 0);
  ports.recipes.generateRandomScrolls.call(void 0, ports.world.currentFloor);
  if (ports.world.currentFloor === 0) {
    const startingWeapon = new ports.types.steelLongSword({ 不可破坏: true });
    ports.placement.placeItemInRoom.call(void 0, startingWeapon, firstRoom);
  }
  ports.camera.updateViewport.call(void 0);
  ports.actor.visitedRooms.add(firstRoom.id);
  ports.world.roomList.forEach((room) => ports.rooms.updateRoomWalls.call(void 0, room));
  const distanceMap = ports.generation.calculateDistanceMap.call(
    void 0,
    ports.actor.spawnPosition.x,
    ports.actor.spawnPosition.y,
  );
  ports.environment.generateEnvironment.call(void 0);
  if (ports.world.currentFloor >= 10) ports.environment.generateWaterMonster.call(void 0);
  let farthestDistance = -1;
  let farthestRoom = null;
  const availableRooms = ports.world.roomList.filter((room) => room.id !== 0 && room.类型 === '房间');
  availableRooms.forEach((room) => {
    const centerX = room.x + Math.floor(room.w / 2);
    const centerY = room.y + Math.floor(room.h / 2);
    const distance = distanceMap[centerY]?.[centerX];
    ports.generation.generateTraps.call(void 0, room);
    if (
      distance !== undefined &&
      distance !== Infinity &&
      distance > farthestDistance &&
      !ports.world.lockedRooms.some((lockedRoom) => lockedRoom.id === room.id)
    ) {
      farthestDistance = distance;
      farthestRoom = room;
    }
  });
  if (!farthestRoom) {
    farthestRoom = availableRooms[Math.floor(ports.random() * availableRooms.length)];
    ports.console.warn('未能通过距离找到最远房间放置楼梯，已随机选择。');
  }
  ports.rooms.placeStairs.call(
    void 0,
    farthestRoom,
    ports.render.stairIcons.down,
    ports.cellTypes.downstairs,
  );
  if (ports.world.currentFloor > 0)
    ports.rooms.placeStairs.call(void 0, firstRoom, ports.render.stairIcons.up, ports.cellTypes.upstairs);
  ports.world.monsters.forEach((monster) => {
    if (monster instanceof ports.types.patrolMonster) monster.初始巡逻();
  });
  if (ports.game.sokobanTasks.length > 0) {
    ports.loading.showWaiting.call(void 0, '正在构建复杂的推箱子谜题...');
    return Promise.all(ports.game.sokobanTasks).then(() => {
      ports.loading.hideWaiting.call(void 0);
      ports.canvas.updateInterface.call(void 0);
    });
  }
  ports.canvas.updateInterface.call(void 0);
}

export async function generateStandardDungeon(ports, editorMode = false) {
  if (ports.world.generationMode === 'cave') return ports.caves.generateDungeon.call(void 0);
  if (ports.world.generationMode === 'maze')
    return ports.generation.generateMazeDungeon.call(void 0, editorMode);
  ports.world.dungeonSize = ports.settings.initialDungeonSize + ports.world.currentFloor * 2;
  ports.world.maxRooms = ports.settings.initialRoomCount;
  ports.world.dungeon = Array(ports.world.dungeonSize)
    .fill()
    .map((_, y) =>
      Array(ports.world.dungeonSize)
        .fill()
        .map((_, x) => new ports.types.cell(x, y)),
    );
  ports.world.roomMap = Array(ports.world.dungeonSize)
    .fill()
    .map(() => Array(ports.world.dungeonSize).fill(-1));
  const connectedPairs = new Set();
  createInitialRoom(ports);
  placeRooms(ports, connectedPairs);
  await finishStandardDungeon(ports, editorMode, connectedPairs);
}
