/** Shared published-level serialization; source-specific policy stays in callers. */
export async function serializePublishedLevel(level, sign) {
  delete level.编辑器状态数据;
  delete level.配方信息;
  delete level.signature;
  const unsignedLevel = JSON.stringify(level);
  level.signature = await sign(unsignedLevel);
  return JSON.stringify(level);
}

/** Publish the current editor-play snapshot using its separate developer gate. */
export async function exportCurrentLevelState(ports) {
  if (ports.game.getGameState() !== '编辑器游玩' || !ports.game.isDeveloperMode()) {
    ports.notifications.show('此功能仅在开发者模式下的编辑器游玩中使用。', '错误');
    return;
  }

  const title = ports.platform.prompt('请输入关卡标题：', '我的实时状态关卡');
  if (title === null || title.trim() === '') {
    ports.notifications.show('已取消发布。', '信息');
    return;
  }

  try {
    const serializedState = ports.persistence.saveGameState();
    if (!serializedState) throw new Error('无法获取当前游戏状态。');

    const level = JSON.parse(serializedState);
    level.关卡标题 = title;
    level.isPublished = true;
    level.强制动画模式 = ports.render.getAnimationMode();

    const payload = await serializePublishedLevel(level, ports.security.sign);
    ports.download(payload, title, '[DEV]');
    ports.notifications.show('当前状态已作为创意关卡导出!', '成功');
  } catch (error) {
    ports.notifications.show('导出当前状态时发生错误！', '错误');
    ports.console.error(error);
  }
}

/** Publish the editor backup with authoring metadata, not the live snapshot. */
export async function publishEditorLevel(ports) {
  if (!ports.editor.getBackup()) {
    ports.notifications.show('找不到原始地图状态，发布失败！', '错误');
    return;
  }

  const title = ports.platform.prompt('请输入关卡标题：', '我的创意关卡');
  if (title === null || title.trim() === '') {
    ports.notifications.show('已取消发布。', '信息');
    return;
  }

  try {
    const level = JSON.parse(ports.editor.getBackup());
    level.玩家.属性.允许移动 = 0;
    level.玩家.x = ports.player.getInitialPosition().x;
    level.玩家.y = ports.player.getInitialPosition().y;
    level.关卡标题 = title;
    level.isPublished = true;
    level.强制动画模式 = ports.render.getAnimationMode();
    level.作者设置_相机视野 = ports.render.getCameraSize();
    level.作者设置_受伤击退 = ports.game.getKnockbackSetting();

    const payload = await serializePublishedLevel(level, ports.security.sign);
    ports.download(payload, title, '');
    ports.notifications.show('关卡已成功发布!', '成功');
  } catch (error) {
    ports.notifications.show('发布关卡时发生错误！', '错误');
    ports.console.error(error);
  }
}
