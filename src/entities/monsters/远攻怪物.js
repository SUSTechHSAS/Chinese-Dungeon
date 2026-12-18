import { entityContent } from '../../application/entity-content-context.js';
import { addLocalPlayerMonsterDropBuffsForRuntime } from '../../application/monster-drop-buffs.js';
/**
 * entities/monsters/远攻怪物
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/monsters/远攻怪物';

export function install($game) {
  // Original statement 320, HTML line 18122
  $game.addInitializer(320, function () {
    $game.initialize(
      '远攻怪物',
      class 远攻怪物 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            图标: entityContent($game).state.render.图标映射.远攻怪物,
            类型: '远攻怪物',
            掉落物: new (entityContent($game).types.橡木法杖)({
              数量: 1,
            }),
            掉落概率: 0.3,
            房间ID: 配置.房间ID || null,
            x: 配置.x || null,
            y: 配置.y || null,
            状态: 配置.状态 || entityContent($game).data.怪物状态.休眠,
            强化: 配置.强化 || false,
            基础生命值: 配置.基础生命值 || 35,
            基础攻击力: 配置.基础攻击力 || 3,
            移动率: 配置.移动率 || 0.7,
            基础攻击范围: 3,
            跟踪距离: 25,
            ...配置,
          });
          if (this.掉落物) {
            addLocalPlayerMonsterDropBuffsForRuntime($game, this.掉落物);
          }
        }
      },
    );
  });
}
