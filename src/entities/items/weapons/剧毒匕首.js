import { entityContent } from '../../../application/entity-content-context.js';
import { resolveWeaponScope } from '../../../application/weapon-domain.js';
import { usePoisonDagger } from '../../../features/combat/poison-dagger.js';
import { formatSpecialWeaponTooltip } from '../../../ui/items/weapon-presentation.js';

/**
 * entities/items/weapons/剧毒匕首
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/weapons/剧毒匕首';

export function install($game) {
  // Original statement 378, HTML line 24312
  $game.addInitializer(378, function () {
    $game.initialize(
      '剧毒匕首',
      class 剧毒匕首 extends entityContent($game).types.武器类 {
        constructor(配置 = {}) {
          super({
            名称: '剧毒匕首',
            图标: entityContent($game).state.render.图标映射.剧毒匕首,
            品质: 1,
            基础攻击力: 3,
            冷却回合: 2,
            攻击范围: 1,
            耐久: 配置?.耐久 || 90,
            强化: 配置?.强化 || false,
            效果描述: '攻击附加可叠加的中毒效果，持续造成伤害。',
            攻击目标数: 1,
            不可破坏: 配置?.不可破坏 || false,
            附魔: 配置?.数据?.附魔 || [],
            数据: {
              中毒强度: 2 + (配置?.强化 ? 1 : 0),
              中毒持续时间: 5,
              ...配置.数据,
            },
          });
        }

        使用(目标怪物列表, 目标路径, 使用者 = undefined) {
          const scope = resolveWeaponScope(this, $game);
          if (使用者 === undefined) 使用者 = scope.ports.getPlayer();
          return usePoisonDagger(this, 目标怪物列表, 使用者, scope);
        }

        获取提示() {
          return formatSpecialWeaponTooltip(
            this,
            () => super.获取提示(),
            (item) => [
              `毒性：${item.自定义数据.get('中毒强度')}点/回合`,
              `持续：${item.自定义数据.get('中毒持续时间')}回合`,
            ],
          );
        }
      },
    );
  });
}
