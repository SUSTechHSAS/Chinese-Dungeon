import { entityContent } from '../../../application/entity-content-context.js';
import { getThiefHandPorts } from '../../../application/thief-hand.js';
import { registerLocalPlayerItemUse } from '../../../application/player-item-use.js';
import { registerWeaponMethods, resolveWeaponScope } from '../../../application/weapon-domain.js';
import { useThiefHand } from '../../../features/items/thief-hand.js';

/**
 * entities/items/weapons/神偷手
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/weapons/神偷手';

export function install($game) {
  // Original statement 396, HTML line 26472
  $game.addInitializer(396, function () {
    $game.initialize(
      '神偷手',
      class 神偷手 extends entityContent($game).types.武器类 {
        constructor(配置 = {}) {
          super({
            名称: '神偷手',
            图标: entityContent($game).state.render.图标映射.神偷手,
            品质: 3,
            颜色索引: 2,
            基础攻击力: 0,
            冷却回合: 15 - (配置.强化 ? 5 : 0),
            攻击范围: 3,
            耐久: 15 + (配置.强化 ? 10 : 0),
            原耐久: 15 + (配置.强化 ? 10 : 0),
            效果描述: '对近处的敌人施展妙手空空之术。',
            攻击目标数: 1,
            数据: {
              能量消耗: 60 - (配置.强化 ? 20 : 0),
              怪物偷窃成功率: 0.7 + (配置.强化 ? 0.2 : 0),
              商人偷窃成功率: 0.4 + (配置.强化 ? 0.15 : 0),
            },
            ...配置,
          });
          registerLocalPlayerItemUse($game, this, 神偷手.prototype.使用, 'actor-position');
        }

        // The registered local use passes the position third and the actor fourth, like every other
        // actor-position weapon; reading the actor from the third slot made every use throw.
        使用(目标怪物列表, 目标路径, 使用者, actor) {
          const scope = resolveWeaponScope(this, $game);
          const ports = getThiefHandPorts($game, actor, scope);
          return useThiefHand(ports.scope ?? scope, actor, this, ports);
        }

        get 攻击力() {
          return 0;
        }

        static {
          registerWeaponMethods($game, this, {
            使用: (scope) => {
              const ports = getThiefHandPorts($game, scope.actor, scope);
              return useThiefHand(ports.scope ?? scope, scope.actor, scope.item, ports);
            },
          });
        }
      },
    );
  });
}
