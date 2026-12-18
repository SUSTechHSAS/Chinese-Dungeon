import { entityContent } from '../../application/entity-content-context.js';
import {
  initializeLocalPatrolDirection,
  tryLocalPatrolAttack,
  tryLocalPatrolMovement,
} from '../../application/monster-patrol.js';

export const id = 'entities/monsters/巡逻怪物';

export function install($game) {
  // Original statement 364, HTML line 23147
  $game.addInitializer(364, function () {
    $game.initialize(
      '巡逻怪物',
      class 巡逻怪物 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            图标: entityContent($game).state.render.图标映射.巡逻怪物,
            类型: '巡逻怪物',
            基础生命值: 40,
            基础攻击力: 20,
            掉落概率: 0,
            ...配置,
          });

          this.随机游走 = 配置.随机游走 ?? false;
          this.随机游走方向 = 配置.随机游走方向 || '';
          this.巡逻方向 = 配置.巡逻方向 || 'E';
          initializeLocalPatrolDirection($game, this);
        }

        初始巡逻() {
          return initializeLocalPatrolDirection($game, this);
        }

        尝试移动(actor) {
          return tryLocalPatrolMovement($game, actor, this);
        }

        尝试攻击(actor) {
          return tryLocalPatrolAttack($game, actor, this);
        }
      },
    );
  });
}
