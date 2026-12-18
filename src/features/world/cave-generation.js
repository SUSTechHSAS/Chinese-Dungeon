export async function generateCaveDungeon(ports) {
  ports.world.dungeonSize = ports.game.settings.地牢初始大小 + ports.world.currentFloor * 2;
  ports.world.dungeon = Array(ports.world.dungeonSize)
    .fill()
    .map((_, y) =>
      Array(ports.world.dungeonSize)
        .fill()
        .map((_, x) => new ports.types.cell(x, y)),
    );
  ports.world.roomList = [];
  ports.world.lockedRooms = [];
  ports.world.monsters = [];
  ports.world.doorInstances = new Map();
  ports.world.roomMap = Array(ports.world.dungeonSize)
    .fill()
    .map(() => Array(ports.world.dungeonSize).fill(-1));
  ports.world.visitedRooms = new Set();
  ports.world.timers = [];
  ports.world.currentWeather = [];
  ports.caveRules.initializeMap.call(
    void 0,
    (100 - ports.game.settings.洞穴开阔度) / 100 + 0.05 * ports.random(),
  );
  for (let i = 0; i < 5; i++) ports.caveRules.iterateCellularAutomaton.call(void 0);

  let { 主洞穴, 所有洞穴 } = ports.caveRules.processConnectivity.call(void 0);
  if (!Array.isArray(所有洞穴) || 所有洞穴.length === 0) {
    const recover = ports.effects.recoverInvalidCave;
    if (typeof recover === 'function') {
      await recover();
      return true;
    }
    ports.effects.notify().call(void 0, '未能生成有效的洞穴区域，将退回默认生成器。', '错误');
    ports.effects.resetGame().call(void 0);
    ports.world.generationMode = 'default';
    await ports.effects.generateDungeon().call(void 0);
    return true;
  }
  所有洞穴 = 所有洞穴.flat();
  let scoreMap = ports.caveRules.generateScoreMap.call(void 0, 'entry');
  const { 入口, 出口 } = ports.caveRules.placeEntrances.call(void 0, scoreMap, 所有洞穴);
  ports.actor.spawnPosition.x = 入口.x;
  ports.actor.spawnPosition.y = 入口.y;

  if (ports.world.currentFloor > 0) {
    const upstairs = ports.effects
      .findPlacement()
      .call(void 0, ports.actor.spawnPosition.x, ports.actor.spawnPosition.y);
    if (upstairs) {
      ports.effects
        .placeItemInCell()
        .call(
          void 0,
          ports.caveRules.createStair.call(void 0, '上楼'),
          upstairs.x,
          upstairs.y,
          ports.data.cellTypes.upstairs,
        );
    } else {
      ports.effects
        .placeItemInCell()
        .call(
          void 0,
          ports.caveRules.createStair.call(void 0, '上楼'),
          ports.actor.spawnPosition.x,
          ports.actor.spawnPosition.y,
          ports.data.cellTypes.upstairs,
        );
    }
  }
  ports.effects
    .placeItemInCell()
    .call(
      void 0,
      ports.caveRules.createStair.call(void 0, '下楼'),
      出口.x,
      出口.y,
      ports.data.cellTypes.downstairs,
    );
  ports.caveRules.generateBarricades.call(void 0);

  for (
    let i = 0;
    i < Math.round((10 + ports.world.currentFloor * 2) * Math.pow(ports.world.dungeonSize / 100, 2));
    i++
  ) {
    const x = 所有洞穴[Math.floor(ports.random() * 所有洞穴.length)].x;
    const y = 所有洞穴[Math.floor(ports.random() * 所有洞穴.length)].y;
    if (ports.effects.positionAvailable().call(void 0, x, y, false)) {
      ports.effects
        .placeItemInCell()
        .call(void 0, new ports.types.金币({ 数量: 1 + Math.floor(ports.random() * 10) }), x, y);
    }
  }
  scoreMap = ports.caveRules.generateScoreMap.call(void 0, 'corner', { 已放置点: [入口, 出口] });
  ports.caveRules.placeScoredContent.call(void 0, scoreMap, 所有洞穴, '普通物品');
  scoreMap = ports.caveRules.generateScoreMap.call(void 0, 'entry', { 已放置点: [入口, 出口] });
  ports.caveRules.placeScoredContent.call(void 0, scoreMap, 所有洞穴, '特殊物品');

  scoreMap = ports.caveRules.generateScoreMap.call(void 0, 'monster', { 已放置点: [入口, 出口] });
  ports.caveRules.placeScoredContent.call(void 0, scoreMap, 所有洞穴, '怪物');

  ports.effects.generateEnvironment().call(void 0);
  if (ports.world.currentFloor >= 10) ports.effects.generateWaterMonster().call(void 0);

  scoreMap = ports.caveRules.generateScoreMap.call(void 0, 'trap', {
    已放置点: [入口, 出口, ...ports.world.monsters.map((monster) => ({ x: monster.x, y: monster.y }))],
  });
  ports.caveRules.placeScoredContent.call(void 0, scoreMap, 所有洞穴, '陷阱');

  ports.caveRules.generateRecipeScrolls.call(void 0, ports.world.dungeon, ports.world.currentFloor);

  const fakeRoomForTraps = {
    id: -1,
    x: 0,
    y: 0,
    w: 100 + ports.world.currentFloor * 2,
    h: 100 + ports.world.currentFloor * 2,
    类型: '房间',
  };
  const density = { 无: 0, 稀少: 0.3, 普通: 1, 致命: 2.5 }[ports.game.settings.陷阱密度] ?? 1;
  const trapCount =
    ports.random() < 0.5 * density
      ? Math.ceil(
          ports.random() *
            density *
            (ports.world.currentFloor + 1) *
            2 *
            Math.pow(ports.world.dungeonSize / 100, 2),
        )
      : 0;

  for (let i = 0; i < trapCount; i++) {
    ports.effects.generateGasTrapCluster().call(void 0, fakeRoomForTraps);
  }

  ports.effects.generateWalls().call(void 0);
  ports.effects.updateViewport().call(void 0);
  ports.world.visitedRooms.add(-1);
  ports.effects.updateInterface().call(void 0);
  return true;
}
