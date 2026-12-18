function notify(ports, message, type) {
  Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [message, type]);
}

export function exportSaveFile(ports) {
  if (ports.effects.isNativePlayerAuthority?.() === true) {
    notify(
      ports,
      '服务器存档请在启动窗口输入 S 回车保存；Q 回车保存并退出。浏览器导出不是完整的联机存档。',
      '信息',
    );
    return;
  }
  if (ports.game.是否为教程层) {
    notify(ports, '不支持在教程关卡导出存档', '错误');
    return;
  }
  if (ports.game.游戏状态 === '图鉴') {
    notify(ports, '不支持在图鉴导出存档', '错误');
    return;
  }
  if (ports.game.是否是自定义关卡) {
    notify(ports, '不支持在创意关卡导出存档', '错误');
    return;
  }
  if (ports.game.游戏状态 === '地图编辑器' || ports.game.游戏状态 === '编辑器游玩') {
    notify(ports, '不支持在地图编辑器导出存档', '错误');
    return;
  }
  if (
    ports.game.游戏状态 === '地图编辑器' ||
    ports.game.游戏状态 === '死亡界面' ||
    ports.game.游戏状态 === '图鉴选择'
  )
    return;

  ports.actor.attributes.允许移动 -= 1;
  const 存档字符串 = Reflect.apply(ports.effects.getSaveGame(ports.actor), undefined, []);
  ports.actor.attributes.允许移动 += 1;
  if (存档字符串) {
    ports.effects.downloadSave(ports.actor, 存档字符串);
    notify(ports, '存档已导出为文件。', '成功');
  } else {
    notify(ports, '导出存档失败！', '错误');
  }
}

export async function importSaveFile(ports, 存档字符串) {
  try {
    const 存档数据 = JSON.parse(存档字符串);
    if (!ports.game.开发者模式) {
      if (存档数据.isPublished) {
        notify(ports, '无法通过此按钮加载已发布的创意关卡！', '错误');
        return false;
      }

      if (Object.keys(存档数据.编辑器状态数据).length !== 0) {
        notify(ports, '无法通过此按钮加载地图编辑器文件！', '错误');
        return false;
      }
    }

    if (存档数据 && 存档数据.版本) {
      if (存档数据.版本 === ports.data.存档版本) {
        // The awaited start owns its one-time setup; an importer must not race or repeat it.
        return (await Reflect.apply(ports.effects.getStartGame(ports.actor), undefined, [存档数据])) === true;
      } else {
        notify(ports, '存档版本不匹配！', '错误');
      }
    } else {
      notify(ports, '存档数据无效或缺少版本信息！', '错误');
    }
  } catch (错误) {
    ports.effects.logImportError(ports.actor, 错误);
    notify(ports, '导入存档失败，数据格式错误或损坏！', '错误');
  }
  return false;
}
