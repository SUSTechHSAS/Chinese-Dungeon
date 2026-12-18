export async function generateMazeDungeon(ports, editorMode = false) {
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
  ports.world.roomList = [];
  ports.world.lockedRooms = [];
  ports.world.monsters = [];
  ports.world.timers = [];
  ports.world.visitedRooms = new Set();
  ports.world.doorInstances = new Map();
  let currentRegion = 0;

  currentRegion = ports.generation.placeRoomGroups.call(void 0, currentRegion, editorMode);
  currentRegion = ports.generation.fillMaze.call(void 0, currentRegion);
  ports.generation.connectAllRegions.call(void 0);
  ports.generation.removeDeadEnds.call(void 0);
  await ports.generation.finalizeDungeon.call(void 0, editorMode);
}
