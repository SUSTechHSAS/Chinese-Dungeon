import { entityContent } from '../../../application/entity-content-context.js';
import {
  getElementalWandPorts,
  getElementalWandHelperPorts,
  getElementalWandWeaponMethods,
} from '../../../application/elemental-wands.js';
import { registerWeaponMethods } from '../../../application/weapon-domain.js';
import { registerLocalPlayerItemUse } from '../../../application/player-item-use.js';
import {
  electrifyLightningChainWater,
  findLightningChainTarget,
  useLightningChainWand,
} from '../../../features/items/elemental-wands.js';
import { formatSpecialWeaponTooltip } from '../../../ui/items/weapon-presentation.js';

/**
 * entities/items/weapons/闪电链法杖
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/weapons/闪电链法杖';

export function install($game) {
  // Original statement 381, HTML line 25032
  $game.addInitializer(381, function () {
    $game.initialize(
      '闪电链法杖',
      class 闪电链法杖 extends entityContent($game).types.武器类 {
        constructor(配置 = {}) {
          super({
            名称: '闪电链法杖',
            图标: entityContent($game).state.render.图标映射.闪电链法杖,
            品质: 3,
            基础攻击力: 7,
            冷却回合: 3,
            攻击范围: 3,
            耐久: 配置?.耐久 || 35,
            强化: 配置?.强化 || false,
            效果描述: '释放一道闪电链，攻击一个目标后弹射到附近其他敌人，每次弹射伤害递减。',
            攻击目标数: 1,
            不可破坏: 配置?.不可破坏 || false,
            附魔: 配置?.数据?.附魔 || [],
            数据: {
              最大弹射次数: 3 + (配置?.强化 ? 1 : 0),
              弹射范围: 3,
              伤害衰减系数: 0.7,
              ...配置.数据,
            },
          });
          registerLocalPlayerItemUse($game, this, 闪电链法杖.prototype.使用, 'actor-position');
        }

        使用(目标怪物列表, 目标路径, 使用者, actor) {
          return useLightningChainWand(
            actor,
            this,
            目标怪物列表,
            目标路径,
            使用者,
            getElementalWandPorts($game, actor, this),
          );
        }

        电击水面(中心X, 中心Y, 伤害, actor) {
          return electrifyLightningChainWater(
            actor,
            this,
            中心X,
            中心Y,
            伤害,
            getElementalWandPorts($game, actor, this),
          );
        }

        寻找下一个弹射目标(当前怪物, 已攻击集合, actor) {
          return findLightningChainTarget(
            this,
            当前怪物,
            已攻击集合,
            getElementalWandHelperPorts($game, this, actor),
          );
        }

        static {
          registerWeaponMethods($game, this, getElementalWandWeaponMethods($game, '闪电链法杖'));
        }

        获取提示() {
          return formatSpecialWeaponTooltip(
            this,
            () => super.获取提示(),
            (item) => [
              `最大弹射：${item.自定义数据.get('最大弹射次数')} 次`,
              `弹射范围：${item.自定义数据.get('弹射范围')} 格`,
              `伤害衰减：x${item.自定义数据.get('伤害衰减系数').toFixed(2)} /次`,
            ],
          );
        }
      },
    );
  });
}
