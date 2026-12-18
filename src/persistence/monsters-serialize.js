import { serializeMonster } from './monster-codec.js';
import { getLocalMonsterCodecPorts } from '../application/monster-codec.js';

/**
 * persistence/monsters-serialize
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'persistence/monsters-serialize';

export function install($game) {
  /**
   * 序列化单个怪物实例 - 扩展版
   * @param {怪物} 怪物实例
   * @param {number} 怪物索引
   * @param {Array<怪物>} 当前楼层所有怪物列表 - 用于查找引用索引
   * @returns {object | null} 可序列化的怪物数据
   */
  // Original statement 983, HTML line 62671
  $game.defineFunction('序列化怪物', function 序列化怪物(怪物实例, 怪物索引, 当前楼层所有怪物列表) {
    return serializeMonster(getLocalMonsterCodecPorts($game), 怪物实例, 怪物索引, 当前楼层所有怪物列表);
  });
}
