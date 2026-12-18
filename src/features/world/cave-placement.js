export function generateCaveScoreMap(ports, criteria, options = {}) {
  // Grid, size and types read once per map, not per neighbour (bugfix audit cave-generation-speed).
  const size = ports.world.dungeonSize;
  const dungeon = ports.world.dungeon;
  const wall = ports.data.cellTypes.wall;
  const lava = ports.data.environmentTypes.lava;
  const scoreMap = Array(size)
    .fill()
    .map(() => Array(size).fill(0));
  const { 已放置点 = [] } = options;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (dungeon[y][x].背景类型 === wall) continue;

      let score = 0;
      if (criteria === 'entry') {
        const radius = 4;
        for (let dy = -radius; dy <= radius; dy++) {
          for (let dx = -radius; dx <= radius; dx++) {
            if (dungeon[y + dy]?.[x + dx]?.背景类型 === wall) score++;
          }
        }
      } else if (criteria === 'corner') {
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if ((dx === 0 && dy === 0) || dungeon[y + dy]?.[x + dx].环境 === lava) continue;
            if (dungeon[y + dy]?.[x + dx]?.背景类型 === wall) score++;
          }
        }
      } else if (criteria === 'monster') {
        score = 10;
        let openSpace = 0;
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            if (dungeon[y + dy]?.[x + dx]?.背景类型 !== wall) {
              openSpace++;
            }
          }
        }
        score += openSpace;
      } else if (criteria === 'trap') {
        let wallCount = 0;
        let floorCount = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dungeon[y + dy]?.[x + dx]?.背景类型 === wall) wallCount++;
            else floorCount++;
          }
        }
        if (wallCount > 2 && wallCount < 7) score = 20;
      }
      scoreMap[y][x] = score;
    }
  }

  已放置点.forEach((point) => {
    for (let dy = -5; dy <= 5; dy++) {
      for (let dx = -5; dx <= 5; dx++) {
        if (scoreMap[point.y + dy]?.[point.x + dx]) scoreMap[point.y + dy][point.x + dx] = 0;
      }
    }
  });
  return scoreMap;
}

export function placeCaveEntrances(ports, scoreMap, usableArea) {
  const findHighestScore = (map) => {
    let highestScore = -1;
    let candidates = [];
    usableArea.forEach((point) => {
      const score = map[point.y][point.x];
      if (score > highestScore) {
        highestScore = score;
        candidates = [point];
      } else if (score === highestScore) {
        candidates.push(point);
      }
    });
    return candidates[Math.floor(ports.random() * candidates.length)];
  };

  const 入口 = findHighestScore(scoreMap);
  for (let dy = -10; dy <= 10; dy++) {
    for (let dx = -10; dx <= 10; dx++) {
      if (scoreMap[入口.y + dy]?.[入口.x + dx]) scoreMap[入口.y + dy][入口.x + dx] = 0;
    }
  }

  let highestScore = -1;
  let exitCandidates = [];
  usableArea.forEach((point) => {
    const score = scoreMap[point.y][point.x];
    if (score > highestScore) {
      highestScore = score;
      exitCandidates = [point];
    } else if (score === highestScore) {
      exitCandidates.push(point);
    }
  });

  let 出口 = null;
  let maximumDistance = -1;
  exitCandidates.forEach((point) => {
    const distance = Math.pow(point.x - 入口.x, 2) + Math.pow(point.y - 入口.y, 2);
    if (distance > maximumDistance) {
      maximumDistance = distance;
      出口 = point;
    }
  });

  return { 入口, 出口: 出口 || exitCandidates[0] };
}

function clearPlacementScores(scoreMap, point, radius) {
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (scoreMap[point.y + dy]?.[point.x + dx]) scoreMap[point.y + dy][point.x + dx] = 0;
    }
  }
}

