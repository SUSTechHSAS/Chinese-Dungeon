export function resetEditorSetup(ports) {
  Reflect.apply(ports.effects.getReset(ports.actor), undefined, []);
  ports.gameMode = '地图编辑器';
  ports.world.地牢生成方式 = 'default';
  ports.tutorialStage = 6;
}

export function initializeEditorGrid(ports) {
  // Keep Array(value), every per-row size read and the selected assignment target intact.
  ports.world.地牢 = Array(ports.world.地牢大小)
    .fill()
    .map((_, y) =>
      Array(ports.world.地牢大小)
        .fill()
        .map((_, x) => new ports.types.单元格(x, y)),
    );
  ports.world.当前层数 = -1;
  Reflect.apply(ports.effects.getSetSpawn(ports.actor), undefined, [
    {
      x: Math.floor(ports.world.地牢大小 / 2),
      y: Math.floor(ports.world.地牢大小 / 2),
    },
  ]);
  ports.actor.position.x = ports.actor.spawnPosition.x;
  ports.actor.position.y = ports.actor.spawnPosition.y;
}

export function initializeEditorServices(ports) {
  Reflect.apply(ports.effects.getInitializeCanvas(ports.actor), undefined, []);
  if (ports.initialized > 0) Reflect.apply(ports.effects.getInitializeEquipment(ports.actor), undefined, []);
  if (ports.initialized > 0) Reflect.apply(ports.effects.getInitializeInventory(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getInitializeToolbar(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getApplyToolbar(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getCatalog(ports.actor), undefined, []);
  ports.actor.inventory.clear();
  Reflect.apply(ports.effects.getFillInventory(ports.actor), undefined, []);
}

/** Setup's fixed explored room has different allocation/topology semantics from drawn rooms. */
export function placeInitialEditorRoom(ports) {
  const size = 10;
  const x = Math.floor(ports.actor.spawnPosition.x - size / 2);
  const y = Math.floor(ports.actor.spawnPosition.y - size / 2);
  const room = { x, y, w: size, h: size, id: 0, 名称: '房间_0', 类型: '房间', 已探索: true, 门: [] };
  ports.world.房间列表.push(room);
  ports.world.房间列表.sort((a, b) => a.id - b.id);
  Reflect.apply(ports.effects.getPlaceRoom(ports.actor), undefined, [room]);
}

export function finishEditorSetup(ports) {
  Reflect.apply(ports.effects.getCamera(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getMonsterPlan(ports.actor), undefined, []);
  placeInitialEditorRoom(ports);
  Reflect.apply(ports.effects.getGenerateWalls(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getMinimap(ports.actor), undefined, []);
  if (ports.initialized > 0) Reflect.apply(ports.effects.getAnimationFrame(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getSaveHistory(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getHistoryButtons(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getNotify(ports.actor), undefined, ['已进入地图编辑器', '信息']);
  Reflect.apply(ports.effects.getTutorial(ports.actor), undefined, []);
}
