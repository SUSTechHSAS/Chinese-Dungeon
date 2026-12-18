import { entityContent } from '../../application/entity-content-context.js';
import {
  resolveScrollContext,
  runScrollOperation,
  createScrollDisplayElementForRuntime,
  getScrollDisplayIconForRuntime,
} from '../../application/item-scrolls.js';
import {
  consumeScrollEnergy,
  destroyScrollItem,
  getScrollFinalEnergyCost,
  unequipScrollItem,
} from '../../features/items/scroll-lifecycle.js';
import { getScrollDisplayName, getScrollName, getScrollTooltip } from '../../ui/items/scroll-presentation.js';

/**
 * entities/base/卷轴类
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/base/卷轴类';

export function install($game) {
  // Original statement 329, HTML line 20216
  $game.addInitializer(329, function () {
    $game.initialize(
      '卷轴类',
      class 卷轴类 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '卷轴',
            名称: 配置.名称 || '魔法卷轴',
            效果描述: 配置.效果描述 || '未知效果',
            图标: 配置.图标 || entityContent($game).state.render.图标映射.卷轴,
            品质: 配置.品质 || 3,
            颜色索引: 配置.品质 - 1 || 2,
            堆叠数量: 配置.堆叠数量 || 1,
            强化: 配置.强化 || false,
            最大堆叠数量: 1,
            ...配置,
            数据: {
              能量消耗: 配置.能量消耗 ?? 2,
              已解锁: 配置.已解锁 || false,
              ...配置.数据,
            },
          });
        }
        安全销毁() {
          return runScrollOperation(this, $game, 'destroy', ({ actor }) =>
            destroyScrollItem(actor, this, () => super.安全销毁()),
          );
        }
        使用() {
          resolveScrollContext(this, $game);
          return false;
        }
        获取名称() {
          return getScrollName(this);
        }
        消耗能量() {
          return runScrollOperation(this, $game, 'consume', ({ actor, ports }) =>
            consumeScrollEnergy(actor, this, ports),
          );
        }
        get 最终能量消耗() {
          return getScrollFinalEnergyCost(this);
        }
        get 显示图标() {
          return getScrollDisplayIconForRuntime($game, this);
        }
        get 显示名称() {
          return getScrollDisplayName(this);
        }
        生成显示元素(用途 = '背包') {
          return createScrollDisplayElementForRuntime($game, this, 用途, () => super.生成显示元素(用途));
        }
        取消装备() {
          return runScrollOperation(this, $game, 'unequip', ({ actor, ports }) =>
            unequipScrollItem(actor, this, ports, () => super.取消装备()),
          );
        }
        卸下() {
          return runScrollOperation(this, $game, 'unload', () => true);
        }
        获取提示() {
          return getScrollTooltip(this);
        }
      },
    );
  });
}
