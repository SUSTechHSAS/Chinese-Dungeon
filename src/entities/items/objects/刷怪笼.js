import { entityContent } from '../../../application/entity-content-context.js';
import {
  trySpawnMonsterSpawnerForRuntime,
  updateMonsterSpawnerForRuntime,
} from '../../../application/monster-spawner.js';

/**
 * entities/items/objects/刷怪笼
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/objects/刷怪笼';

export function install($game) {
  // Original statement 361, HTML line 22988
  $game.addInitializer(361, function () {
    $game.initialize(
      '刷怪笼',
      class 刷怪笼 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '地形',
            名称: '刷怪笼',
            图标: entityContent($game).state.render.图标映射.刷怪笼,
            品质: 4,
            能否拾起: false,
            阻碍怪物: true,
            是否正常物品: false,
            效果描述: '周期性地生成怪物或物品。',
            ...配置,
            数据: {
              生成物类名: 配置.数据?.生成物类名 || '怪物',
              生成间隔: 配置.数据?.生成间隔 || 5,
              剩余间隔: 配置.数据?.剩余间隔 || 5,
              生成半径: 配置.数据?.生成半径 || 3,
              生成数量: 配置.数据?.生成数量 || 1,
              生成上限: 配置.数据?.生成上限 || 5,
              是否激活: 配置.数据?.是否激活 !== undefined ? 配置.数据.是否激活 : true,
              是否生成点燃的炸弹: 配置.数据?.是否生成点燃的炸弹 || false,
              巡逻方向: 配置.数据?.巡逻方向 || 'E',
              当前生成物列表: [],
              ...配置.数据,
            },
          });
        }

        更新倒计时(actor) {
          return updateMonsterSpawnerForRuntime($game, actor, this);
        }

        尝试生成(actor) {
          return trySpawnMonsterSpawnerForRuntime($game, actor, this);
        }
      },
    );
  });
}
