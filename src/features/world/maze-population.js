export function generateMazeMonsters(actor, ports, quantity) {
  const mazeSize = 85;
  const offsetX = Math.floor((ports.world.地牢大小 - mazeSize) / 2);
  const offsetY = Math.floor((ports.world.地牢大小 - mazeSize) / 2);
  const candidates = ports.world.怪物池['普通房间'].filter(
    (monster) => monster.最小层 <= 5 && monster.类.name !== '米诺陶' && monster.类.name !== '大魔法师',
  );

  if (candidates.length === 0) return;

  for (let i = 0; i < quantity; i++) {
    for (let attempt = 0; attempt < 50; attempt++) {
      const x = offsetX + Math.floor(ports.random() * mazeSize);
      const y = offsetY + Math.floor(ports.random() * mazeSize);

      if (
        ports.world.地牢[y]?.[x]?.背景类型 === ports.cellTypes.corridor &&
        !ports.world.地牢[y][x].关联物品 &&
        !ports.world.地牢[y][x].关联怪物
      ) {
        const distance = Math.abs(x - actor.position.x) + Math.abs(y - actor.position.y);
        if (distance > 15) {
          const monsterType = candidates[Math.floor(ports.random() * candidates.length)].类;
          const monster = Reflect.construct(monsterType, [{ 强化: ports.random() < 0.3 }]);
          if (Reflect.apply(ports.placement.placeMonsterInCell, undefined, [monster, x, y])) {
            monster.状态 = ports.monsterStates.active;
            monster.绘制血条();
            break;
          }
        }
      }
    }
  }
}

export function placeMazeBoss(actor, ports, grid, passageWidth, offsetX, offsetY) {
  let bossX;
  let bossY;
  let placed = false;
  for (let attempt = 0; attempt < 100 && !placed; attempt++) {
    const gridX = grid.length - Math.floor(ports.random() * 5) - 2;
    const gridY = grid.length - Math.floor(ports.random() * 5) - 2;
    if (gridX > 0 && gridY > 0 && grid[gridY][gridX] === 0) {
      bossX = gridX * passageWidth + offsetX;
      bossY = gridY * passageWidth + offsetY;
      if (Math.abs(bossX - actor.spawnPosition.x) + Math.abs(bossY - actor.spawnPosition.y) > 50) {
        placed = true;
      }
    }
  }
  if (!placed) {
    bossX = (grid.length - 2) * passageWidth + offsetX;
    bossY = (grid.length - 2) * passageWidth + offsetY;
  }

  const boss = Reflect.construct(ports.constructors.minotaur, [{ 强化: true }]);
  Reflect.apply(ports.placement.placeMonsterInCell, undefined, [boss, bossX, bossY]);
  boss.状态 = ports.monsterStates.active;
}

export function populateMazeItems(ports, grid, passageWidth, offsetX, offsetY) {
  const itemCount = 5 + Math.floor(ports.random() * 5);
  const items = Object.values(ports.world.物品池)
    .flat()
    .filter((item) => item.最小层 <= 5 && item.类.name !== '米诺陶' && item.类.name !== '大魔法师');

  for (let i = 0; i < itemCount; i++) {
    for (let attempt = 0; attempt < 50; attempt++) {
      const gridX = Math.floor(ports.random() * (grid.length - 2)) + 1;
      const gridY = Math.floor(ports.random() * (grid.length - 2)) + 1;
      if (grid[gridY][gridX] === 0) {
        const x = gridX * passageWidth + offsetX;
        const y = gridY * passageWidth + offsetY;
        if (Reflect.apply(ports.placement.isPositionAvailable, undefined, [x, y, false])) {
          const itemType = items[Math.floor(ports.random() * items.length)].类;
          if (itemType.name !== '治疗药水') {
            Reflect.apply(ports.placement.placeItemInCell, undefined, [
              Reflect.construct(itemType, [{ 强化: ports.random() < 0.2 }]),
              x,
              y,
            ]);
            break;
          }
        }
      }
    }
  }
}

export function populateMazeHealingPotions(ports, grid, passageWidth, offsetX, offsetY) {
  const potionCount = 4 + Math.floor(ports.random() * 3);
  for (let i = 0; i < potionCount; i++) {
    for (let attempt = 0; attempt < 50; attempt++) {
      const gridX = Math.floor(ports.random() * (grid.length - 2)) + 1;
      const gridY = Math.floor(ports.random() * (grid.length - 2)) + 1;
      if (grid[gridY][gridX] === 0) {
        const x = gridX * passageWidth + offsetX;
        const y = gridY * passageWidth + offsetY;
        if (Reflect.apply(ports.placement.isPositionAvailable, undefined, [x, y, false])) {
          Reflect.apply(ports.placement.placeItemInCell, undefined, [
            Reflect.construct(ports.constructors.healingPotion, [{ 强化: true }]),
            x,
            y,
          ]);
          break;
        }
      }
    }
  }
}
