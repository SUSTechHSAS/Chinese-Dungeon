import { entityContent } from '../../../application/entity-content-context.js';
import { resolveFirearmContext } from '../../../application/coin-firearms.js';
import { useSniper } from '../../../features/combat/sniper-workflow.js';

/**
 * entities/items/weapons/狙击金币枪
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/weapons/狙击金币枪';

export function install($game) {
  // Original statement 424, HTML line 29186
  $game.addInitializer(424, function () {
    $game.initialize(
      '狙击金币枪',
      class 狙击金币枪 extends entityContent($game).types.武器类 {
        constructor(配置 = {}) {
          super({
            名称: '狙击金币枪',
            图标: entityContent($game).state.render.图标映射.狙击金币枪,
            品质: 3,
            基础攻击力: 10,
            冷却回合: 2,
            攻击范围: 99,
            耐久: 配置?.耐久 || 25,
            强化: 配置?.强化 || false,
            效果描述: '消耗3金币，朝点击位置的怪物发射一枚可穿透墙体的子弹。对瞬移怪物必定命中。',
            攻击目标数: 1,
            数据: {
              金币消耗: 3,
              ...配置.数据,
            },
          });
        }

        使用(目标怪物列表, 目标路径, 使用者 = undefined) {
          const scope = resolveFirearmContext(this, $game, 'sniper');
          if (使用者 === undefined) 使用者 = scope.actor.position;
          return useSniper(scope, 使用者);
        }
      },
    );
  });
}
