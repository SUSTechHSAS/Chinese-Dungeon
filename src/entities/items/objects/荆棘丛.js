/**
 * entities/items/objects/荆棘丛
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
import {
  markLocalThornBushInteractionTarget,
  removeThornBushForRuntime,
  tryInteractThornBushForRuntime,
  updateThornBushForRuntime,
} from '../../../application/item-thorn.js';
import { formatThornBushTooltip } from '../../../ui/items/thorn-bush-tooltip.js';
export const id = 'entities/items/objects/荆棘丛';

export function install($game) {
  // Original statement 355, HTML line 22275
  $game.addInitializer(355, function () {
    $game.initialize(
      '荆棘丛',
      class 荆棘丛 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '地形', // 标记为地形，不可交互
            名称: '荆棘丛',
            图标: entityContent($game).state.render.图标映射.荆棘丛, // 仙人掌图标
            品质: 1,
            颜色索引: 0,
            最大堆叠数量: 1,
            能否拾起: false,
            阻碍怪物: false, // 不阻挡移动
            是否正常物品: false,
            是否为隐藏物品: false, // 地图上可见
            效果描述: '进入时会受到伤害并可能减速。',
            ...配置,
            数据: {
              ...配置.数据,
              倒计时: 配置.倒计时 ?? 7,
              爆炸时间: 配置.倒计时 ?? 7, // 复用计时器接口
              伤害: 配置.伤害 ?? 3,
              减速概率: 配置.减速概率 ?? 0.3,
              减速回合: 配置.减速回合 ?? 2,
              // 可以添加一个 '来源玩家' 标记，避免玩家自己被自己的荆棘伤害？
            },
          });
          this.发挥效果 = false;
          markLocalThornBushInteractionTarget(this, 荆棘丛.prototype);
        }
        尝试互动(actor = null) {
          return tryInteractThornBushForRuntime($game, this, actor);
        }
        使用() {
          return false;
        }

        当被收集() {
          // Monster terrain settlement owns contact damage; this item is never pickable.
          return false; // 不可被收集
        }

        更新倒计时() {
          return updateThornBushForRuntime($game, this);
        }

        移除自身() {
          return removeThornBushForRuntime($game, this);
        }

        获取提示() {
          return formatThornBushTooltip(this);
        }
      },
    );
  });
}
