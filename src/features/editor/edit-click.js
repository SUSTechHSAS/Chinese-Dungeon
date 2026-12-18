function setEditorSpawn(ports, x, y) {
  const roomId = ports.world.房间地图[y]?.[x];
  if (roomId === undefined) {
    Reflect.apply(ports.effects.getNotify(ports.actor), undefined, ['玩家起点必须设置在地牢内！', '错误']);
    return;
  }
  ports.actor.spawnPosition.x = x;
  ports.actor.spawnPosition.y = y;
  Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [`玩家起点已设置为 (${x}, ${y})`, '成功']);
  ports.editor.模式 = ports.previousMode;
  Reflect.apply(ports.effects.getMinimap(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getSaveHistoryAsync(ports.actor), undefined, []);
}

function applyWrenchClick(ports, x, y) {
  const cell = ports.world.地牢[y]?.[x];
  if (cell) {
    const entity = cell.关联怪物 || cell.关联物品;
    if (entity)
      Reflect.apply(ports.effects.getApplyWrench(ports.actor), undefined, [
        entity,
        ports.wrenchRules[ports.wrenchSlot],
      ]);
    else
      Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [
        '这里没有可以修改的物品或怪物。',
        '警告',
      ]);
  }
  Reflect.apply(ports.effects.getSaveHistoryAsync(ports.actor), undefined, []);
}

/** Mode precedence is intentional: teleport/spawn precede the selected editing tool. */
export function clickEditorCell(ports, x, y) {
  Reflect.apply(ports.effects.getCellEffect(ports.actor), undefined, [[{ x, y }], 'FFFFFF', 0]);
  if (ports.editor.模式 === '传送') {
    ports.actor.position.x = x;
    ports.actor.position.y = y;
    Reflect.apply(ports.effects.getUpdateCamera(ports.actor), undefined, []);
    Reflect.apply(ports.effects.getRender(ports.actor), undefined, []);
  } else if (ports.editor.模式 === '设置起点') {
    setEditorSpawn(ports, x, y);
  } else if (ports.editor.当前选中?.名称 === '复制工具') {
    if (ports.clipboard) Reflect.apply(ports.effects.getPasteRegion(ports.actor), undefined, [x, y]);
  } else if (ports.editor.当前选中?.名称 === '扳手') {
    applyWrenchClick(ports, x, y);
  } else if (ports.editor.当前选中?.类型 === '背景' && ports.editor.笔刷模式 === '油漆桶') {
    // The fill contract needs both 绘制类型 and 绘制环境, not the old primitive-only argument.
    Reflect.apply(ports.effects.getFillTerrain(ports.actor), undefined, [x, y, ports.editor.当前选中]);
    Reflect.apply(ports.effects.getSaveHistoryAsync(ports.actor), undefined, []);
  } else if (ports.editor.当前选中?.类型 === '背景' && ports.editor.笔刷模式 === '笔刷') {
    Reflect.apply(ports.effects.getPaintBrush(ports.actor), undefined, [x, y]);
    Reflect.apply(ports.effects.getSaveHistoryAsync(ports.actor), undefined, []);
  } else {
    Reflect.apply(ports.effects.getPlaceSelection(ports.actor), undefined, [x, y]);
  }
}
