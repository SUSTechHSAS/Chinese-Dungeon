import { entityContent } from '../../../application/entity-content-context.js';
import {
  getElementalWandPorts,
  getElementalWandWeaponMethods,
} from '../../../application/elemental-wands.js';
import { registerWeaponMethods } from '../../../application/weapon-domain.js';
import { registerLocalPlayerItemUse } from '../../../application/player-item-use.js';
import { useFrostWand } from '../../../features/items/elemental-wands.js';
import { formatSpecialWeaponTooltip } from '../../../ui/items/weapon-presentation.js';

/**
 * entities/items/weapons/冰霜法杖
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/weapons/冰霜法杖';

export function install($game) {
  // Original statement 353, HTML line 21940
  $game.addInitializer(353, function () {
    $game.initialize(
      '冰霜法杖',
      class 冰霜法杖 extends entityContent($game).types.武器类 {
        constructor(配置 = {}) {
          super({
            名称: '冰霜法杖',
            图标: entityContent($game).state.render.图标映射.冰霜法杖,
            品质: 2,
            基础攻击力: 6,
            冷却回合: 7,
            攻击范围: 3,
            耐久: 配置?.耐久 || 45,
            强化: 配置?.强化 || false,
            效果描述: '释放一圈冰霜能量，对范围内的敌人造成伤害并有几率冻结。',
            攻击目标数: 99,
            不可破坏: 配置?.不可破坏 || false,
            附魔: 配置?.数据?.附魔 || [],
            数据: {
              冻结几率: 0.75 + (配置?.强化 ? 0.15 : 0),
              冻结回合: 2,
              ...配置.数据,
            },
          });
          registerLocalPlayerItemUse($game, this, 冰霜法杖.prototype.使用, 'actor-position');
        }

        使用(目标怪物列表, 目标路径, 使用者, actor) {
          return useFrostWand(
            actor,
            this,
            目标怪物列表,
            目标路径,
            使用者,
            getElementalWandPorts($game, actor, this),
          );
        }

        static {
          registerWeaponMethods($game, this, getElementalWandWeaponMethods($game, '冰霜法杖'));
        }

        获取提示() {
          return formatSpecialWeaponTooltip(
            this,
            () => super.获取提示(),
            (item) => [
              `冻结几率：${(item.自定义数据.get('冻结几率') * 100).toFixed(0)}% (${item.自定义数据.get(
                '冻结回合',
              )}回合)`,
            ],
          );
        }
      },
    );
  });
}
