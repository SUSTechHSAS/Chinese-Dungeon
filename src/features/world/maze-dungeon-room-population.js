export function generateMazeJarRoomContents(ports, room) {
  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      if ((x + y) % 2 === 0) {
        const empty = ports.random() < 0.3;
        const place = ports.placement.placeItemInCell;
        const item = empty
          ? Reflect.construct(ports.constructors.emptyJar, [{}])
          : Reflect.construct(ports.constructors.jar, [{}]);
        Reflect.apply(place, undefined, [item, x, y]);
      }
    }
  }
}

export function generateMazePlantRoomContents(ports, room) {
  Reflect.apply(ports.placement.placeItemInRoom, undefined, [
    Reflect.construct(ports.constructors.spring, [{}]),
    room,
  ]);

  const seedPool = [
    { 类: ports.constructors.thornSeed, 权重: 35 },
    { 类: ports.constructors.guardianSeed, 权重: 30 },
    { 类: ports.constructors.rangedSeed, 权重: 25 },
    { 类: ports.constructors.energySeed, 权重: 10 },
  ];

  for (let i = 0; i < 6; i++) {
    const selected = Reflect.apply(ports.spawning.chooseWeighted, undefined, [
      seedPool.map((seed) => ({ 值: seed, 权重: seed.权重 })),
    ]);
    if (selected) {
      const quantity = 2 + Math.floor(ports.random() * 2);
      const seed = Reflect.construct(selected.类, [{ 数量: quantity }]);
      const place = ports.placement.placeItemInRoom;
      Reflect.apply(place, undefined, [seed, room]);
    }
  }
}

export function generateMazePotionRoomContents(ports, room) {
  const potionPool = ports.world.itemPools['药水'];
  const potionCount = 3 + Math.floor(ports.random() * 3);

  for (let i = 0; i < potionCount; i++) {
    const selected = potionPool[Math.floor(ports.random() * potionPool.length)];
    if (selected) {
      const potion = Reflect.construct(selected.类, [{ 强化: ports.random() < 0.3 }]);
      const place = ports.placement.placeItemInRoom;
      Reflect.apply(place, undefined, [potion, room]);
    }
  }

  const monsterCount = 3 + Math.floor(ports.random() * 3);
  for (let i = 0; i < monsterCount; i++) {
    Reflect.apply(ports.placement.placeMonsterInRoom, undefined, [
      Reflect.construct(ports.constructors.disguisedMonster, [{ 伪装成: '药水' }]),
      room,
    ]);
  }
}

export function generateMazeLibraryRoomContents(ports, room) {
  const shelfCount = Math.floor(room.w * room.h * (0.15 + ports.random() * 0.2));
  for (let i = 0; i < shelfCount; i++) {
    Reflect.apply(ports.placement.placeItemInRoom, undefined, [
      Reflect.construct(ports.constructors.bookshelf, [{ 有内容: ports.random() < 0.2 }]),
      room,
    ]);
  }
  const monsterCount = Math.floor(room.w * room.h * (0.1 + ports.random() * 0.2));
  for (let i = 0; i < monsterCount; i++) {
    Reflect.apply(ports.placement.placeMonsterInRoom, undefined, [
      Reflect.construct(ports.constructors.disguisedMonster, [{ 伪装成: '书架' }]),
      room,
    ]);
  }
}
