import { runLocalCustomLevelDeath } from '../../application/custom-level-death.js';
import { runLocalPlayerDeath, showLocalDeathPanel } from '../../application/player-death.js';

/**
 * features/player/death
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'features/player/death';

export function install($game) {
  // Original statement 610, HTML line 40855
  $game.addInitializer(610, function () {
    $game.initialize('上次死亡地点', null);
  });

  // Original statement 611, HTML line 40857
  $game.defineFunction('处理创意关卡死亡事件', async function 处理创意关卡死亡事件(死亡原因) {
    return runLocalCustomLevelDeath($game, 死亡原因);
  });

  // Original statement 612, HTML line 40915
  $game.defineFunction('玩家死亡', function 玩家死亡(死亡原因 = '未知原因') {
    return runLocalPlayerDeath($game, 死亡原因);
  });

  // Original statement 613, HTML line 40928
  $game.defineFunction('显示死亡界面', function 显示死亡界面(死亡原因 = '未知原因') {
    return showLocalDeathPanel($game, 死亡原因);
  });
}
