function spawnRoomMonsters(ports, floorWeight, rooms) {
  const monsterPool = { 普通房间: [], 上锁房间: [] };
  for (let floor = 0; floor <= ports.world.currentFloor; floor++) {
    if (ports.world.monsterIntroductionPlan.has(floor)) {
      ports.world.monsterIntroductionPlan.get(floor).forEach((definition) => {
        if (!monsterPool.普通房间.some((monster) => monster.类.name === definition.类.name)) {
          monsterPool.普通房间.push(definition);
          monsterPool.上锁房间.push(definition);
        }
      });
    }
  }

  rooms.forEach((room) => {
    if (room.id === 0) return;
    const locked = ports.world.lockedRooms.some((candidate) => candidate.id === room.id);
    const roomType = locked ? '上锁房间' : '普通房间';
    const candidates = monsterPool[roomType].filter(
      (monster) => !(monster.类.prototype instanceof ports.types.patrolMonster),
    );
    if (candidates.length === 0) return;

    const maximum = locked ? ports.data.maximumMonsters + 2 : ports.data.maximumMonsters;
    let count = Math.round(ports.getRandom() * ports.getRandom() * maximum + floorWeight);
    if (room.类型 === '黑暗房间') count = Math.max(2, count);

    for (let index = 0; index < count; index++) {
      const totalWeight = candidates.reduce((sum, monster) => sum + monster.权重, 0);
      let randomValue = ports.getRandom() * totalWeight;
      let selected = null;
      for (const monster of candidates) {
        if (randomValue <= monster.权重) {
          selected = monster;
          break;
        }
        randomValue -= monster.权重;
      }
      const baseLevel = Math.max(1, ports.world.currentFloor);
      const levelOffset = Math.floor(ports.getRandom() * 4) - 1;
      const isElite = ports.getRandom() < 0.1 + ports.world.currentFloor * 0.005;
      let level = Math.max(1, baseLevel + levelOffset);
      let strengthened = locked;
      if (isElite) {
        level += 3;
        strengthened = true;
      }
      if (!ports.game.customSettings.开启怪物等级) level = 1;
      let placed = false;
      for (let attempt = 0; attempt < 10; attempt++) {
        const x = room.x + Math.floor(ports.getRandom() * room.w);
        const y = room.y + Math.floor(ports.getRandom() * room.h);
        if (
          ports.world.dungeon[y][x].背景类型 === ports.data.cellTypes.房间 &&
          !ports.world.dungeon[y][x].关联怪物 &&
          !ports.world.dungeon[y][x].关联物品
        ) {
          const monster = new selected.类({
            x,
            y,
            房间ID: room.id,
            // v1535 marked elites as strengthened and then passed only the locked-room flag.
            强化: strengthened,
            等级: level,
            基础攻击力: 3 + floorWeight,
          });
          if (ports.game.customSettings.开启药水增益怪物) {
            if (
              ports.world.currentFloor > 7 &&
              ports.getRandom() < 0.15 + (ports.world.currentFloor - 7) * 0.1
            ) {
              const potions = [
                { 类型: '一次性治疗', 值: 50 },
                { 类型: '永久隐身' },
                { 类型: '永久速度', 值: 1, 图标: ports.getIcon('飞毛腿') },
                { 类型: '永久抗火', 图标: ports.getIcon('永久抗火') },
                { 类型: '永久力量', 值: 5, 图标: ports.getIcon('永久力量') },
                { 类型: '永久强化', 值: 10 },
                { 类型: '永久抗毒', 图标: ports.getIcon('永久抗毒') },
                { 类型: '永久解冻', 图标: ports.getIcon('永久解冻') },
                { 类型: '自爆', 图标: ports.getIcon('炸弹') },
                { 类型: '周期隐身', 图标: ports.getIcon('隐身') },
                { 类型: '矿工', 图标: ports.getIcon('矿工') },
              ];
              monster.携带药水 = potions[Math.floor(ports.getRandom() * potions.length)];
              if (monster.携带药水.类型 === '自爆') monster.永久增益.push(monster.携带药水);
              if (monster.携带药水.类型 === '周期隐身') monster.永久增益.push(monster.携带药水);
              if (monster.携带药水.类型 === '矿工') monster.永久增益.push(monster.携带药水);
            }
          }

          ports.placeMonster(monster, x, y);
          ports.globals.生成成功 = true;
          break;
        }
      }
    }
  });
}

function spawnPatrolMonsters(ports, cells) {
  if (!ports.game.customSettings.开启巡逻怪物) return;
  let count = Math.floor(cells.length / 50);
  if (ports.world.generationMode === 'maze') count = Math.floor(cells.length / 125);
  if (cells.length === 0 || count === 0) return;
  for (let index = 0; index < count; index++) {
    let placed = false;
    for (let attempt = 0; attempt < 20; attempt++) {
      const cellIndex = Math.floor(ports.getRandom() * cells.length);
      const { x, y } = cells[cellIndex];
      if (!ports.world.dungeon[y][x].关联怪物 && !ports.world.dungeon[y][x].关联物品) {
        const strengthened = ports.getRandom() < 0.1 + ports.world.currentFloor * 0.02;
        const patrolMonster = new ports.types.patrolMonster({
          x,
          y,
          房间ID: -1,
          强化: strengthened,
          随机游走: true,
        });
        ports.placeMonster(patrolMonster, x, y);
        placed = true;
        cells.splice(cellIndex, 1);
        break;
      }
    }
  }
}

export function spawnDungeonMonsters(ports) {
  const floorWeight = Math.floor(ports.world.currentFloor / 3);
  const rooms = ports.world.roomList.filter((room) => room.类型 == '房间' || room.类型 == '黑暗房间');
  spawnRoomMonsters(ports, floorWeight, rooms);

  const corridorCells = [];
  for (let y = 0; y < ports.world.dungeonSize; y++) {
    for (let x = 0; x < ports.world.dungeonSize; x++) {
      if (ports.world.dungeon[y]?.[x]?.背景类型 === ports.data.cellTypes.走廊) corridorCells.push({ x, y });
    }
  }
  spawnPatrolMonsters(ports, corridorCells);
}
