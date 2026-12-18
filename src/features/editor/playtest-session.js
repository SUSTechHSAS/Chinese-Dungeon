export function backupEditorSession(ports) {
  Reflect.apply(ports.effects.getProcessRooms(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getSetBackup(ports.actor), undefined, [
    Reflect.apply(ports.effects.getExportMap(ports.actor), undefined, []),
  ]);
  Reflect.apply(ports.effects.getSetSavedPosition(ports.actor), undefined, [{ ...ports.actor.position }]);
  if (!ports.backup) {
    Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [
      '无法备份地图状态，无法进入游玩模式。',
      '错误',
    ]);
    return false;
  }
  return true;
}

export function clearEditorInventory(ports) {
  ports.actor.inventory.clear();
}

/** Spawn play also mutates the old initial-attributes object before replacing that binding. */
export function resetPlaytestActor(ports, fromSpawn) {
  Object.assign(ports.actor.attributes, ports.settings.玩家属性);
  ports.actor.attributes.最大生命值加成 = ports.settings.初始生命值 - 100;
  if (fromSpawn) ports.actor.initialAttributes.最大生命值加成 = ports.settings.初始生命值 - 100;
  Reflect.apply(ports.effects.getSetInitialAttributes(ports.actor), undefined, [
    { ...ports.actor.attributes },
  ]);
  Reflect.apply(ports.effects.getSetInventoryCapacity(ports.actor), undefined, [ports.settings.初始背包容量]);
  ports.actor.attributes.当前生命值 = ports.settings.初始生命值;
  ports.actor.attributes.当前能量值 = ports.settings.初始能量值;
  ports.stats.totalMovementTurns = 0;
  ports.actor.totalDamageTaken = 0;
  ports.world.当前天气效果 = [...ports.settings.全局天气];
  if (ports.world.当前天气效果.length > 0)
    Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [
      `当前天气: ${ports.world.当前天气效果.join(', ')}`,
      '信息',
      true,
    ]);
}

export function positionPlaytestActor(ports, fromSpawn) {
  if (fromSpawn) {
    ports.actor.position.x = ports.actor.spawnPosition.x;
    ports.actor.position.y = ports.actor.spawnPosition.y;
  }
  ports.actor.attributes.允许移动 = 0;
  if (fromSpawn) {
    // The random loop condition is intentionally recomputed on every iteration.
    for (
      let index = 0;
      index < Math.ceil(Reflect.apply(ports.effects.getRandom(ports.actor), undefined, []) * 10);
      index++
    )
      Reflect.apply(ports.effects.getRandom(ports.actor), undefined, []);
  }
  const roomId = ports.world.房间地图[ports.actor.position.y]?.[ports.actor.position.x];
  if (roomId !== -1 && roomId !== undefined) ports.actor.visitedRooms.add(roomId);
}

/** Patrol startup and player-placed timer discovery belong only to a spawn-based playtest. */
export function activatePlaytestWorld(ports) {
  ports.world.所有怪物.forEach((monster) => {
    if (monster instanceof ports.types.巡逻怪物) monster.初始巡逻();
  });
  for (let y = 0; y < ports.world.地牢大小; y++) {
    for (let x = 0; x < ports.world.地牢大小; x++) {
      const cell = ports.world.地牢[y][x];
      if (cell?.关联物品?.玩家放置) {
        if (!ports.world.所有计时器.some((timer) => timer.唯一标识 === cell.关联物品.唯一标识))
          ports.world.所有计时器.push(cell.关联物品);
      }
    }
  }
}

export function refreshPlaytestWorld(ports, fromSpawn) {
  Reflect.apply(ports.effects.getEquipment(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getInventory(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getCamera(ports.actor), undefined, fromSpawn ? [true] : []);
  if (fromSpawn) {
    Reflect.apply(ports.effects.getLighting(ports.actor), undefined, []);
    Reflect.apply(ports.effects.getFov(ports.actor), undefined, []);
    Reflect.apply(ports.effects.getMinimap(ports.actor), undefined, []);
  }
  Reflect.apply(ports.effects.getVictory(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getPortals(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getRender(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [
    '已进入游玩模式。点击左上角按钮返回。',
    '信息',
  ]);
}

export function restoreEditorSession(ports) {
  ports.gameMode = '地图编辑器';
  if (ports.backup) {
    Reflect.apply(ports.effects.getSetSavedPosition(ports.actor), undefined, [{ ...ports.actor.position }]);
    Reflect.apply(ports.effects.getImportMap(ports.actor), undefined, [ports.backup]);
    if (
      Reflect.apply(ports.effects.getPositionAvailable(ports.actor), undefined, [
        ports.savedPosition.x,
        ports.savedPosition.y,
        false,
      ])
    ) {
      ports.actor.position.x = ports.savedPosition.x;
      ports.actor.position.y = ports.savedPosition.y;
    }
    Reflect.apply(ports.effects.getCamera(ports.actor), undefined, []);
    ports.backup = null;
  }
  ports.temporary = false;
  ports.editor.模式 = '编辑';
}

export function finishEditorReturn(ports) {
  clearEditorInventory(ports);
  Reflect.apply(ports.effects.getFillInventory(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getQuickAccess(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getRender(ports.actor), undefined, []);
}
