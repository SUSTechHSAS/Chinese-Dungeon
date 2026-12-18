import { entityContent } from '../../application/entity-content-context.js';
import { getLocalMonsterResurrectionPorts } from '../../application/monster-resurrection.js';
import { attackMonsterTransmuter } from '../../features/monsters/resurrection.js';

/**
 * entities/monsters/魔法师
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/monsters/魔法师';

export function install($game) {
  // Original statement 299, HTML line 14482
  $game.addInitializer(299, function () {
    $game.initialize(
      '魔法师',
      class 魔法师 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            图标: entityContent($game).state.render.图标映射.魔法师,
            类型: '魔法师',
            基础生命值: 40 + (配置.强化 ? 20 : 0),
            基础攻击力: 1,
            移动率: 0.6,
            掉落物: new (entityContent($game).types.附魔卷轴)({}),
            掉落概率: 0.25,
            攻击冷却: 5 + (配置.强化 ? -1 : 0),
            ...配置,
          });
          this.变形范围 = 配置.变形范围 ?? 4 + (配置.强化 ? 1 : 0);
          this.普通怪物类名列表 = [
            '怪物',
            '盔甲怪物',
            '敏捷怪物',
            '远攻怪物',
            '仙人掌怪物',
            '冰冻怪物',
            '大史莱姆怪物',
            '瞬移怪物',
            '伪装怪物',
            '腐蚀怪物',
            '盗贼怪物',
            '吸能怪物',
            '剧毒云雾怪物',
            '旋风怪物',
            '恐惧怪物',
            '超速怪物',
            '吸血鬼',
            '分裂怪物',
            '反弹怪物',
            '蜘蛛怪物',
          ];
        }

        尝试攻击() {
          const ports = getLocalMonsterResurrectionPorts($game);
          return attackMonsterTransmuter(ports.actor, this, ports, () => super.尝试攻击(ports.actor));
        }
      },
    );
  });
}
