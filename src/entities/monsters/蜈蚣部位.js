/**
 * entities/monsters/蜈蚣部位
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../application/entity-content-context.js';
export const id = 'entities/monsters/蜈蚣部位';
import {
  damageLocalCentipedePart,
  removeLocalCentipedePart,
} from '../../application/monster-centipede-lifecycle.js';
import {
  moveLocalCentipedePart,
  tryLocalCentipedePartTurn,
} from '../../application/monster-centipede-movement.js';
import { attackLocalCentipedePart } from '../../application/monster-centipede-attack.js';

export function install($game) {
  // Original statement 285, HTML line 12007
  $game.addInitializer(285, function () {
    $game.initialize(
      '蜈蚣部位',
      class 蜈蚣部位 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            图标: '●',
            类型: '蜈蚣部位',
            基础生命值: 25,
            基础攻击力: 5,
            移动率: 1.0,
            掉落概率: 0,
            掉落物: new (entityContent($game).types.金币)({ 数量: 10 }),
            ...配置,
          });
          this.主体 = 配置.主体;
          this.跟随 = 配置.跟随;
          this.强化 = false;
          this.前置X = this.跟随 ? this.跟随.x : this.x;
          this.前置Y = this.跟随 ? this.跟随.y : this.y;
          this.阻碍怪物 = true;
          this.存档ID = 配置.存档ID || `centipede_${entityContent($game).state.game.prng.call(void 0)}`;
          this.基础颜色 = 配置.基础颜色 || '#FFFFFF';
        }

        执行移动() {
          return moveLocalCentipedePart($game, this);
        }

        受伤(伤害, 来源 = null) {
          damageLocalCentipedePart($game, this, 伤害);
        }

        移除自身(整体删除 = false) {
          removeLocalCentipedePart($game, this, 整体删除);
        }

        绘制血条(隐藏 = false) {}
        尝试移动() {
          return tryLocalCentipedePartTurn($game, this);
        }
        尝试攻击(actor) {
          return attackLocalCentipedePart($game, actor, this, () => super.尝试攻击(actor));
        }
      },
    );
  });
}
