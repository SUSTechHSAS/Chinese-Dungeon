import { entityContent } from '../../../application/entity-content-context.js';
import {
  breakJarForRuntime,
  decideJarContentsAtCurrentFloor,
  decideJarContentsForRuntime,
} from '../../../application/jars.js';
import { setJarItemContent } from '../../../features/items/jars.js';
import { getJarTooltip } from '../../../ui/items/jars.js';

/**
 * entities/items/objects/罐子
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/objects/罐子';

export function install($game) {
  // Original statement 505, HTML line 35508
  $game.addInitializer(505, function () {
    $game.initialize(
      '罐子',
      class 罐子 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '工具',
            名称: '神秘的罐子',
            图标: entityContent($game).state.render.图标映射.罐子,
            品质: 2,
            颜色索引: 3,
            最大堆叠数量: 1,
            能否拾起: true,
            是否正常物品: false,
            阻碍怪物: false,
            效果描述: '一个看起来很脆弱的罐子，里面似乎装着什么东西。',
            材质: entityContent($game).data.材质.普通,
            ...配置,
            数据: {
              内容物类型: null,
              内容物类名: null,
              内容物配置: {},
              随机层数: 999,
              已破碎: false,
              ...配置.数据,
            },
          });
          if (
            !this.自定义数据.get('已破碎') &&
            !this.自定义数据.get('内容物类名') &&
            this.自定义数据.get('内容物类型') !== '随机'
          ) {
            decideJarContentsAtCurrentFloor($game, this);
          }
        }

        决定罐子内容(层数) {
          return decideJarContentsForRuntime($game, this, 层数);
        }

        转为物品内容(类名, 配置) {
          return setJarItemContent(this, 类名, 配置);
        }

        当被收集(进入者, actor = null) {
          if (this.自定义数据.get('已破碎')) return false;
          this.破碎并释放内容(null, actor);
          return false;
        }

        破碎并释放内容(触发怪物 = null, actor = null) {
          return breakJarForRuntime($game, this, 触发怪物, actor);
        }

        获取提示() {
          return getJarTooltip(this);
        }
      },
    );
  });
}
