import { entityContent } from '../../../application/entity-content-context.js';
import {
  collectFireItemForRuntime,
  extinguishFireItemForRuntime,
  getFireItemColorForRuntime,
  initializeFireItemForRuntime,
  updateFireItemForRuntime,
} from '../../../application/fire-lifecycle.js';
import { getFireItemTooltip } from '../../../ui/items/fire-item-tooltip.js';
import { getEffectColorTableForRuntime } from '../../../application/item-presentation-context.js';

/**
 * entities/items/objects/火焰物品
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/objects/火焰物品';

export function install($game) {
  // Original statement 513, HTML line 36010
  $game.addInitializer(513, function () {
    $game.initialize(
      '火焰物品',
      class 火焰物品 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '地形', // 特殊类型，非普通物品
            名称: '火焰',
            图标: entityContent($game).state.render.图标映射.火焰,
            品质: 1, // 品质意义不大
            颜色索引: entityContent($game).data.效果名称编号映射.火焰, // 使用火焰效果的颜色索引
            最大堆叠数量: 1,
            能否拾起: true, // 必须为true 才能触发 当被收集 函数
            阻碍怪物: false, // 关键：不阻碍怪物
            是否正常物品: false, // 不参与常规掉落/交易
            是否为隐藏物品: false, // 在地图上可见
            效果描述: '灼热的火焰，触碰会被点燃。',
            数据: {
              倒计时: 配置.倒计时 ?? 10, // 默认存在10回合
              爆炸时间: 配置.倒计时 ?? 10, // 复用计时器接口
              火焰强度: 配置.火焰强度 ?? 3, // 每回合伤害
              火焰持续: 配置.火焰持续 ?? 3, // 施加给玩家的燃烧效果持续回合数
              光照范围: 配置.光照范围 ?? 2, // 照亮范围
              ...配置.数据, // 允许覆盖
            },
            ...配置, // 允许覆盖父类属性
          });
          initializeFireItemForRuntime($game, this, 配置);
        }

        // 火焰不能被主动使用
        使用() {
          return false;
        }

        // 玩家接触火焰时触发 (不能被收集，但会触发效果)
        当被收集(进入者, actor = null) {
          return collectFireItemForRuntime($game, this, 进入者, actor);
        }

        更新倒计时() {
          return updateFireItemForRuntime($game, this);
        }

        // 火焰熄灭 (代替原来的触发爆炸)
        熄灭() {
          return extinguishFireItemForRuntime($game, this);
        }

        获取提示() {
          return getFireItemTooltip(this);
        }

        获取火焰颜色() {
          return getFireItemColorForRuntime($game, this);
        }

        get 颜色表() {
          return getEffectColorTableForRuntime($game);
        }
      },
    );
  });
}
