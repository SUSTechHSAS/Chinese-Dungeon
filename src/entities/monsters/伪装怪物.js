/**
 * entities/monsters/伪装怪物
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../application/entity-content-context.js';
import { getLocalMonsterDisguisePorts } from '../../application/monster-disguise.js';
import {
  attackDisguisedMonster,
  damageDisguisedMonster,
  moveDisguisedMonster,
  revealDisguisedMonster,
} from '../../features/monsters/disguise.js';
import { drawDisguisedMonsterHealthBar } from '../../ui/disguised-monster.js';
export const id = 'entities/monsters/伪装怪物';

export function install($game) {
  // Original statement 314, HTML line 17523
  $game.addInitializer(314, function () {
    $game.initialize(
      '伪装怪物',
      class 伪装怪物 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          const 伪装物品列表 = [
            { 图标: entityContent($game).state.render.图标映射.药水, 名称: '药水' },
            { 图标: entityContent($game).state.render.图标映射.卷轴, 名称: '卷轴' },
            { 图标: entityContent($game).state.render.图标映射.金币, 名称: '金币' },
          ];
          let 伪装 =
            伪装物品列表[Math.floor(entityContent($game).state.game.prng.call(void 0) * 伪装物品列表.length)];

          if (配置.伪装成) {
            伪装 = {
              图标: entityContent($game).state.render.图标映射[配置.伪装成],
              名称: 配置.伪装成,
            };
          }

          super({
            类型: '伪装怪物',
            图标: entityContent($game).state.render.图标映射.伪装怪物,
            基础生命值: 30 + (配置.强化 ? 10 : 0),
            基础攻击力: 7 + (配置.强化 ? 3 : 0),
            移动率: 0, // 初始不动
            掉落物: new (entityContent($game).types.隐身药水)({}),
            掉落概率: 0.9,
            基础攻击范围: 1,
            ...配置,
          });
          this.伪装状态 = true;
          this.图标 = 配置.图标 ?? 伪装.图标;
          this.触发距离 = 配置.触发距离 ?? 1;
          this.偷袭伤害 = 配置.偷袭伤害 ?? 12 + (配置.强化 ? 8 : 0);
        }
        尝试移动() {
          const ports = getLocalMonsterDisguisePorts($game);
          moveDisguisedMonster(
            ports.actor,
            this,
            ports,
            () => super.尝试移动(ports.actor),
            () => this.解除伪装(),
          );
        }

        解除伪装() {
          const ports = getLocalMonsterDisguisePorts($game);
          revealDisguisedMonster(ports.actor, this, ports);
        }

        绘制血条(隐藏血条 = false) {
          drawDisguisedMonsterHealthBar(this, 隐藏血条, () => super.绘制血条(隐藏血条));
        }

        尝试攻击() {
          const ports = getLocalMonsterDisguisePorts($game);
          return attackDisguisedMonster(ports.actor, this, ports, () => super.尝试攻击(ports.actor));
        }

        受伤(伤害, 来源 = null) {
          const ports = getLocalMonsterDisguisePorts($game);
          damageDisguisedMonster(
            ports.actor,
            this,
            ports,
            () => this.解除伪装(),
            (damage, source) => super.受伤(damage, source),
            伤害,
            来源,
          );
        }
      },
    );
  });
}
