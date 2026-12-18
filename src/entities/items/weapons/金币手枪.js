import { entityContent } from '../../../application/entity-content-context.js';
import { continueFirearmContext, resolveFirearmContext } from '../../../application/coin-firearms.js';
import { registerWeaponMethods } from '../../../application/weapon-domain.js';
import { useCoinPistol, findCoinPistolTarget } from '../../../features/combat/coin-pistol.js';

/**
 * entities/items/weapons/金币手枪
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/weapons/金币手枪';

export function install($game) {
  // Original statement 401, HTML line 26937
  $game.addInitializer(401, function () {
    $game.initialize(
      '金币手枪',
      class 金币手枪 extends entityContent($game).types.武器类 {
        constructor(配置 = {}) {
          super({
            名称: '金币手枪',
            图标: entityContent($game).state.render.图标映射.金币手枪,
            品质: 3,
            颜色索引: 2,
            效果描述: '发射直线子弹，中弹怪物会麻木，每发消耗2金币。',
            基础攻击力: 1,
            冷却回合: 1,
            攻击范围: 40,
            耐久: 配置.耐久 || 75,
            强化: 配置.强化 || false,
            不可破坏: 配置.不可破坏 || false,
            数据: {
              金币消耗: 2,
            },
          });
        }
        使用(目标怪物列表, 目标路径, 使用者 = undefined) {
          const scope = resolveFirearmContext(this, $game, 'pistol');
          if (使用者 === undefined) 使用者 = scope.actor.position;
          return useCoinPistol(scope, 使用者, () => super.使用);
        }

        寻找直线目标() {
          return findCoinPistolTarget(resolveFirearmContext(this, $game, 'pistol'));
        }

        static {
          registerWeaponMethods($game, this, {
            使用: (scope, _targets, _paths, user) =>
              useCoinPistol(
                continueFirearmContext(scope, $game, 'pistol'),
                user ?? scope.actor.position,
                () => Reflect.get(Object.getPrototypeOf(this.prototype), '使用', scope.item),
              ),
            寻找直线目标: (scope) => findCoinPistolTarget(continueFirearmContext(scope, $game, 'pistol')),
          });
        }
      },
    );
  });
}
