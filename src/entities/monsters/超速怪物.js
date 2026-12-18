/**
 * entities/monsters/超速怪物
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../application/entity-content-context.js';
export const id = 'entities/monsters/超速怪物';

export function install($game) {
  // Original statement 284, HTML line 11984
  $game.addInitializer(284, function () {
    $game.initialize(
      '超速怪物',
      class 超速怪物 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            图标: entityContent($game).state.render.图标映射.超速怪物,
            类型: '超速怪物',
            强化: 配置.强化 || false,
            掉落物: new (entityContent($game).types.时空罗盘)({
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
          this.加速范围 = 配置.加速范围 ?? 3;
          this.加速回合数 = 配置.加速回合数 ?? 2 + (配置.强化 ? 1 : 0);
        }
      },
    );
  });
}
