import { entityContent } from '../../../application/entity-content-context.js';
import { resolveArmorContext } from '../../../application/armor-domain.js';
import { touchShrub, retaliateShrub, removeShrub } from '../../../features/items/shrub-effects.js';
import { isWorldActor, scratchWorldActor } from '../../../application/actor-rules.js';

/**
 * entities/items/armor/灌木丛
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/armor/灌木丛';

export function install($game) {
  // Original statement 404, HTML line 27500
  $game.addInitializer(404, function () {
    $game.initialize(
      '灌木丛',
      class 灌木丛 extends entityContent($game).types.防御装备类 {
        constructor(配置 = {}) {
          super({
            类型: '地形',
            名称: '灌木丛',
            图标: entityContent($game).state.render.图标映射.灌木丛,
            品质: 1,
            颜色索引: 0,
            最大堆叠数量: 1,
            能否拾起: 配置.能否拾起 ?? false,
            是否正常物品: false,
            阻碍怪物: false,
            效果描述: '茂密的灌木。直接踩踏会受伤。只有用扫帚清理才可能获得。装备后获得荆棘效果。',
            防御力: 1,
            耐久: 40,
            原耐久: 40,
            ...配置,
            数据: {
              伤害: 2,
              反伤: 3 + (配置.强化 ? 2 : 0),
              ...配置.数据,
            },
          });
          if (!this.能否拾起) {
            this.类型 = '地形';
          } else {
            this.类型 = '防御装备';
          }
        }

        当被收集(进入者, actor = null) {
          if (this.能否拾起) return super.当被收集(进入者);
          // A shrub on the ground scratches whoever walked in: another player's body takes it.
          if (进入者 === '玩家' && isWorldActor($game, actor)) return scratchWorldActor($game, this, actor);
          return touchShrub(this, 进入者, resolveArmorContext(this, $game));
        }

        当被攻击(原始攻击力, 来源 = null) {
          const 最终伤害 = super.当被攻击(原始攻击力, 来源);
          retaliateShrub(this, 来源, resolveArmorContext(this, $game));
          return 最终伤害;
        }

        移除自身() {
          return removeShrub(this, resolveArmorContext(this, $game));
        }
      },
    );
  });
}
