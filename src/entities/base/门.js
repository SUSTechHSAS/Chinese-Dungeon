import { entityContent } from '../../application/entity-content-context.js';
import { markLocalDoorUnlockTarget, tryUnlockDoorForRuntime } from '../../application/door-interaction.js';
import { createItemIdentityWithRuntime } from '../../application/item-cloning.js';

/**
 * entities/base/门
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/base/门';

export function install($game) {
  // Original statement 280, HTML line 9827
  $game.addInitializer(280, function () {
    $game.initialize(
      '门',
      class 门 {
        constructor(配置) {
          this.唯一标识 = createItemIdentityWithRuntime($game);
          this.类型 = '门'; //常驻类型
          this.是否上锁 = false;
          this.房间ID = 配置.关联房间ID;
          this.所在位置 = 配置.位置; // {x, y}

          // 自动注册到全局列表
          entityContent($game).state.world.门实例列表.set(this.唯一标识, this); // 注册逻辑
          markLocalDoorUnlockTarget($game, this, 门.prototype);
        }

        尝试解锁(actor = null, 玩家背包 = undefined) {
          return tryUnlockDoorForRuntime($game, this, actor, 玩家背包);
        }
      },
    );
  });
}
