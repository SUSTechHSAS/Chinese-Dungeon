import { getLocalGameResetPorts } from '../../application/game-reset.js';
import { cancelLocalNetworkTransition } from '../../application/network-transition.js';
import { cancelSkeletonMinions } from '../../application/world-actor-minions.js';
import { cancelWorldActorScrolls } from '../../application/world-actor-scrolls.js';
import { cancelWorldActorPets } from '../../application/world-actor-pets.js';
import { clearWorldActors } from '../../application/world-actors.js';
import {
  prepareGameReset,
  installResetState,
  resetRunFlags,
  grantResetDeveloperTool,
} from './reset-lifecycle.js';
import {
  releaseResetPlayerEffects,
  replaceResetPlayerAttributes,
  resetPlayerRunStatistics,
  fillResetPlayerResources,
} from '../player/reset.js';
import { clearResetGameViews, refreshResetCounters } from '../../ui/game/reset.js';
export const id = 'features/game/reset';
export function install($game) {
  // Original statement 866, HTML line 55057
  $game.defineFunction('重置所有游戏状态', function 重置所有游戏状态() {
    cancelLocalNetworkTransition($game);
    clearWorldActors($game);
    cancelSkeletonMinions($game);
    cancelWorldActorScrolls($game);
    cancelWorldActorPets($game);
    const ports = getLocalGameResetPorts($game);
    prepareGameReset(ports);
    installResetState(ports);
    releaseResetPlayerEffects(ports);
    ports.game.是否是自定义关卡 = false;
    ports.game.联机自制地图 = null;
    ports.game.联机自制地图玩家 = null;
    replaceResetPlayerAttributes(ports);
    resetRunFlags(ports);
    resetPlayerRunStatistics(ports);
    clearResetGameViews(ports);
    fillResetPlayerResources(ports);
    refreshResetCounters(ports);
    grantResetDeveloperTool(ports);
  });
}
