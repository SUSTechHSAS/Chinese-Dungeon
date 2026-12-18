import { entityContent } from '../../application/entity-content-context.js';
import { resolvePotionContext } from '../../application/potion-context.js';
import {
  applyPotionToEntityForRuntime,
  collectPotionForRuntime,
  getPotionColorForRuntime,
  useStandardPotionForRuntime,
} from '../../application/standard-potions.js';
import { formatPotionTooltip } from '../../ui/items/potion-tooltip.js';

/**
 * entities/base/药水类
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/base/药水类';

function invokeItemParent(item, definingPrototype, method, args) {
  return Reflect.apply(Object.getPrototypeOf(definingPrototype)[method], item, args);
}

export function install($game) {
  // Original statement 338, HTML line 21039
  $game.addInitializer(338, function () {
    $game.initialize(
      '药水类',
      class 药水类 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '药水',
            名称: 配置.名称 || '基础药水',
            图标: 配置.图标 || entityContent($game).state.render.图标映射.药水,
            品质: 配置.品质 || 3,
            颜色索引: entityContent($game).data.效果名称编号映射[配置.效果类型] || 0,
            堆叠数量: 配置.堆叠数量 || 1,
            最大堆叠数量: 16,
            效果描述: 配置.效果描述 || null,
            强化: 配置.强化 || false,
            阻碍怪物: false,
            数据: {
              是否冻结: 配置.是否冻结 || false,
              基础持续时间: 配置.持续时间 || 3,
              效果强度: 配置.效果强度 || 1,
              效果类型: 配置.效果类型 || null,
              ...配置.数据,
            },
          });
          this.激活中 = false;
          this.状态效果 = null;
        }
        获取名称() {
          let 基础名称 = super.获取名称();
          if (this.自定义数据?.get('是否冻结')) {
            基础名称 += ' [冻]';
          }
          return 基础名称;
        }

        使用(actor = null) {
          return useStandardPotionForRuntime($game, this, actor, () =>
            invokeItemParent(this, 药水类.prototype, '使用', []),
          );
        }

        获取药水颜色(actor = null) {
          return getPotionColorForRuntime($game, this, actor);
        }

        应用效果() {
          // 子类在这实现自定义效果...
          return;
        }

        // [已修正]
        移除效果() {
          this.激活中 = false;
          // 关键修复：移除这里的 super.使用() 调用，因为消耗已经在“使用”时完成。
          // 子类在这还原效果...
          return;
        }

        获取提示() {
          return formatPotionTooltip(this, () => super.获取提示());
        }
        get 强度() {
          return this.自定义数据.get('效果强度') + (this.强化 ? 2 : 0);
        }
        get 持续时间() {
          return this.自定义数据.get('基础持续时间') + (this.强化 ? 2 : 0);
        }
        get 颜色表() {
          return resolvePotionContext($game, this).ports.data.effectColors;
        }

        当被收集(进入者, actor = null) {
          return collectPotionForRuntime($game, this, 进入者, actor, () =>
            invokeItemParent(this, 药水类.prototype, '当被收集', [进入者]),
          );
        }

        对实体生效(实体, 强度 = null, 持续时间 = null, actor = null) {
          return applyPotionToEntityForRuntime($game, this, ...arguments);
        }
      },
    );
  });
}
