export async function playWorkshopLevel(url, levelId, ports) {
  try {
    ports.notifications.show('正在加载关卡...', '信息', true);
    ports.game.setCurrentLevelId(levelId);

    if (ports.workshop.hasClient() && levelId) {
      const { error } = await ports.workshop.incrementPlayCount(levelId);
      if (error) ports.console.error('增加游玩次数失败:', error);
    }

    let levelDataString;
    if (ports.game.getLevelCache() && ports.game.getLevelCache().id == levelId) {
      levelDataString = ports.game.getLevelCache().data;
    } else {
      const response = await ports.fetch(url);
      if (!response.ok) throw new Error(`网络响应错误: ${response.statusText}`);
      levelDataString = await response.text();
    }

    ports.ui.hideDetails();
    ports.ui.hideBrowser();
    await ports.customLevels.import(levelDataString);
  } catch (error) {
    ports.console.error('加载创意关卡失败:', error);
    ports.notifications.show('加载创意关卡失败: ' + error.message, '错误');
    ports.game.setCurrentLevelId(null);
  }
}
