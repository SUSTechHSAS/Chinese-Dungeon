import {
  applyGameSettingsLayout,
  closeSettingsWindowView,
  renderBackpackControlIcons,
  renderHudToggleIcon,
  setCommandLineClass,
} from '../../ui/settings/preferences-view.js';

export function mergeSavedSettings(settings, parsedSettings) {
  for (const key in settings) {
    if (parsedSettings.hasOwnProperty(key)) {
      if (typeof settings[key] === 'object' && !Array.isArray(settings[key]) && settings[key] !== null) {
        Object.assign(settings[key], parsedSettings[key]);
      } else {
        settings[key] = parsedSettings[key];
      }
    }
  }
}

export function applySettingsForm(ports) {
  ports.getHotkeyInputs().forEach((input) => {
    let valueToSave = input.value;
    if (valueToSave.toLowerCase() === 'space') valueToSave = ' ';
    ports.getSettings().热键绑定[input.dataset.action] = valueToSave;
  });

  ports.getSettings().方向键大小 = parseInt(ports.getValue('方向键大小滑块'));
  ports.getSettings().移动速度 = parseInt(ports.getValue('移动速度滑块'));
  ports.getSettings().相机视野大小 = parseInt(ports.getValue('相机视野滑块'));
  ports.getSettings().小地图大小 = parseInt(ports.getValue('小地图大小滑块'));
  ports.getSettings().显示方向键 = ports.isActive('显示方向键切换');
  ports.getSettings().显示伤害文本 = ports.isActive('显示伤害文本切换');
  ports.getSettings().禁用点击移动 = ports.isActive('禁用点击寻路切换');
  ports.getSettings().手机模式 = ports.isActive('手机模式切换');
  ports.getSettings().动画模式 = ports.isActive('动画模式切换');
  ports.getSettings().文本模式 = ports.isActive('文本模式切换');
  ports.getSettings().受伤时击退 = ports.isActive('受伤击退切换');
  ports.getSettings().命令行模式 = ports.isActive('命令行风格切换');
  ports.getSettings().画面增强 = ports.isActive('画面增强切换');
  ports.getSettings().物品光晕 = ports.isActive('物品光晕切换');
  ports.getSettings().开启音效 = ports.isActive('音效切换');
  ports.getSettings().自动移动可打断 = ports.isActive('设置_自动移动可打断');
  const newEmojiStyle = ports.getValue('emoji样式选择');
  const styleChanged = newEmojiStyle !== ports.getSettings().emoji风格;
  ports.getSettings().emoji风格 = newEmojiStyle;
  return styleChanged;
}

export function applyGameSettings(actor, ports) {
  if (!actor) throw new TypeError('Applying game settings requires an actor');

  const useSlot = (index) =>
    ports.useEquipmentSlot(
      actor,
      (ports.getEquipmentPage?.(actor) ?? actor.equipmentPage) * actor.equipmentPageSize + index,
    );
  Object.keys(ports.data.功能键映射).forEach((key) => delete ports.data.功能键映射[key]);
  Object.entries(ports.state.game.游戏设置.热键绑定).forEach(([action, key]) => {
    const actionMap = {
      装备槽1: () => useSlot(1),
      装备槽2: () => useSlot(2),
      装备槽3: () => useSlot(3),
      装备槽4: () => useSlot(4),
      装备槽5: () => useSlot(5),
      装备槽6: () => useSlot(6),
      装备槽7: () => useSlot(7),
      切换HUD: () => ports.rules.editorSettings.处理HUD切换按钮点击.call(void 0),
      背包: () => {
        ports.state.ui.界面可见性.背包 = !ports.state.ui.界面可见性.背包;
        ports.rules.inventory.切换背包显示.call(void 0);
      },
      日志: ports.rules.inventory.切换日志显示,
      互动: ports.rules.interaction.尝试互动,
      导出存档: ports.rules.saveFiles.导出存档,
      传送菜单: ports.rules.teleport.打开传送菜单,
      装备页上一页: () => ports.rules.equipment.切换装备页.call(void 0, -1),
      装备页下一页: () => ports.rules.equipment.切换装备页.call(void 0, 1),
      自杀: () => {
        ports.rules.lifecycle.玩家死亡.call(void 0, '自杀');
      },
      重置关卡: ports.rules.customLevels.重置创意关卡,
      配方书: ports.rules.recipeBook.打开配方书,
    };
    if (actionMap[action]) ports.data.功能键映射[key.toLowerCase()] = actionMap[action];
  });

  applyGameSettingsLayout(ports.document, () => ports.state.game.游戏设置);

  ports.state.render.切换动画 =
    ports.state.game.自定义全局设置?.强制动画模式 ?? ports.state.game.游戏设置.动画模式;
  ports.state.game.命令行模式开启 = ports.state.game.游戏设置.命令行模式;
  ports.data.音效管理器.设置音量(ports.state.game.游戏设置.开启音效 ? 1.0 : 0.0);

  if (ports.state.game.游戏设置.命令行模式) {
    ports.rules.display.应用命令行风格.call(void 0);
  } else {
    setCommandLineClass(ports.document, ports.state.game.命令行模式开启);
    ports.rules.display.更新界面元素以适应风格.call(void 0);
    ports.rules.display.切换文本模式.call(void 0);
  }

  const icons = {
    默认: ports.state.render.图标映射.HUD智能,
    常显: ports.state.render.图标映射.HUD常显,
    常隐: ports.state.render.图标映射.HUD常隐,
  };
  renderHudToggleIcon(ports.document, ports.state.ui.hud模式, icons);
  ports.rules.settings.刷新UI中所有物品图标.call(void 0);
  if (ports.state.game.游戏状态 === '地图编辑器') ports.rules.editor.更新编辑器快速访问栏.call(void 0);

  renderBackpackControlIcons(
    ports.document,
    () => ports.state.render.图标映射,
    (key) => ports.rules.icons.getIconHTML.call(void 0, key),
  );

  ports.state.render.相机显示边长 = ports.state.game.游戏设置.相机视野大小;
  ports.state.input.移动间隔 = ports.state.game.游戏设置.移动速度;

  ports.rules.canvas.初始化canvas.call(void 0);
  ports.rules.camera.更新视口.call(void 0);
  ports.rules.minimap.绘制小地图.call(void 0);
  ports.rules.renderer.绘制.call(void 0);
}

export function closeGameSettingsWindow(actor, ports) {
  if (!actor) throw new TypeError('Closing game settings requires an actor');

  try {
    closeSettingsWindowView(ports.document, () => ports.state.game.游戏设置, ports.platform, ports.overlay);
  } finally {
    ports.releaseMovementLock?.(actor);
  }
}
