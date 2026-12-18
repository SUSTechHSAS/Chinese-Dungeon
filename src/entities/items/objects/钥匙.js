import { entityContent } from '../../../application/entity-content-context.js';
import {
  canInteractWithKeyForRuntime,
  markLocalKeyInteractionTarget,
  notifyKeyUseForRuntime,
} from '../../../application/door-interaction.js';
import { getItemColorNameForRuntime } from '../../../application/item-presentation-context.js';
import { formatKeyTooltip } from '../../../ui/items/key-tooltip.js';

/**
 * entities/items/objects/钥匙
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/objects/钥匙';

export function install($game) {
  // Original statement 327, HTML line 20128
  $game.addInitializer(327, function () {
    $game.initialize(
      '钥匙',
      class 钥匙 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          // 从顶层或嵌套数据中读取，克隆物品()会把数据放在配置.数据里
          const 读对应门ID = 配置.对应门ID ?? 配置.数据?.对应门ID ?? 0;
          const 读地牢层数 = 配置.地牢层数 ?? 配置.数据?.地牢层数 ?? -1;
          配置.地牢层数 = 读地牢层数;

          super({
            ...配置,
            类型: 配置.类型 || '钥匙',
            名称: 配置.名称 || '钥匙',
            图标: 配置.图标 || entityContent($game).state.render.图标映射.钥匙,
            品质: 配置.品质 || 2,
            颜色索引: 配置.颜色索引,

            材质: entityContent($game).data.材质.普通,
            ...配置,
            数据: {
              对应门ID: 读对应门ID,
              ...配置.数据,
              地牢层数: 配置.数据?.地牢层数 ?? 读地牢层数,
            },
          });
          markLocalKeyInteractionTarget($game, this, Object.getPrototypeOf(this));
        }

        获取名称() {
          const 颜色名 = getItemColorNameForRuntime($game, this.颜色索引);
          return `${颜色名} 铜钥匙`;
        }

        可交互目标(门实例, actor = null) {
          return canInteractWithKeyForRuntime($game, this, actor, 门实例);
        }
        获取提示() {
          return formatKeyTooltip(this);
        }
        使用() {
          notifyKeyUseForRuntime($game);
          return false;
        }
      },
    );
  });
}
