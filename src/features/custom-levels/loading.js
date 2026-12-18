/** Validate and start a published level while retaining its raw import string. */
export async function importPublishedLevel(serializedLevel, ports) {
  try {
    const level = JSON.parse(serializedLevel);
    if (!level.isPublished) {
      ports.notifications.show('这不是一个已发布的创意关卡文件！', '错误');
      return false;
    }

    const receivedSignature = level.signature;
    if (!receivedSignature) {
      ports.notifications.show('加载失败：关卡文件缺少签名，可能已损坏或来自旧版本。', '错误');
      return false;
    }

    delete level.signature;
    const unsignedLevel = JSON.stringify(level);
    const expectedSignature = await ports.security.sign(unsignedLevel);

    if (receivedSignature !== expectedSignature) {
      ports.notifications.show('加载失败：关卡文件已被篡改或已损坏！', '错误');
      return false;
    }

    if (level.游戏版本 && level.游戏版本 > ports.game.getVersion()) {
      ports.notifications.show(
        '存档版本 (' + level.游戏版本 + ') 高于当前游戏版本 (' + ports.game.getVersion() + ')，无法加载！',
        '错误',
      );
      ports.menu.showMainMenu();
      return false;
    }

    for (let i = 0; i < Math.ceil(ports.game.nextRandom() * 10); i++) ports.game.nextRandom();
    ports.lifecycle.startGame(level, true);
    ports.game.setCurrentLevelSave(serializedLevel);
    if (level.关卡标题) {
      ports.notifications.show('欢迎来到：' + level.关卡标题, '信息', true, 4000);
    }
    return true;
  } catch (error) {
    ports.console.error('加载创意关卡时出错:', error);
    ports.notifications.show('加载创意关卡失败，文件格式错误或数据损坏。', '错误');
    return false;
  }
}

/** Restart a custom level only after confirmation; the timer reads save state live. */
export function resetCurrentCustomLevel(ports) {
  if (!ports.game.isCustomLevel()) return;
  if (!ports.game.getCurrentLevelSave()) {
    ports.notifications.show('无法重置：未找到关卡数据！', '错误');
    return;
  }

  ports.confirmation.show('你确定要重新开始当前关卡吗？<br>所有进度都将被重置。', () => {
    ports.settings.close();
    ports.platform.setTimeout(() => {
      ports.lifecycle.startGame(JSON.parse(ports.game.getCurrentLevelSave()), true);
    }, 310);
  });
}
