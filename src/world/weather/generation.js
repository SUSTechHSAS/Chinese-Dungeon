import {
  generateWeatherWithRuntime,
  getVisibleRoomIdsWithRuntime,
  refreshEerieRoomsWithRuntime,
} from '../../application/weather-generation.js';

/**
 * world/weather/generation
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'world/weather/generation';

export function install($game) {
  // Original statement 770, HTML line 51119
  $game.defineFunction('生成天气效果', function 生成天气效果() {
    return generateWeatherWithRuntime($game);
  });

  // Original statement 772, HTML line 51188
  $game.defineFunction('处理诡魅房间刷新', function 处理诡魅房间刷新(旧玩家X, 旧玩家Y, 玩家X, 玩家Y) {
    return refreshEerieRoomsWithRuntime($game, 旧玩家X, 旧玩家Y, 玩家X, 玩家Y);
  });

  // Original statement 773, HTML line 51206
  $game.defineFunction('获取视野内房间ID', function 获取视野内房间ID(中心X, 中心Y) {
    return getVisibleRoomIdsWithRuntime($game, 中心X, 中心Y);
  });
}
