import { entityContent } from '../../application/entity-content-context.js';
import { chooseLocalArchmageEscapeTarget } from '../../application/monster-archmage-escape.js';
import { attackArchmageNormally, attemptArchmageAttack } from '../../features/monsters/archmage-attack.js';
import { getLocalMonsterArchmageAttackPorts } from '../../application/monster-archmage-attack.js';
import { castArchmageFireball, castArchmageFrost } from '../../features/monsters/archmage-spells.js';
import { getLocalMonsterArchmageSpellPorts } from '../../application/monster-archmage-spells.js';
import { castArchmageSummon } from '../../features/monsters/archmage-summon.js';
import { getLocalMonsterArchmageSummonPorts } from '../../application/monster-archmage-summon.js';
import { castArchmageTeleport } from '../../features/monsters/archmage-teleport.js';
import { getLocalMonsterArchmageTeleportPorts } from '../../application/monster-archmage-teleport.js';
import {
  castLocalArchmageClone,
  castLocalArchmageInvisibility,
  moveLocalArchmageWhileInvisible,
} from '../../application/monster-archmage-evasion.js';
import { damageLocalArchmage } from '../../application/monster-archmage-damage.js';
/**
 * entities/monsters/大魔法师
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/monsters/大魔法师';

export function install($game) {
  // Original statement 300, HTML line 14558
  $game.addInitializer(300, function () {
    $game.initialize(
      '大魔法师',
      class 大魔法师 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            图标: entityContent($game).state.render.图标映射.大魔法师,
            类型: '大魔法师',
            房间ID: 配置.房间ID || null,
            x: 配置.x || null,
            y: 配置.y || null,
            状态: 配置.状态 || entityContent($game).data.怪物状态.活跃,
            基础生命值: 配置.基础生命值 || 80,
            基础攻击力: 配置.基础攻击力 || 8,
            强化: 配置.强化 || false,
            移动率: 配置.移动率 || 0.8,
            基础攻击范围: 4,
            跟踪距离: 20,
            攻击冷却: 3,
            受伤冻结回合: 1,
            掉落物: new (entityContent($game).types.真言卷轴)({
              品质: 4,
              已解锁: true,
              强化: true,
            }),
            掉落概率: 1,
            残血逃跑: false,
            ...配置,
          });
          this.当前生命值 = 配置.当前生命值 || this.生命值;
          this.技能冷却 = {
            隐身术: 0,
            分身术: 0,
            火球术: 0,
            冰冻术: 0,
            传送术: 0,
            召唤术: 0,
          };
          this.每回合恢复量 = 配置.每回合恢复量 ?? 2;
          this.隐身中 = false;
          this.逃离目标 = null;
          this.原始移动距离 = this.基础移动距离;
          this.isClone = false;
          this.隐身提示间隔 = 2;
          this.隐身提示计数 = 0;
        }

        尝试移动(actor) {
          if (this.隐身中) {
            moveLocalArchmageWhileInvisible($game, actor, this, 大魔法师);
            return;
          }

          if (this.当前生命值 <= 0) return;
          super.尝试移动(actor);

          this.绘制血条();
        }

        选择逃离目标(_目标X, _目标Y, _范围, actor) {
          return chooseLocalArchmageEscapeTarget($game, actor, this);
        }

        隐身移动(actor) {
          return moveLocalArchmageWhileInvisible($game, actor, this, 大魔法师);
        }

        尝试攻击(actor) {
          return attemptArchmageAttack(
            actor,
            this,
            getLocalMonsterArchmageAttackPorts($game, actor, 大魔法师),
          );
        }
        普通攻击(actor) {
          return attackArchmageNormally(
            actor,
            this,
            getLocalMonsterArchmageAttackPorts($game, actor, 大魔法师),
          );
        }

        召唤术(actor) {
          return castArchmageSummon(actor, this, getLocalMonsterArchmageSummonPorts($game, actor, 大魔法师));
        }

        隐身术(actor) {
          return castLocalArchmageInvisibility($game, actor, this, 大魔法师);
        }

        分身术(actor) {
          return castLocalArchmageClone($game, actor, this, 大魔法师);
        }

        火球术(actor) {
          return castArchmageFireball(actor, this, getLocalMonsterArchmageSpellPorts($game, actor));
        }

        冰冻术(actor) {
          return castArchmageFrost(actor, this, getLocalMonsterArchmageSpellPorts($game, actor));
        }
        传送术(actor) {
          return castArchmageTeleport(
            actor,
            this,
            getLocalMonsterArchmageTeleportPorts($game, actor, 大魔法师),
          );
        }
        受伤(伤害, 来源 = null) {
          return damageLocalArchmage($game, this, 伤害, 来源);
        }

        更新技能冷却() {
          for (const 技能 in this.技能冷却) {
            if (this.技能冷却[技能] > 0) {
              this.技能冷却[技能]--;
            }
          }
        }
        绘制血条(隐藏血条 = false) {
          if (this.隐身中) {
            return;
          }
          super.绘制血条(隐藏血条);
        }
      },
    );
  });
}