export function placeCaveScoredContent(ports, scoreMap, usableArea, type) {
  const currentMonsterPool = [];
  for (let i = 0; i <= ports.world.currentFloor; i++) {
    if (ports.world.monsterPlan.has(i)) {
      ports.world.monsterPlan.get(i).forEach((definition) => {
        if (!currentMonsterPool.some((monster) => monster.类.name === definition.类.name)) {
          currentMonsterPool.push(definition);
        }
      });
    }
  }

  const currentItemPool = Object.values(ports.world.itemPool)
    .flat()
    .filter((item) => ports.world.currentFloor >= item.最小层);

  let candidates = [];
  let placementCount = 0;

  if (type === '特殊物品') {
    const specialItems = [
      ports.types.物品祭坛,
      ports.types.耐久祭坛,
      ports.types.背包扩容祭坛,
      ports.types.神龛,
      ports.types.洗身砚,
      ports.types.神秘商人,
      ports.types.探险家,
    ];
    candidates = specialItems.map((cls) => ({ 类: cls }));
    placementCount = 3 + Math.floor(ports.world.currentFloor / 3);
  } else if (type === '怪物') {
    candidates = currentMonsterPool.filter(
      (monster) => monster.类.name !== '大魔法师' && monster.类.name !== '米诺陶',
    );
    if (ports.game.settings.开启巡逻怪物) {
      candidates.push({ 类: ports.types.巡逻怪物, 权重: 8 });
    }
    placementCount = Math.round(
      20 + ports.world.currentFloor * 3 * Math.pow(ports.world.dungeonSize / 100, 2),
    );
  } else if (type === '陷阱') {
    const traps = [
      ports.types.隐形落石陷阱,
      ports.types.隐形地刺陷阱,
      ports.types.召唤怪物陷阱,
      ports.types.隐形失明陷阱,
      ports.types.烈焰触发陷阱,
      ports.types.隐形虫洞陷阱,
    ];
    candidates = traps.filter((cls) => cls !== null).map((cls) => ({ 类: cls }));
    placementCount = Math.round(10 + ports.world.currentFloor * Math.pow(ports.world.dungeonSize / 100, 2));
  } else if (type === '普通物品') {
    candidates = currentItemPool.filter((item) => {
      const temp = new item.类({});
      return temp.是否正常物品 && temp.类型 !== '工具' && temp.类型 !== 'NPC' && temp.类型 !== '祭坛';
    });
    placementCount = Math.round(
      10 +
        Math.floor((ports.world.currentFloor / 2) * Math.pow(ports.world.dungeonSize / 100, 2)) *
          ports.game.settings.物品掉落率,
    );
  } else {
    return;
  }

  if (candidates.length === 0) return;

  for (let i = 0; i < placementCount; i++) {
    let highestScore = -1;
    let points = [];
    usableArea.forEach((point) => {
      const score = scoreMap[point.y][point.x];
      if (score > highestScore) {
        highestScore = score;
        points = [point];
      } else if (score === highestScore) {
        points.push(point);
      }
    });

    if (points.length === 0) break;

    const placement = points[Math.floor(ports.random() * points.length)];
    const selected = candidates[Math.floor(ports.random() * candidates.length)];
    const enhanced = ports.random() < 0.1 + ports.world.currentFloor * 0.03;
    let placed = false;

    if (type === '怪物') {
      const baseLevel = Math.max(1, ports.world.currentFloor);
      const levelVariation = Math.floor(ports.random() * 4) - 1;
      const elite = ports.random() < 0.1 + ports.world.currentFloor * 0.005;
      let level = Math.max(1, baseLevel + levelVariation);
      let isEnhanced = enhanced;

      if (elite) {
        level += 3;
        isEnhanced = true;
      }
      if (!ports.game.settings.开启怪物等级) level = 1;

      const monster = new selected.类({
        强化: isEnhanced,
        随机游走: selected.类 === ports.types.巡逻怪物,
        等级: level,
        x: placement.x,
        y: placement.y,
      });
      if (ports.game.settings.开启药水增益怪物) {
        if (ports.world.currentFloor > 7 && ports.random() < 0.15 + (ports.world.currentFloor - 7) * 0.1) {
          const potions = [
            { 类型: '一次性治疗', 值: 50 },
            { 类型: '永久隐身' },
            { 类型: '永久速度', 值: 1, 图标: ports.render.icons.飞毛腿 },
            { 类型: '永久抗火', 图标: ports.render.icons.永久抗火 },
            { 类型: '永久力量', 值: 5, 图标: ports.render.icons.永久力量 },
            { 类型: '永久强化', 值: 10 },
            { 类型: '永久抗毒', 图标: ports.render.icons.永久抗毒 },
            { 类型: '永久解冻', 图标: ports.render.icons.永久解冻 },
            { 类型: '自爆', 图标: ports.render.icons.炸弹 },
            { 类型: '周期隐身', 图标: ports.render.icons.隐身 },
            { 类型: '矿工', 图标: ports.render.icons.矿工 },
          ];
          monster.携带药水 = potions[Math.floor(ports.random() * potions.length)];
          if (monster.携带药水.类型 === '自爆') monster.永久增益.push(monster.携带药水);
          if (monster.携带药水.类型 === '周期隐身') monster.永久增益.push(monster.携带药水);
          if (monster.携带药水.类型 === '矿工') monster.永久增益.push(monster.携带药水);
        }
      }
      placed = ports.effects.placeMonster().call(void 0, monster, placement.x, placement.y);
      if (placed) monster.状态 = ports.data.activeMonsterState;
    } else {
      const instance = new selected.类({
        强化: enhanced,
        随机游走: selected.类 === ports.types.巡逻怪物,
        x: placement.x,
        y: placement.y,
      });
      placed = ports.effects.placeItem().call(void 0, instance, placement.x, placement.y);
    }

    if (placed) clearPlacementScores(scoreMap, placement, type === '特殊物品' || type === '陷阱' ? 8 : 4);
  }
}
