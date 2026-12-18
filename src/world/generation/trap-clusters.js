/**
 * world/generation/trap-clusters
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import {
  generateLocalGasTrapCluster,
  revealLocalGasTrapCluster,
} from '../../application/gas-trap-clusters.js';

export const id = 'world/generation/trap-clusters';

export function install($game) {
  // Original statement 863, HTML line 54946
  $game.defineFunction('揭示并激活陷阱群', function 揭示并激活陷阱群(陷阱ID, 中毒持续, 中毒强度) {
    revealLocalGasTrapCluster($game, 陷阱ID, 中毒持续, 中毒强度);
  });

  // Original statement 864, HTML line 54982
  $game.defineFunction('生成毒气陷阱群', function 生成毒气陷阱群(房间) {
    generateLocalGasTrapCluster($game, 房间);
  });
}
