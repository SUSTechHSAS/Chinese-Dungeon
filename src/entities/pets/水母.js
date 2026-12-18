import { entityContent } from '../../application/entity-content-context.js';
import { resolvePetSkillContext } from '../../application/pet-skills.js';
import { distortSpace, controlMonsterMind } from '../../features/pets/species-skills.js';
import { resolvePetManagementContext } from '../../application/pet-management.js';
import { upgradeRandomPetSkill } from '../../features/pets/progression.js';

/**
 * entities/pets/水母
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/pets/水母';

export function install($game) {
  // Original statement 492, HTML line 34550
  $game.addInitializer(492, function () {
    $game.initialize(
      '水母',
      class 水母 extends entityContent($game).types.宠物 {
        constructor(配置 = {}) {
          super({
            名称: '水母',
            图标: entityContent($game).state.render.图标映射.水母,
            品质: 4,
            颜色索引: 3,
            饰品栏数量: 3,
            效果描述: '来自虚空的神秘生物，可以扭曲空间，并拥有强大的精神控制力。',
            基础攻击力: 2,
            基础防御力: 2,
            最大生命值: 30,
            强化: 配置.强化 || false,
            技能: [
              {
                名称: '空间扭曲',
                等级: 1,
                描述: '被攻击时有几率扭曲空间，使攻击者传送回其原始位置。',
                时机: '被攻击',
                索引: 0,
              },
              {
                名称: '精神控制',
                等级: 1,
                描述: '攻击时有几率魅惑一个敌人，使其在短时间内为你作战。',
                时机: '攻击',
                索引: 1,
              },
            ],
            ...配置,
          });
          this.技能效果 = [
            function (宠物, 来源) {
              distortSpace(宠物, 来源, resolvePetSkillContext(宠物, $game));
            },
            function (宠物, 目标怪物列表) {
              controlMonsterMind(宠物, 目标怪物列表, resolvePetSkillContext(宠物, $game));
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
      },
    );
  });
}
