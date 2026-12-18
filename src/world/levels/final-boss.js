import {
  generateFinalBossForRuntime,
  generateFinalBossPortalForRuntime,
} from '../../application/final-boss.js';

/**
 * world/levels/final-boss
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'world/levels/final-boss';

export function install($game) {
  // Original statement 1011, HTML line 65900
  $game.defineFunction('生成最终首领楼层', function 生成最终首领楼层() {
    return generateFinalBossForRuntime($game);
  });

  // Original statement 1012, HTML line 66018
  $game.defineFunction('生成通往大首领的传送门', function 生成通往大首领的传送门(x, y) {
    return generateFinalBossPortalForRuntime($game, x, y);
  });
}
