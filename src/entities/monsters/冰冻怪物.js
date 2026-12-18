import { entityContent } from '../../application/entity-content-context.js';
import { getLocalMonsterSpecialEffectsPorts } from '../../application/monster-special-effects.js';
import { addLocalPlayerMonsterDropBuffsForRuntime } from '../../application/monster-drop-buffs.js';
import {
  attackFreezingMonster,
  isFreezingMonsterPositionValid,
  receiveFreezingMonsterEffect,
} from '../../features/monsters/special-effects.js';
/**
 * entities/monsters/冰冻怪物
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/monsters/冰冻怪物';

export function install($game) {
  // Original statement 322, HTML line 18193
  $game.addInitializer(322, function () {
    $game.initialize(
      '冰冻怪物',
      class 冰冻怪物 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            图标: entityContent($game).state.render.图标映射.冰冻怪物,
            类型: '冰冻怪物',
            掉落物: new (entityContent($game).types.冰盾)({
              数量: 1,
            }),
            掉落概率: 配置.掉落概率 || 0.3,
            房间ID: 配置.房间ID || null,
            x: 配置.x || null,
            y: 配置.y || null,
            状态: 配置.状态 || entityContent($game).data.怪物状态.休眠,
            强化: 配置.强化 || false,
            基础生命值: 配置.基础生命值 || 23,
            基础攻击力: 配置.基础攻击力 || 3,
            移动率: 配置.移动率 || 0.7,
            基础攻击范围: 1,
            跟踪距离: 25,
            攻击冷却: 4,
            ...配置,
          });
          if (this.掉落物) {
            addLocalPlayerMonsterDropBuffsForRuntime($game, this.掉落物);
          }
        }
        位置合法(x, y) {
          const ports = getLocalMonsterSpecialEffectsPorts($game);
          return isFreezingMonsterPositionValid(this, x, y, ports, (positionX, positionY) =>
            super.位置合法(positionX, positionY),
          );
        }
        尝试攻击() {
          const ports = getLocalMonsterSpecialEffectsPorts($game);
          return attackFreezingMonster(ports.actor, this, ports, () => super.尝试攻击(ports.actor));
        }
        获得效果(状态效果) {
          const ports = getLocalMonsterSpecialEffectsPorts($game);
          return receiveFreezingMonsterEffect(this, 状态效果, ports);
        }
      },
    );
  });
}
