import {
  calculateIndicatorEdgePositionForLocalPlayer,
  getIndicatorCanvasElementWithRuntime,
  getIndicatorCanvasRectWithRuntime,
  updateObjectIndicatorsForRuntime,
} from '../application/indicators.js';
import { triggerDamageFlashWithRuntime } from '../application/damage-flash.js';
/**
 * rendering/indicators
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'rendering/indicators';

export function install($game) {
  // Original statement 783, HTML line 51537
  $game.defineFunction('触发扣血特效', function 触发扣血特效() {
    return triggerDamageFlashWithRuntime($game);
  });

  // Original statement 784, HTML line 51544
  $game.addInitializer(784, function () {
    $game.initialize('指示器缓存', new Map());
  });

  // Original statement 785, HTML line 51545
  $game.addInitializer(785, function () {
    $game.initialize('画布缓存', getIndicatorCanvasElementWithRuntime($game));
  });

  // Original statement 786, HTML line 51546
  $game.addInitializer(786, function () {
    $game.initialize('画布缓存Rect', getIndicatorCanvasRectWithRuntime($game));
  });

  // Original statement 787, HTML line 51548
  $game.defineFunction('计算精确边缘位置', function 计算精确边缘位置(怪物) {
    return calculateIndicatorEdgePositionForLocalPlayer($game, 怪物);
  });

  // Original statement 788, HTML line 51628
  $game.defineFunction('更新物体指示器', function 更新物体指示器() {
    return updateObjectIndicatorsForRuntime($game);
  });
}
