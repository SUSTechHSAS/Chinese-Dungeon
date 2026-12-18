export function routeEditorSettingsFile(serialized, ports) {
  try {
    const preview = JSON.parse(serialized);
    if (!ports.developerMode) {
      if (preview.isPublished) {
        Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [
          '编辑器不能加载已发布的创意关卡！',
          '错误',
        ]);
        return;
      }
    }
    if (preview.版本 && preview.所有地牢层数据) {
      Reflect.apply(ports.effects.getChooseFloor(ports.actor), undefined, [serialized]);
    } else {
      Reflect.apply(ports.effects.getSaveHistory(ports.actor), undefined, []);
      Reflect.apply(ports.effects.getImportMap(ports.actor), undefined, [serialized]);
    }
  } catch {
    Reflect.apply(ports.effects.getNotify(ports.actor), undefined, ['文件格式错误或无法识别！', '错误']);
  }
}

export function toggleEditorSpawnSelection(ports) {
  if (ports.editor.模式 === '设置起点') {
    ports.editor.模式 = ports.previousMode || '编辑';
    Reflect.apply(ports.effects.getNotify(ports.actor), undefined, ['已取消设置起点', '信息']);
  } else {
    Reflect.apply(ports.effects.getSetPreviousMode(ports.actor), undefined, [ports.editor.模式]);
    ports.editor.当前选中 = null;
    ports.editor.模式 = '设置起点';
    Reflect.apply(ports.effects.getNotify(ports.actor), undefined, ['请在地图上点击设置玩家起点', '信息']);
  }
  Reflect.apply(ports.effects.getCloseSettings(ports.actor), undefined, []);
}

export function configureEditorTemplate(ports, method, roomCount) {
  ports.world.地牢生成方式 = method;
  ports.gameSettings.初始房间数量 = roomCount;
  // Legacy buttons start generation without waiting for its promise.
  Reflect.apply(ports.effects.getGenerateTemplate(ports.actor), undefined, []);
}

export function routeEditorHudToggle(ports) {
  if (ports.mode === '地图编辑器') Reflect.apply(ports.effects.getToggleToolbar(ports.actor), undefined, []);
  else Reflect.apply(ports.effects.getToggleHud(ports.actor), undefined, []);
}
