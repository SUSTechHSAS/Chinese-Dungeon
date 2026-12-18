import { entityContent } from '../../application/entity-content-context.js';
import { resolvePetSkillContext } from '../../application/pet-skills.js';
import { fireArcaneMissile, siphonMana } from '../../features/pets/species-skills.js';
import { resolvePetManagementContext } from '../../application/pet-management.js';
import { upgradeRandomPetSkill } from '../../features/pets/progression.js';

/**
 * entities/pets/小书魔
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/pets/小书魔';

export function install($game) {
  // Original statement 504, HTML line 35434
  $game.addInitializer(504, function () {
    $game.initialize(
      '小书魔',
      class 小书魔 extends entityContent($game).types.宠物 {
        constructor(配置 = {}) {
          super({
            名称: '小书魔',
            图标: entityContent($game).state.render.图标映射.小书魔,
            品质: 4,
            饰品栏数量: 4,
            效果描述: '它似乎对魔法卷轴有着天生的亲和力。',
            基础攻击力: 3,
            基础防御力: 1,
            最大生命值: 25,
            技能: [
              {
                名称: '奥术飞弹',
                等级: 1,
                描述: '攻击时有几率发射奥术飞弹，造成额外伤害。',
                时机: '攻击',
                索引: 0,
              },
              {
                名称: '法力汲取',
                等级: 1,
                描述: '受击时有几率从攻击者身上汲取法力，为主人恢复能量。',
                时机: '被攻击',
                索引: 1,
              },
            ],
            ...配置,
          });

          this.技能效果 = [
            (宠物, 目标怪物列表) => {
              fireArcaneMissile(宠物, 目标怪物列表, resolvePetSkillContext(宠物, $game));
            },
            (宠物, 来源) => {
              siphonMana(宠物, 来源, resolvePetSkillContext(宠物, $game));
            },
          ];
        }

        升级() {
          if (super.升级()) {
            const 技能列表 = this.自定义数据.get('技能');
            upgradeRandomPetSkill(this, 技能列表, resolvePetManagementContext(this, $game));
          }
        }
      },
    );
  });
}
