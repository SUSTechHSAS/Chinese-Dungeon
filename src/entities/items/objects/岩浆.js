import { entityContent } from '../../../application/entity-content-context.js';
import { updateMagmaForRuntime } from '../../../application/magma.js';

/**
 * entities/items/objects/岩浆
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/objects/岩浆';

export function install($game) {
  // Original statement 428, HTML line 29457
  $game.addInitializer(428, function () {
    $game.initialize(
      '岩浆',
      class 岩浆 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '地形',
            名称: '岩浆',
            图标: entityContent($game).state.render.图标映射.岩浆,
            品质: 1,
            颜色索引: entityContent($game).data.效果名称编号映射.火焰,
            能否拾起: false,
            是否正常物品: false,
            阻碍怪物: false,
            效果描述: '灼热的岩浆，会持续扩散。',
            ...配置,
            数据: {
              倒计时: 999,
              爆炸时间: 999,
              扩散计数: 0,
              扩散间隔: 2,
              最大扩散距离: 2,
              当前扩散距离: 0,
              ...配置.数据,
            },
          });
          if (!entityContent($game).state.world.所有计时器.some((t) => t.唯一标识 === this.唯一标识)) {
            entityContent($game).state.world.所有计时器.push(this);
          }
        }

        更新倒计时() {
          return updateMagmaForRuntime($game, this);
        }
      },
    );
  });
}
