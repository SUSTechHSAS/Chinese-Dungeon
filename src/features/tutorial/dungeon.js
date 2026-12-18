const TUTORIAL_MIN_SIZE = 80;

export function generateTutorialDungeon(actor, ports) {
  const { world, data, types, effects } = ports;
  // The fixed tutorial layout reaches x = 77; v1535 kept a smaller custom 地牢初始大小 and threw
  // writing outside the grid (bugfix audit tutorial-minimum-size).
  if (!(world.size >= TUTORIAL_MIN_SIZE)) world.size = TUTORIAL_MIN_SIZE;
  world.dungeon = Array(world.size)
    .fill()
    .map((_, y) =>
      Array(world.size)
        .fill()
        .map((_, x) => new types.cell(x, y)),
    );
  world.rooms = [];
  world.lockedRooms = [];
  world.monsters = [];
  world.doorInstances = new Map();
  world.roomMap = Array(world.size)
    .fill()
    .map(() => Array(world.size).fill(-1));
  world.visitedRooms = new Set();

  const tutorialRooms = [
    { x: 10, y: 10, w: 7, h: 5, id: 0, 门: [] },
    { x: 20, y: 10, w: 7, h: 5, id: 1, 门: [] },
    { x: 30, y: 10, w: 7, h: 5, id: 2, 门: [] },
    { x: 40, y: 10, w: 7, h: 5, id: 3, 门: [] },
    { x: 50, y: 10, w: 7, h: 5, id: 4, 门: [] },
    { x: 60, y: 10, w: 7, h: 5, id: 5, 门: [] },
    { x: 70, y: 10, w: 7, h: 5, id: 6, 门: [] },
  ];

  for (const room of tutorialRooms) {
    world.rooms.push(room);
    Reflect.apply(effects.getPlaceRoom(), void 0, [room]);
  }
  world.rooms.sort((a, b) => a.id - b.id);

  for (let i = 0; i < world.rooms.length - 1; i++) {
    const path = Reflect.apply(effects.getConnectRooms(), void 0, [world.rooms[i], world.rooms[i + 1]]);
    if (path) Reflect.apply(effects.getGenerateCorridor(), void 0, [path]);
  }
  Reflect.apply(effects.getGenerateWalls(), void 0, []);

  const colorIndex = 3 % data.colors.length;
  world.rooms[3].门.forEach((door) => {
    const cell = world.dungeon[door.y][door.x];
    world.doorInstances.get(cell.标识).类型 = '上锁的门';
    if (cell.背景类型 === data.cellTypes.门) {
      cell.背景类型 = data.cellTypes.上锁的门;
      cell.钥匙ID = world.rooms[3].id;
      cell.颜色索引 = colorIndex;
    }
  });
  world.lockedRooms.push({ ...world.rooms[3], 颜色索引: colorIndex });

  const firstRoom = world.rooms[0];
  actor.spawnPosition.x = firstRoom.x + Math.floor(firstRoom.w / 2);
  actor.spawnPosition.y = firstRoom.y + Math.floor(firstRoom.h / 2);
  actor.position.x = actor.spawnPosition.x;
  actor.position.y = actor.spawnPosition.y;
  world.visitedRooms.add(firstRoom.id);

  Reflect.apply(effects.getPlaceItemInRoom(), void 0, [
    new types.steelSword({ 不可破坏: true }),
    world.rooms[1],
  ]);
  Reflect.apply(effects.getPlaceMonsterAt(), void 0, [
    new types.monster({
      掉落概率: 1,
      基础攻击力: 1,
      基础生命值: 15,
      掉落物: new types.key({
        对应门ID: world.lockedRooms[0].id,
        颜色索引: world.lockedRooms[0].颜色索引,
        地牢层数: -1,
      }),
    }),
    world.rooms[2].x + 3,
    world.rooms[2].y + 2,
  ]);
  Reflect.apply(effects.getPlaceMonsterAt(), void 0, [
    new types.monster({
      基础攻击力: 1,
      基础生命值: 15,
      强化: true,
      掉落物: new types.gold({ 数量: 64 }),
    }),
    world.rooms[3].x + 3,
    world.rooms[3].y + 2,
  ]);
  Reflect.apply(effects.getPlaceItemInRoom(), void 0, [
    new types.cleanseScroll({ 已解锁: false, 强化: true }),
    world.rooms[3],
  ]);
  Reflect.apply(effects.getPlaceItemInRoom(), void 0, [new types.ragePotion({ 强化: true }), world.rooms[3]]);
  Reflect.apply(effects.getPlaceMonsterAt(), void 0, [
    new types.frozenMonster({
      基础攻击力: 3,
      基础生命值: 45,
      掉落物: new types.iceShield({}),
      掉落概率: 1,
    }),
    world.rooms[4].x + 2,
    world.rooms[4].y + 2,
  ]);
  Reflect.apply(effects.getPlaceItemInRoom(), void 0, [new types.merchant({}), world.rooms[5]]);
  Reflect.apply(effects.getPlaceItemInRoom(), void 0, [new types.altar({}), world.rooms[5]]);
  Reflect.apply(effects.getPlaceItemInRoom(), void 0, [new types.pet({}), world.rooms[5]]);

  Reflect.apply(effects.getPlaceStairs(), void 0, [
    world.rooms[world.rooms.length - 1],
    data.downStairsIcon,
    data.cellTypes.楼梯下楼,
  ]);
  world.rooms.forEach((room) => Reflect.apply(effects.getUpdateRoomWalls(), void 0, [room]));
  Reflect.apply(effects.getUpdateViewport(), void 0, []);
  Reflect.apply(effects.getDraw(), void 0, []);
}
