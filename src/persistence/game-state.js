import { getLocalGameSavePorts } from '../application/game-save.js';
import { createGameSave } from './game-save.js';

import { getLocalGameRestorationPorts } from '../application/game-restoration.js';
import {
  beginGameRestore,
  restoreGameGraph,
  finishGameRestore,
  reportGameRestoreError,
} from './game-restoration.js';
import {
  activateSavedGameFloor,
  prepareMissingGameFloor,
  finishGeneratedGameFloor,
} from './game-save-world.js';

/**
 * persistence/game-state
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'persistence/game-state';

export function install($game) {
  // Original statement 978, HTML line 61746
  $game.defineFunction('保存游戏状态', function 保存游戏状态() {
    const ports = getLocalGameSavePorts($game);
    ports.console.log('开始打包游戏状态...');
    try {
      const saved = createGameSave(ports);
      const serialized = JSON.stringify(saved, null, 2);
      ports.console.log('游戏状态打包完成！');
      return serialized;
    } catch (error) {
      ports.console.error('打包游戏状态失败:', error);
      Reflect.apply(ports.effects.getNotify(ports.actor), undefined, ['打包游戏状态失败！', '错误']);
      return null;
    }
  });

  // Original statement 979, HTML line 62015
  $game.defineFunction('恢复游戏状态', async function 恢复游戏状态(存档数据, 是否是创意关卡 = false) {
    const ports = getLocalGameRestorationPorts($game);
    if (!beginGameRestore(ports, 存档数据)) return false;
    try {
      const instances = restoreGameGraph(ports, 存档数据, 是否是创意关卡);
      if (ports.world.所有地牢层.has(ports.world.当前层数)) {
        activateSavedGameFloor(ports, 存档数据, 是否是创意关卡);
      } else {
        prepareMissingGameFloor(ports);
        await Reflect.apply(ports.effects.getGenerateDungeon(ports.actor), undefined, []);
        finishGeneratedGameFloor(ports);
      }
      finishGameRestore(ports, 存档数据, 是否是创意关卡, instances);
      return true;
    } catch (error) {
      reportGameRestoreError(ports, error);
      return false;
    }
  });
}
