import {
  getLocalPlayerVisionRange,
  isPositionIlluminatedForLocalPlayer,
  rebuildLocalIlluminationMap,
} from '../application/lighting.js';
/**
 * rendering/lighting
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'rendering/lighting';

export function install($game) {
  // Original statement 735, HTML line 49476
  $game.defineFunction('获取玩家视野范围', function 获取玩家视野范围(actor) {
    return getLocalPlayerVisionRange($game, actor);
  });

  // Original statement 736, HTML line 49499
  $game.addInitializer(736, function () {
    $game.initialize('光源地图', new Set());
  });

  // Original statement 737, HTML line 49501
  $game.defineFunction('是否在光源范围内', function 是否在光源范围内(目标X, 目标Y) {
    return isPositionIlluminatedForLocalPlayer($game, 目标X, 目标Y);
  });

  // Original statement 738, HTML line 49526
  $game.defineFunction('更新光源地图', function 更新光源地图() {
    return rebuildLocalIlluminationMap($game);
  });
}
