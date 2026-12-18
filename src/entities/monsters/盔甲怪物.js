import { entityContent } from '../../application/entity-content-context.js';
import { addLocalPlayerMonsterDropBuffsForRuntime } from '../../application/monster-drop-buffs.js';
/**
 * entities/monsters/盔甲怪物
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/monsters/盔甲怪物';

export function install($game) {
  // Original statement 318, HTML line 18077
  $game.addInitializer(318, function () {
    $game.initialize(
      '盔甲怪物',
      class 盔甲怪物 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            图标: entityContent($game).state.render.图标映射.盔甲怪物,
            类型: '盔甲怪物',
            强化: 配置.强化 || false,
            掉落物: new (entityContent($game).types.钢制板甲)({
              数量: 1,
            }),
            掉落概率: 0.5,
            房间ID: 配置.房间ID || null,
            x: 配置.x || null,
            y: 配置.y || null,
            状态: 配置.状态 || entityContent($game).data.怪物状态.休眠,
            基础生命值: 配置.基础生命值 || 35,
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
