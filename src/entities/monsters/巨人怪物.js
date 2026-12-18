/**
 * entities/monsters/巨人怪物
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../application/entity-content-context.js';
import { shouldTickWorldSurvivalMonster } from '../../application/world-survival-stone.js';
import { getLocalMonsterGiantPorts } from '../../application/monster-giant.js';
import { damageGiant } from '../../features/monsters/giant-damage.js';
import { attackGiantProjectile } from '../../features/monsters/giant-projectile.js';
import {
  findGiantKnockbackPosition,
  findGiantPath,
  moveGiant,
  restoreGiantBackground,
  saveGiantFootprint,
} from '../../features/monsters/giant-spatial.js';
export const id = 'entities/monsters/巨人怪物';

export function install($game) {
  // Original statement 292, HTML line 12912
  $game.addInitializer(292, function () {
    $game.initialize(
      '巨人怪物',
      class 巨人怪物 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            图标: entityContent($game).state.render.图标映射.巨人怪物,
            类型: '巨人怪物',
            基础生命值: 80 + (配置.强化 ? 80 : 0),
            基础攻击力: 10 + (配置.强化 ? 6 : 0),
            移动率: 0.5,
            掉落概率: 1.0,
            掉落物: new (entityContent($game).types.大地猛击锤)({}),
            基础攻击范围: 1,
            基础移动距离: 1,
            攻击冷却: 3,
            ...配置,
          });
          this.部位列表 = [
            new (entityContent($game).types.巨人部位)({ 主体: this }),
            new (entityContent($game).types.巨人部位)({ 主体: this }),
            new (entityContent($game).types.巨人部位)({ 主体: this }),
          ];
          this.部位偏移 = [
            { dx: 1, dy: 0 },
            { dx: 0, dy: 1 },
            { dx: 1, dy: 1 },
          ];
          this.覆盖的单元格状态 = [null, null, null, null];
        }

        恢复背景类型() {
          if (shouldTickWorldSurvivalMonster($game, this) === false) return;
          const ports = getLocalMonsterGiantPorts($game);
          return restoreGiantBackground(ports.actor, this, ports);
        }

        保存新位置类型(目标X, 目标Y) {
          if (shouldTickWorldSurvivalMonster($game, this) === false) return;
          const ports = getLocalMonsterGiantPorts($game);
          return saveGiantFootprint(ports.actor, this, 目标X, 目标Y, ports);
        }
        计算路径(目标X, 目标Y) {
          if (shouldTickWorldSurvivalMonster($game, this) === false) return null;
          const ports = getLocalMonsterGiantPorts($game);
          return findGiantPath(ports.actor, this, 目标X, 目标Y, ports);
        }
        尝试移动() {
          if (shouldTickWorldSurvivalMonster($game, this) === false) return;
          const ports = getLocalMonsterGiantPorts($game);
          return moveGiant(ports.actor, this, ports);
        }

        尝试攻击() {
          if (shouldTickWorldSurvivalMonster($game, this) === false) return false;
          const ports = getLocalMonsterGiantPorts($game, this);
          return attackGiantProjectile(ports.actor, this, ports);
        }

        计算巨人最大甩飞位置(起始X, 起始Y, 方向DX, 方向DY, 最大距离) {
          if (shouldTickWorldSurvivalMonster($game, this) === false) return { x: 起始X, y: 起始Y };
          const ports = getLocalMonsterGiantPorts($game);
          return findGiantKnockbackPosition(ports.actor, this, 起始X, 起始Y, 方向DX, 方向DY, 最大距离, ports);
        }

        受伤(伤害, 来源 = null) {
          if (shouldTickWorldSurvivalMonster($game, this) === false) return;
          const ports = getLocalMonsterGiantPorts($game, this, 来源);
          return damageGiant(ports.actor, this, 伤害, 来源, ports);
        }
      },
    );
  });
}
