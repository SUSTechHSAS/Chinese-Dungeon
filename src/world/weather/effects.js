/**
 * world/weather/effects
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { processLocalThunderstorm } from '../../application/weather-thunderstorm.js';
import {
  isNearLocalFireSource,
  processLocalColdWeatherEffect,
  processLocalWeatherEffects,
  thawLocalPotions,
} from '../../application/weather-effects.js';
export const id = 'world/weather/effects';

export function install($game) {
  // Original statement 687, HTML line 46024
  $game.defineFunction('处理天气效果', function 处理天气效果(actor) {
    return processLocalWeatherEffects($game, actor);
  });

  // Original statement 688, HTML line 46037
  $game.defineFunction('是否靠近火源', function 是否靠近火源(目标X, 目标Y, actor) {
    return isNearLocalFireSource($game, 目标X, 目标Y, actor);
  });

  // Original statement 689, HTML line 46097
  $game.defineFunction('解冻药水', function 解冻药水(actor) {
    return thawLocalPotions($game, actor);
  });

  // Original statement 690, HTML line 46115
  $game.defineFunction('处理严寒效果', function 处理严寒效果(actor) {
    return processLocalColdWeatherEffect($game, actor);
  });

  // Original statement 691, HTML line 46158
  $game.defineFunction('处理雷暴效果', function 处理雷暴效果(actor) {
    return processLocalThunderstorm($game, actor);
  });
}
