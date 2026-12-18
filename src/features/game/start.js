import { startLocalGame } from '../../application/game-start.js';

/**
 * features/game/start
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'features/game/start';

export function install($game) {
  // Original statement 861, HTML line 54826
  $game.defineFunction(
    '启动游戏',
    async function 启动游戏(actor, 存档数据 = null, 是否是创意关卡 = false, 种子 = null, 职业 = null) {
      return startLocalGame($game, actor, 存档数据, 是否是创意关卡, 种子, 职业);
    },
  );
}
