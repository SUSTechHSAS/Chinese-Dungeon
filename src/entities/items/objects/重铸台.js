import { entityContent } from '../../../application/entity-content-context.js';
import { useReforgeStationForRuntime } from '../../../application/reforging.js';
import { registerLocalPlayerItemUse } from '../../../application/player-item-use.js';

/**
 * entities/items/objects/重铸台
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/objects/重铸台';

export function install($game) {
  // Original statement 450, HTML line 30743
  $game.addInitializer(450, function () {
    $game.initialize(
      '重铸台',
      class 重铸台 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          const 最大耐久 = 5;
          const 当前耐久 = 配置.耐久 ?? 最大耐久;
          super({
            类型: '工具',
            名称: '重铸台',
            图标: entityContent($game).state.render.图标映射.重铸台,
            品质: 4,
            颜色索引: 3,
            最大堆叠数量: 1,
            效果描述: `消耗金币，可将一件装备/武器的耐久完全修复。\n剩余使用次数：${当前耐久}/${最大耐久}`,
            数据: {
              耐久: 当前耐久,
              最大耐久: 最大耐久,
              ...配置.数据,
            },
          });
          registerLocalPlayerItemUse($game, this, 重铸台.prototype.使用, 'actor-first');
        }

        // 执行重铸 calls this to price a durability merge, but v1535 never defined it, so merging
        // threw (bugfix audit reforge-merge-cost). The price is the full-repair cost, prorated by
        // the share of the lost durability the material restores.
        计算消耗(源物品, 材料物品) {
          const 最大耐久 = 源物品?.自定义数据.get('原耐久');
          const 已损失 = 最大耐久 - Number(源物品?.自定义数据.get('耐久'));
          const 恢复量 = Math.min(Number(材料物品?.自定义数据.get('耐久')) || 0, 已损失);
          if (!(已损失 > 0) || !(恢复量 > 0)) return 0;
          return Math.max(1, Math.ceil(this.计算修复消耗(源物品) * (恢复量 / 已损失)));
        }

        计算修复消耗(物品) {
          if (!物品 || !物品.自定义数据.has('原耐久')) return 0;
          const 最大耐久 = 物品.自定义数据.get('原耐久');
          const 当前耐久 = 物品.自定义数据.get('耐久');
          const 已损失耐久百分比 = (最大耐久 - 当前耐久) / 最大耐久;

          if (已损失耐久百分比 <= 0) return 0;

          let 基础消耗 = 15; // 修复的基础费用
          基础消耗 += 物品.品质 * 10; // 品质越高越贵
          基础消耗 += 最大耐久 * 0.5; // 耐久上限越高越贵
          if (物品.强化) {
            基础消耗 *= 1.5; // 强化物品修复更贵
          }

          // 最终消耗与损失的耐久度成正比
          const 最终消耗 = Math.ceil(基础消耗 * 已损失耐久百分比);
          return Math.max(1, 最终消耗); // 最低消耗1金币
        }

        使用(actor = null) {
          return useReforgeStationForRuntime($game, this, actor);
        }
      },
    );
  });
}
