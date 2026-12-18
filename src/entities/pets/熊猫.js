import { entityContent } from '../../application/entity-content-context.js';
import { resolvePetSkillContext } from '../../application/pet-skills.js';
import {
  throwBambooLeaf,
  triggerGoldenBell,
  absorbPandaOwnerDamage,
} from '../../features/pets/species-skills.js';
import { resolvePetCombatContext } from '../../application/pet-combat.js';
import { resolvePetManagementContext } from '../../application/pet-management.js';
import { upgradeRandomPetSkill } from '../../features/pets/progression.js';

/**
 * entities/pets/熊猫
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/pets/熊猫';

export function install($game) {
  // Original statement 487, HTML line 34145
  $game.addInitializer(487, function () {
    $game.initialize(
      '熊猫',
      class 熊猫 extends entityContent($game).types.宠物 {
        constructor(配置 = {}) {
          super({
            名称: '熊猫',
            图标: entityContent($game).state.render.图标映射.熊猫,
            品质: 3,
            颜色索引: 2,
            饰品栏数量: 2,
            效果描述: '来自神秘竹林的守护者，擅长竹叶飞刀和强力防御。',
            基础攻击力: 1,
            基础防御力: 2,
            最大生命值: 40,
            强化: 配置.强化 || false,
            技能: [
              {
                名称: '竹叶飞刀',
                等级: 1,
                描述: '投掷锋利的竹叶，对单个敌人造成伤害。伤害随技能等级提升。',
                时机: '攻击',
                索引: 0,
              },
              {
                名称: '金钟罩',
                等级: 1,
                描述: '受到攻击时有几率触发金钟罩，使攻击来源攻击力下降。抵挡比例随技能等级提升。',
                时机: '被攻击',
                索引: 1,
              },
            ],
            ...配置,
          });
          this.技能效果 = [
            function (宠物, 目标怪物列表) {
              throwBambooLeaf(宠物, 目标怪物列表, resolvePetSkillContext(宠物, $game));
            },
            function (宠物, 来源) {
              triggerGoldenBell(宠物, 来源, resolvePetSkillContext(宠物, $game));
            },
          ];
        }

        升级() {
          const 升级成功 = super.升级();
          if (升级成功) {
            const 技能列表 = this.自定义数据.get('技能');
            if (技能列表) {
              upgradeRandomPetSkill(this, 技能列表, resolvePetManagementContext(this, $game), true);
            }
          }
          return 升级成功;
        }

        当玩家被攻击(原始攻击力, 来源) {
          return absorbPandaOwnerDamage(this, 原始攻击力, 来源, resolvePetCombatContext(this, $game));
        }
      },
    );
  });
}
