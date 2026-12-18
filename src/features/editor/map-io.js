/** Editor map preparation resets challenge completion and actor exploration membership together. */
export function prepareEditorRoomState(ports) {
  if (ports.mode !== '地图编辑器') return;
  ports.world.房间列表.forEach((room) => {
    if (!room) return;
    if (room.已探索) ports.actor.visitedRooms.add(room.id);
    else ports.actor.visitedRooms.delete(room.id);
    if (room.挑战状态) room.挑战状态.已完成 = false;
  });
}

/** Saving may switch modes; refill the palette only if the current mode is still the editor. */
export function exportEditorMap(ports) {
  Reflect.apply(ports.effects.getPrepareRooms(ports.actor), undefined, []);
  ports.actor.inventory.clear();
  const saved = Reflect.apply(ports.effects.getSaveGame(ports.actor), undefined, []);
  if (ports.mode === '地图编辑器') Reflect.apply(ports.effects.getFillPalette(ports.actor), undefined, []);
  return saved;
}

function acceptsEditorMap(data, ports) {
  if (!data || (!data.版本 && !data.编辑器状态数据)) {
    Reflect.apply(ports.effects.getNotify(ports.actor), undefined, ['地图或存档数据无效！', '错误']);
    return false;
  }
  if (ports.mode === '地图编辑器') {
    if (data.isPublished) {
      Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [
        '编辑器无法加载已发布的创意关卡！',
        '错误',
      ]);
      return false;
    }
    if (data.版本 && !data.编辑器状态数据) {
      Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [
        '编辑器无法加载游戏存档文件！',
        '错误',
      ]);
      return false;
    }
  }
  return true;
}

/** Compatibility import is synchronous: the legacy restore Promise is deliberately not awaited.
 * Async restore completion and failed-import recovery need a separate protocol change.
 */
export function importEditorMap(serialized, ports) {
  try {
    const data = JSON.parse(serialized);
    if (!acceptsEditorMap(data, ports)) return;
    Reflect.apply(ports.effects.getResetGame(ports.actor), undefined, []);
    Reflect.apply(ports.effects.getRestoreGame(ports.actor), undefined, [data]);
    ports.mode = '地图编辑器';
    ports.tutorialStage = 6;
    Reflect.apply(ports.effects.getPresentImportedEditor(ports.actor), undefined, []);
    Reflect.apply(ports.effects.getRefreshQuickAccess(ports.actor), undefined, []);
    Reflect.apply(ports.effects.getCatalog(ports.actor), undefined, []);
    Reflect.apply(ports.effects.getFillPalette(ports.actor), undefined, []);
    ports.actor.position.x = data.玩家.x;
    ports.actor.position.y = data.玩家.y;
    Reflect.apply(ports.effects.getUpdateCamera(ports.actor), undefined, []);
    Reflect.apply(ports.effects.getDrawMinimap(ports.actor), undefined, []);
    Reflect.apply(ports.effects.getNotify(ports.actor), undefined, ['地图加载成功！', '成功']);
  } catch (error) {
    ports.logger.error('导入地图失败:', error);
    Reflect.apply(ports.effects.getNotify(ports.actor), undefined, ['导入地图失败，文件格式错误。', '错误']);
    Reflect.apply(ports.effects.getEnterEditor(ports.actor), undefined, []);
  }
}
