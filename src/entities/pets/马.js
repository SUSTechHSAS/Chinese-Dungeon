import { entityContent } from '../../application/entity-content-context.js';
import { resolvePetManagementContext } from '../../application/pet-management.js';
import { growHorseHealth } from '../../features/pets/progression.js';

/**
 * entities/pets/马
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/pets/马';

export function install($game) {
  // Original statement 486, HTML line 34112
  $game.addInitializer(486, function () {
    $game.initialize(
      '马',
      class 马 extends entityContent($game).types.宠物 {
        constructor(配置 = {}) {
          super({
            名称: '马',
            图标: entityContent($game).state.render.图标映射.马,
            品质: 3,
            颜色索引: 5,
            饰品栏数量: 1,
            效果描述: '一匹可靠的骏马，自身移动速度快(2格)。装备后可以让你移动得更快。',
            基础攻击力: 4,
            基础防御力: 1,
            最大生命值: 60,
            ...配置,
          });
        }

        get 移动距离() {
          return super.移动距离 + 1;
        }

        升级() {
          const 升级成功 = super.升级();
          if (升级成功) {
            growHorseHealth(this, resolvePetManagementContext(this, $game));
          }
          return 升级成功;
        }
      },
    );
  });
}
