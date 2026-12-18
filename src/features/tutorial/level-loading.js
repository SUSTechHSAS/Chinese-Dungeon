/** Load a tutorial level while preserving the menu workflow's partial effects. */
export async function loadTutorialLevel(fileName, ports) {
  try {
    ports.menu.hide();
    ports.notifications.show('正在加载教程关卡...', '信息', true);

    const response = await ports.fetch(fileName);
    if (!response.ok) {
      throw new Error(`文件未找到或加载失败: ${fileName} (状态: ${response.status})`);
    }
    const serializedLevel = await response.text();
    const level = JSON.parse(serializedLevel);

    ports.lifecycle.startGame(level, true);
    ports.game.setCurrentLevelSave(serializedLevel);

    if (level.关卡标题) {
      ports.notifications.show(`欢迎来到教程：${level.关卡标题}`, '信息', true, 4000);
    }
  } catch (error) {
    ports.console.error('加载教程失败:', error);
    ports.notifications.show('加载教程失败: ' + error.message, '错误');
    ports.menu.show();
  }
}
