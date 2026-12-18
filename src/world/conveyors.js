import { findConveyorFarthestWithRuntime, processLocalConveyorEffects } from '../application/conveyors.js';

/**
 * world/conveyors
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'world/conveyors';

export function install($game) {
  // Original statement 717, HTML line 48639
  $game.defineFunction(
    '寻找传送带最远可达点',
    function 寻找传送带最远可达点(起始X, 起始Y, 向量DX, 向量DY, 力度) {
      return findConveyorFarthestWithRuntime($game, 起始X, 起始Y, 向量DX, 向量DY, 力度);
    },
  );

  // Original statement 718, HTML line 48669
  $game.defineFunction('处理传送带效果', function 处理传送带效果(actor) {
    return processLocalConveyorEffects($game, actor);
  });
}
