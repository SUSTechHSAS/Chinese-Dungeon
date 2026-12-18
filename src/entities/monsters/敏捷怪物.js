/**
 * entities/monsters/敏捷怪物
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../application/entity-content-context.js';
export const id = 'entities/monsters/敏捷怪物';

export function install($game) {
  // Original statement 319, HTML line 18099
  $game.addInitializer(319, function () {
    $game.initialize(
      '敏捷怪物',
      class 敏捷怪物 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            基础移动距离: 3,
            跟踪距离: 40,
            图标: entityContent($game).state.render.图标映射.敏捷怪物,
            类型: '敏捷怪物',
            强化: 配置.强化 || false,
            掉落物: new (entityContent($game).types.迅捷卷轴)({
              数量: 1,
            }),
            掉落概率: 0.3,
            房间ID: 配置.房间ID || null,
            x: 配置.x || null,
            y: 配置.y || null,
            状态: 配置.状态 || entityContent($game).data.怪物状态.休眠,
            基础生命值: 配置.基础生命值 || 28,
            基础攻击力: 配置.基础攻击力 || 4,
            移动率: 配置.移动率 || 0.85,
            ...配置,
          });
        }
      },
    );
  });
}
