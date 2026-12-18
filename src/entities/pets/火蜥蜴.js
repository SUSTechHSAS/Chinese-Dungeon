import { entityContent } from '../../application/entity-content-context.js';
import { resolvePetSkillContext } from '../../application/pet-skills.js';
import { rotateFireStaff, flameShockwave } from '../../features/pets/fire-skills.js';
import { resolvePetManagementContext } from '../../application/pet-management.js';
import { upgradeRandomPetSkill } from '../../features/pets/progression.js';

/**
 * entities/pets/火蜥蜴
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/pets/火蜥蜴';

export function install($game) {
  // Original statement 488, HTML line 34278
  $game.addInitializer(488, function () {
    $game.initialize(
      '火蜥蜴',
      class 火蜥蜴 extends entityContent($game).types.宠物 {
        constructor(配置 = {}) {
          super({
            名称: '火蜥蜴',
            图标: entityContent($game).state.render.图标映射.火蜥蜴,
            品质: 4,
            颜色索引: 4,
            饰品栏数量: 2,
            效果描述: '喷射旋转的火焰并能震开敌人。',
            基础攻击力: 6,
            基础防御力: 3,
            最大生命值: 40,
            技能: [
              {
                名称: '旋转火棍',
                等级: 1,
                描述: '向最近的敌人发射一道旋转的火焰路径，点燃路径上的所有敌人。',
                时机: '攻击',
                索引: 0,
              },
              {
                名称: '烈焰震击',
                等级: 1,
                描述: '释放火焰冲击波，将所有可见的敌人击退一格。',
                时机: '被攻击',
                索引: 1,
              },
            ],
            ...配置,
          });

          this.技能效果 = [
            (宠物, 目标怪物列表) => {
              rotateFireStaff(宠物, 目标怪物列表, resolvePetSkillContext(宠物, $game));
            },
            (宠物, 来源) => {
              flameShockwave(宠物, 来源, resolvePetSkillContext(宠物, $game));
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
