import { exportCurrentLevelStateWithRuntime } from '../../application/custom-level-publishing.js';

/**
 * features/custom-levels/export
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'features/custom-levels/export';

export function install($game) {
  // Original statement 819, HTML line 52808
  $game.defineFunction('导出当前状态为创意关卡', async function 导出当前状态为创意关卡() {
    return exportCurrentLevelStateWithRuntime($game);
  });
}
