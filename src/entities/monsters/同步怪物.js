import { entityContent } from '../../application/entity-content-context.js';
import { moveLocalSynchronizedMonster } from '../../application/monster-synchronized-movement.js';
/**
 * entities/monsters/同步怪物
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/monsters/同步怪物';

export function install($game) {
  // Original statement 365, HTML line 23376
  $game.addInitializer(365, function () {
    $game.initialize(
      '同步怪物',
      class 同步怪物 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            图标: entityContent($game).state.render.图标映射.同步怪物,
            类型: '同步怪物',
            基础生命值: 40,
            基础攻击力: 6,
            掉落概率: 0,
            ...配置,
          });
        }

        尝试移动(actor) {
          return moveLocalSynchronizedMonster($game, actor, this);
        }
      },
    );
  });
}
