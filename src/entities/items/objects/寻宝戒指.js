import { entityContent } from '../../../application/entity-content-context.js';
import {
  resolveTreasureRingContext,
  createTreasureRingDisplayElementForRuntime,
} from '../../../application/item-treasure-ring.js';
import {
  equipTreasureRing,
  unequipTreasureRing,
  activateTreasureRing,
} from '../../../features/items/treasure-ring.js';
import { formatTreasureRingTooltip } from '../../../ui/items/treasure-ring-tooltip.js';
/**
 * entities/items/objects/寻宝戒指
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/objects/寻宝戒指';

export function install($game) {
  // Original statement 514, HTML line 36178
  $game.addInitializer(514, function () {
    $game.initialize(
      '寻宝戒指',
      class 寻宝戒指 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '戒指',
            名称: '寻宝戒指',
            图标: entityContent($game).state.render.图标映射.寻宝戒指,
            品质: 3,
            颜色索引: 2,
            最大堆叠数量: 1,
            效果描述: '装备后，会为你指出隐藏大门的位置',
            数据: {
              生效层数: 配置.生效层数 || entityContent($game).state.world.当前层数, // 指定生效的层数
              已生成折跃门: false,
              ...配置.数据,
            },
          });
        }
        生成显示元素(用途 = '背包') {
          return createTreasureRingDisplayElementForRuntime($game, this, 用途, () =>
            super.生成显示元素(用途),
          );
        }
        使用() {
          const { actor, ports } = resolveTreasureRingContext(this, $game);
          Reflect.apply(ports.effects.getNotify(actor), void 0, ['装备不能被使用！', '错误']);
          return false;
        }
        装备() {
          const { actor, ports } = resolveTreasureRingContext(this, $game);
          return equipTreasureRing(actor, this, ports, () => super.装备());
        }

        取消装备() {
          const { actor, ports } = resolveTreasureRingContext(this, $game);
          return unequipTreasureRing(actor, this, ports);
        }

        尝试生成折跃门() {
          const { actor, ports } = resolveTreasureRingContext(this, $game);
          return activateTreasureRing(actor, this, ports);
        }

        获取提示() {
          return formatTreasureRingTooltip(this);
        }
      },
    );
  });
}
