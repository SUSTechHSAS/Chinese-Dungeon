function call(ports, selector, ...args) {
  return Reflect.apply(ports.effects[selector](), undefined, args);
}
function construct(ports, selector, Type, configuration) {
  return ports.effects[selector] ? call(ports, selector, Type, configuration) : new Type(configuration);
}

export function startSurvivalStoneChallenge(stone, ports) {
  if (ports.game.survivalActive) return;

  const roomId = ports.world.roomMap[stone.y]?.[stone.x];
  if (roomId === -1 || roomId === undefined) {
    call(ports, 'getNotify', '石碑未在有效房间内，无法开始挑战。', '错误');
    return;
  }
  const room = ports.world.rooms.find((item) => item.id == roomId);
  if (!room) {
    call(ports, 'getNotify', '石碑未在有效房间内，无法开始挑战。', '错误');
    return;
  }

  ports.game.survivalActive = true;
  ports.game.survivalBackups = [];
  stone.自定义数据.set('已激活', true);
  stone.自定义数据.set('当前波数', 0);
  room.isSurvivalChallenge = true;
  room.survivalWave = 0;

  const radius = 25;
  const centerX = stone.x;
  const centerY = stone.y;

  for (let y = centerY - radius; y <= centerY + radius; y++) {
    for (let x = centerX - radius; x <= centerX + radius; x++) {
      if (x < 0 || x >= ports.world.dungeonSize || y < 0 || y >= ports.world.dungeonSize) continue;

      const distance = Math.sqrt(Math.pow(x - centerX, 2) + Math.pow(y - centerY, 2));
      if (Math.abs(distance - radius) < 1) {
        const cell = ports.world.dungeon[y][x];
        ports.game.survivalBackups.push({
          x,
          y,
          类型: cell.类型,
          背景类型: cell.背景类型,
          墙壁: { ...cell.墙壁 },
          关联物品: cell.关联物品,
          关联怪物: cell.关联怪物,
          颜色索引: cell.颜色索引,
          标识: cell.标识,
        });

        cell.类型 = ports.data.cellTypes.墙壁;
        cell.背景类型 = ports.data.cellTypes.墙壁;
        cell.关联物品 = null;
        cell.关联怪物 = null;
      }
    }
  }

  if (ports.effects.getReserveCompoundFootprints) call(ports, 'getReserveCompoundFootprints');
  call(ports, 'getGenerateWalls');
  call(ports, 'getRender');
  call(ports, 'getNotify', '挑战结界已升起！', '警告', true);
  if (ports.effects.getAdvanceSurvivalStone) call(ports, 'getAdvanceSurvivalStone', stone, room);
  else stone.刷新生存挑战下一波(room);
}

export function restoreSurvivalChallengeArea(ports) {
  if (ports.game.survivalBackups.length === 0) return;

  ports.game.survivalBackups.forEach((backup) => {
    const { x, y, 类型, 背景类型, 墙壁, 关联物品, 关联怪物, 颜色索引, 标识 } = backup;
    const cell = ports.world.dungeon[y]?.[x];
    if (cell) {
      cell.类型 = 类型;
      cell.背景类型 = 背景类型;
      cell.墙壁 = 墙壁;
      cell.关联物品 = 关联物品;
      cell.关联怪物 = 关联怪物;
      cell.颜色索引 = 颜色索引;
      cell.标识 = 标识;
    }
  });

  if (ports.effects.getRestoreCompoundFootprints) call(ports, 'getRestoreCompoundFootprints');
  ports.game.survivalBackups = [];
  call(ports, 'getGenerateWalls');
  call(ports, 'getRender');
  call(ports, 'getNotify', '随着你的倒下，挑战结界消失了...', '信息');
}

export function advanceSurvivalStoneWave(stone, room, ports) {
  if (!stone.自定义数据.get('已激活')) return;

  stone.自定义数据.set('当前波数', stone.自定义数据.get('当前波数') + 1);
  room.survivalWave = stone.自定义数据.get('当前波数');

  const wave = stone.自定义数据.get('当前波数');
  call(ports, 'getNotify', `第 ${wave} 波开始！`, '警告');

  const monsterCount = Math.min(8, 1 + Math.floor(wave / 2));
  const enhancedChance = Math.min(0.8, 0.1 + wave * 0.05);

  const monsterPool = [];
  const level = ports.world.currentFloor === -1 ? 999 : ports.world.currentFloor;
  for (let i = 0; i <= level; i++) {
    if (ports.world.monsterPlan.has(i)) {
      ports.world.monsterPlan.get(i).forEach((definition) => {
        if (!monsterPool.some((entry) => entry.类.name === definition.类.name)) monsterPool.push(definition);
      });
    }
  }
  const candidates = monsterPool.filter(
    (definition) => definition.类.name !== '蜈蚣怪物' && definition.类.name !== '巨人怪物',
  );

  if (candidates.length === 0) return;

  for (let i = 0; i < monsterCount; i++) {
    const definition = candidates[Math.floor(call(ports, 'getRandom') * candidates.length)];
    const MonsterClass = definition.类;
    const monster = construct(ports, 'getConstructMonster', MonsterClass, {
      强化: call(ports, 'getRandom') < enhancedChance,
      状态: ports.data.activeMonsterState,
    });
    call(ports, 'getPlaceMonsterInRoom', monster, room);
  }
}

export function awardSurvivalStoneRewards(stone, wave, ports) {
  const room = ports.world.rooms.find((item) => item.id == ports.world.roomMap[stone.y][stone.x]);
  if (!room) return;

  const customRewards = stone.自定义数据.get('自定义奖励');
  if (customRewards && customRewards.length > 0) {
    customRewards.forEach((reward) => {
      const RewardClass = ports.globalObjects[reward.类名];
      if (RewardClass) {
        const item = construct(ports, 'getConstructItem', RewardClass, reward.配置 || {});
        call(ports, 'getPlaceItemInRoom', item, room, ports.data.cellTypes.物品, false, true);
      }
    });
    call(ports, 'getNotify', `挑战结束！你坚持了 ${wave} 波，获得了预设的奖励！`, '成功');
  } else {
    const rewardLevel = Math.floor(wave / 5);
    const rewardCount = 1 + rewardLevel;

    for (let i = 0; i < rewardCount; i++) {
      const quality = Math.min(5, 2 + rewardLevel);
      const availableItems = Object.values(ports.world.itemPool)
        .flat()
        .filter(
          (item) =>
            item.品质 >= quality - 1 &&
            item.品质 <= quality &&
            construct(ports, 'getConstructItem', item.类, {}).是否正常物品,
        );
      if (availableItems.length > 0) {
        const definition = availableItems[Math.floor(call(ports, 'getRandom') * availableItems.length)];
        const item = construct(ports, 'getConstructItem', definition.类, { 强化: true, 已解锁: true });
        call(ports, 'getPlaceItemInRoom', item, room, ports.data.cellTypes.物品, false, true);
      }
    }
    call(ports, 'getNotify', `挑战结束！你坚持了 ${wave} 波，获得了随机奖励！`, '成功');
  }
}
