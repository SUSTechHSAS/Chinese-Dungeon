import { restoreMonster } from './monster-codec.js';
import { getLocalMonsterCodecPorts } from '../application/monster-codec.js';

/**
 * persistence/monsters-restore
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'persistence/monsters-restore';

export function install($game) {
  /**
   * 恢复单个怪物实例
   * @param {object} 怪物数据
   * @param {Map<string, 物品>} 全局物品实例映射
   * @param {Map<number, 怪物>} 当前楼层怪物映射 (用于存储恢复的实例)
   * @returns {怪物 | null}
   */

  // Original statement 986, HTML line 63174
  $game.defineFunction('恢复怪物', function 恢复怪物(怪物数据, 全局物品实例映射, 当前楼层怪物映射) {
    return restoreMonster(getLocalMonsterCodecPorts($game), 怪物数据, 全局物品实例映射, 当前楼层怪物映射);
  });
}
