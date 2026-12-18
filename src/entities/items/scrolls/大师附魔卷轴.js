import { entityContent } from '../../../application/entity-content-context.js';
import { resolveEnchantmentContext } from '../../../application/enchantment-workflow.js';
import { useEnchantmentScrollForRuntime } from '../../../application/enchantment-workflow.js';
import {
  useMasterEnchantment,
  showMasterEnchantmentInterface,
} from '../../../features/enchantments/master-workflow.js';
/**
 * entities/items/scrolls/大师附魔卷轴
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/scrolls/大师附魔卷轴';

export function install($game) {
  // Original statement 503, HTML line 35291
  $game.addInitializer(503, function () {
    $game.initialize(
      '大师附魔卷轴',
      class 大师附魔卷轴 extends entityContent($game).types.卷轴类 {
        constructor(配置 = {}) {
          super({
            名称: '大师附魔卷轴',
            品质: 5,
            效果描述: '从三个随机的高级附魔中选择一个，为装备附加。',
            能量消耗: 50,
            数据: {
              附魔选项: [],
            },
            ...配置,
          });
          if (!this.自定义数据.get('附魔选项') || this.自定义数据.get('附魔选项').length === 0) {
            const 附魔池 = new (entityContent($game).types.附魔卷轴)({}).附魔池;
            const 效果名池 = new (entityContent($game).types.附魔卷轴)({}).效果名;
            const 随机效果 = [];
            const 已选索引 = new Set();
            while (随机效果.length < 3 && 已选索引.size < 附魔池.length) {
              const 索引 = Math.floor(entityContent($game).state.game.prng.call(void 0) * 附魔池.length);
              if (!已选索引.has(索引)) {
                已选索引.add(索引);
                随机效果.push({
                  效果函数名: 附魔池[索引].name,
                  效果名: 效果名池[索引],
                });
              }
            }
            this.自定义数据.set('附魔选项', 随机效果);
          }
        }

        使用() {
          return useEnchantmentScrollForRuntime(this, $game, 'master', () =>
            useMasterEnchantment(resolveEnchantmentContext(this, $game)),
          );
        }

        显示选择界面(效果列表) {
          return showMasterEnchantmentInterface(resolveEnchantmentContext(this, $game), 效果列表);
        }
      },
    );
  });
}
