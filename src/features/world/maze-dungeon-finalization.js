export async function finalizeMazeDungeon(ports, actor, editorMode = false) {
  for (let y = 1; y < ports.world.dungeonSize - 1; y++) {
    for (let x = 1; x < ports.world.dungeonSize - 1; x++) {
      if (ports.world.roomMap[y][x] >= ports.world.roomList.length + 1) ports.world.roomMap[y][x] = -1;
    }
  }
  ports.rooms.generateWalls.call(void 0);
  ports.world.roomList.forEach(ports.rooms.updateWalls);
  ports.generation.ensureRoomsConnected.call(void 0);
  ports.rooms.generateWalls.call(void 0);

  const firstRoom = ports.world.roomList.find((room) => room.id === 0) || ports.world.roomList[0];
  if (firstRoom) {
    actor.spawnPosition.x = firstRoom.x + Math.floor(firstRoom.w / 2);
    actor.spawnPosition.y = firstRoom.y + Math.floor(firstRoom.h / 2);
    actor.position.x = actor.spawnPosition.x;
    actor.position.y = actor.spawnPosition.y;
    actor.visitedRooms.add(firstRoom.id);
  }

  if (ports.world.roomList.length > 4) {
    ports.rooms.processLockedDoors.call(void 0);
    ports.rooms.generateKeys.call(void 0);
  }
  ports.caves.generateBarricades.call(void 0);
  ports.environment.generateEnvironment.call(void 0);
  if (ports.world.currentFloor >= 10) ports.environment.generateWaterMonster.call(void 0);
  const distanceMap = ports.generation.calculateDistanceMap.call(
    void 0,
    actor.spawnPosition.x,
    actor.spawnPosition.y,
  );
  let farthestDistance = -1;
  let farthestRoom = null;

  const availableRooms = ports.world.roomList.filter(
    (room) =>
      room &&
      (firstRoom ? room.id !== firstRoom.id : true) &&
      room.类型 === '房间' &&
      !ports.world.lockedRooms.some((lockedRoom) => lockedRoom.id === room.id),
  );

  availableRooms.forEach((room) => {
    const centerX = room.x + Math.floor(room.w / 2);
    const centerY = room.y + Math.floor(room.h / 2);
    const distance = distanceMap[centerY]?.[centerX];
    ports.generation.generateTraps.call(void 0, room);
    if (
      !isNaN(distance) &&
      distance !== Infinity &&
      distance > farthestDistance &&
      !ports.world.lockedRooms.some((lockedRoom) => lockedRoom.id === room.id)
    ) {
      farthestDistance = distance;
      farthestRoom = room;
    }
  });

  if (!farthestRoom && availableRooms.length > 0) farthestRoom = availableRooms[availableRooms.length - 1];
  if (farthestRoom) {
    ports.rooms.placeStairs.call(
      void 0,
      farthestRoom,
      ports.render.stairIcons.down,
      ports.cellTypes.downstairs,
    );
  }
  if (ports.world.currentFloor > 0 && firstRoom) {
    ports.rooms.placeStairs.call(void 0, firstRoom, ports.render.stairIcons.up, ports.cellTypes.upstairs);
  }

  if (ports.world.currentFloor === 0 && firstRoom) {
    const startingWeapon = new ports.types.steelLongSword({ 不可破坏: true });
    ports.placement.placeItemInRoom.call(void 0, startingWeapon, firstRoom);
  }

  if (ports.game.settings.redBluePuzzleEnabled) {
    for (let index = 0; index <= ports.world.currentFloor - 5; index++) {
      ports.generation.generateRedBlueSwitchPuzzle.call(
        void 0,
        ports.generation.calculateDistanceMap.call(void 0, actor.spawnPosition.x, actor.spawnPosition.y),
      );
    }
  }
  ports.rooms.generateGold.call(void 0);
  ports.spawning.generateItems.call(void 0);
  ports.spawning.generateMonsters.call(void 0);
  ports.recipes.generateAndPlaceRandomScrolls.call(void 0, ports.world.currentFloor);
  ports.world.allMonsters.forEach((monster) => {
    if (monster instanceof ports.types.patrolMonster) monster.初始巡逻();
  });
  if (ports.game.sokobanTasks.length > 0) {
    ports.loading.showWaiting.call(void 0, '正在构建复杂的推箱子谜题...');
    await Promise.all(ports.game.sokobanTasks);
    ports.loading.hideWaiting.call(void 0);
  }
  ports.canvas.updateInterface.call(void 0);
  ports.camera.updateViewport.call(void 0);
  ports.minimap.draw.call(void 0);
}
