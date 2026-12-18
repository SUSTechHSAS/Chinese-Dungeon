import { entityContent } from '../../../application/entity-content-context.js';
import { continueMobilityScope, resolveMobilityScope } from '../../../application/item-mobility.js';
import { registerWeaponMethods } from '../../../application/weapon-domain.js';
import { useGrappleItem, startItemGrapple } from '../../../features/player/item-mobility.js';

/**
 * entities/items/weapons/钩索
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/weapons/钩索';

export function install($game) {
  // Original statement 469, HTML line 32311
  $game.addInitializer(469, function () {
    $game.initialize(
      '钩索',
      class 钩索 extends entityContent($game).types.武器类 {
        constructor(配置 = {}) {
          const 强化 = 配置?.强化 === true;
          super({
            类型: '工具',
            名称: '钩索',
            图标: entityContent($game).state.render.图标映射.钩索,
            品质: 3,
            基础攻击力: 0,
            最大堆叠数量: 1,
            效果描述: '向你上次移动的方向发射钩索，将你拉向墙壁。',
            强化,
            攻击范围: 0,
            攻击目标数: 0,
            ...配置,
            // Debug tools often supply only a few custom-data fields. Preserve the
            // grapple's native defaults before applying those intentional overrides.
            数据: {
              冷却回合: 5 - (强化 ? 2 : 0),
              攻击范围: 30 + (强化 ? 20 : 0),
              耐久: 50 + (强化 ? 25 : 0),
              原耐久: 50 + (强化 ? 25 : 0),
              冷却剩余: 0,
              ...配置?.数据,
            },
          });
        }
        使用() {
          return useGrappleItem(resolveMobilityScope(this, $game, 'grapple'));
        }
        开始高速移动(路径) {
          return startItemGrapple(resolveMobilityScope(this, $game, 'grapple-move'), 路径);
        }
        get 最终攻击范围() {
          return this.自定义数据.get('攻击范围');
        }
        static {
          registerWeaponMethods($game, this, {
            使用: (scope) => useGrappleItem(continueMobilityScope(scope, $game, 'grapple')),
            开始高速移动: (scope, path) =>
              startItemGrapple(continueMobilityScope(scope, $game, 'grapple-move'), path),
          });
        }
      },
    );
  });
}
