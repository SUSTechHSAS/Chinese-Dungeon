import { entityContent } from '../../../application/entity-content-context.js';
import { canMasterKeyInteractForRuntime } from '../../../application/door-interaction.js';

/**
 * entities/items/objects/万能钥匙
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/objects/万能钥匙';

export function install($game) {
  // Original statement 439, HTML line 30267
  $game.addInitializer(439, function () {
    $game.initialize(
      '万能钥匙',
      class 万能钥匙 extends entityContent($game).types.钥匙 {
        constructor(配置 = {}) {
          super({
            ...配置,
            名称: '万能钥匙',
            图标: entityContent($game).state.render.图标映射.万能钥匙,
            品质: 3,
            颜色索引: 2,
            效果描述: '这把钥匙似乎能打开任何锁。',
            地牢层数: -1,
            对应门ID: -1,
          });
        }

        可交互目标(门实例, actor = null) {
          return canMasterKeyInteractForRuntime($game, this, actor, 门实例);
        }

        获取名称() {
          return `万能钥匙`;
        }
      },
    );
  });
}
