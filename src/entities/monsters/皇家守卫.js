/**
 * entities/monsters/皇家守卫
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../application/entity-content-context.js';
import { getLocalMonsterRoyalGuardPorts } from '../../application/monster-royal-guard.js';
import {
  attackRoyalGuard,
  damageRoyalGuard,
  executeRoyalGuardSlash,
  executeRoyalGuardSummon,
  moveRoyalGuard,
  updateRoyalGuardSkillCooldown,
} from '../../features/monsters/royal-guard.js';
export const id = 'entities/monsters/皇家守卫';

export function install($game) {
  // Original statement 295, HTML line 13361
  $game.addInitializer(295, function () {
    $game.initialize(
      '皇家守卫',
      class 皇家守卫 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            图标: entityContent($game).state.render.图标映射.皇家守卫,
            类型: '皇家守卫',
            基础生命值: 120,
            基础攻击力: 10,
            移动率: 0.9,
            基础移动距离: 1,
            攻击冷却: 2,
            掉落概率: 0.2,
            掉落物: new (entityContent($game).types.秘银锁甲)({ 强化: true }),
            ...配置,
          });
          this.守护距离 = 3;
          this.独立 = 配置.独立 ?? false;

          this.闪避几率 = 0.25; // 25%的几率闪避攻击
          this.技能冷却 = {
            居合斩: 5,
            召唤: 8,
          };
          this.技能冷却剩余 = {
            居合斩: 2, // 初始冷却，避免开场就用
            召唤: 5,
          };
        }

        更新技能冷却() {
          updateRoyalGuardSkillCooldown(this);
        }

        尝试移动() {
          const ports = getLocalMonsterRoyalGuardPorts($game);
          moveRoyalGuard(ports.actor, this, ports, () => super.尝试移动(ports.actor));
        }

        // 修改：重构攻击AI以使用新技能
        尝试攻击() {
          const ports = getLocalMonsterRoyalGuardPorts($game);
          return attackRoyalGuard(ports.actor, this, ports, () => super.尝试攻击(ports.actor));
        }

        执行居合斩() {
          const ports = getLocalMonsterRoyalGuardPorts($game);
          return executeRoyalGuardSlash(ports.actor, this, ports);
        }

        执行召唤() {
          const ports = getLocalMonsterRoyalGuardPorts($game);
          return executeRoyalGuardSummon(ports.actor, this, ports);
        }

        // 修改：受伤时有几率闪避
        受伤(伤害, 来源 = null) {
          const ports = getLocalMonsterRoyalGuardPorts($game);
          return damageRoyalGuard(ports.actor, this, 伤害, 来源, ports, (amount, source) =>
            super.受伤(amount, source),
          );
        }
      },
    );
  });
}
