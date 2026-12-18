import {
  connectMazeRegionsWithRuntime,
  ensureMazeRoomsConnectedWithRuntime,
  fillMazeWithRuntime,
  generateMazeDungeonWithRuntime,
  growMazeTreeWithRuntime,
  placeMazeDoorWithRuntime,
  placeMazeRoomGroupsForRuntime,
  removeMazeDeadEndsWithRuntime,
} from '../../application/maze-dungeon-generation.js';
import {
  generateRedBlueSwitchPuzzleWithRuntime,
  traceDistancePathWithRuntime,
} from '../../application/red-blue-switch-puzzle.js';
import {
  calculateMazeDistanceMapWithRuntime,
  finalizeMazeDungeonForRuntime,
  generateMazeRoomTrapsWithRuntime,
} from '../../application/maze-dungeon-finalization.js';
import { findMazeDungeonPlacementWithRuntime } from '../../application/maze-dungeon-placement.js';
import { generateStandardDungeonForRuntime } from '../../application/standard-dungeon-generation.js';
import {
  generateMazeJarRoomContentsWithRuntime,
  generateMazeLibraryRoomContentsWithRuntime,
  generateMazePlantRoomContentsWithRuntime,
  generateMazePotionRoomContentsWithRuntime,
} from '../../application/maze-dungeon-room-population.js';

/**
 * world/generation/dungeon
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'world/generation/dungeon';

export function install($game) {
  // Original statement 568, HTML line 38429
  $game.defineFunction('回溯路径', function 回溯路径(终点X, 终点Y, 距离图) {
    return traceDistancePathWithRuntime($game, 终点X, 终点Y, 距离图);
  });

  // Original statement 569, HTML line 38460
  $game.defineFunction('生成红蓝开关谜题', function 生成红蓝开关谜题(距离图) {
    return generateRedBlueSwitchPuzzleWithRuntime($game, 距离图);
  });

  // Original statement 570, HTML line 38592
  $game.defineFunction('生成地牢', async function 生成地牢(编辑器模式 = false) {
    return generateStandardDungeonForRuntime($game, 编辑器模式);
  });

  // Original statement 571, HTML line 38885
  $game.defineFunction('生成迷宫地牢', async function 生成迷宫地牢(编辑器模式 = false) {
    return generateMazeDungeonWithRuntime($game, 编辑器模式);
  });

  // Original statement 572, HTML line 38912
  $game.defineFunction('移除死胡同', function 移除死胡同() {
    return removeMazeDeadEndsWithRuntime($game);
  });

  // Original statement 573, HTML line 39016
  $game.defineFunction('确保所有房间均已连接', function 确保所有房间均已连接() {
    return ensureMazeRoomsConnectedWithRuntime($game);
  });

  // Original statement 574, HTML line 39135
  $game.defineFunction('放置房间群', function 放置房间群(起始区域, 编辑器模式 = false) {
    return placeMazeRoomGroupsForRuntime($game, 起始区域, 编辑器模式);
  });

  // Original statement 575, HTML line 39233
  $game.defineFunction('填充迷宫', function 填充迷宫(起始区域) {
    return fillMazeWithRuntime($game, 起始区域);
  });

  // Original statement 576, HTML line 39246
  $game.defineFunction('生长树算法', function 生长树算法(起始X, 起始Y, 区域ID) {
    return growMazeTreeWithRuntime($game, 起始X, 起始Y, 区域ID);
  });

  // Original statement 577, HTML line 39295
  $game.defineFunction('连接所有区域', function 连接所有区域() {
    return connectMazeRegionsWithRuntime($game);
  });

  // Original statement 578, HTML line 39349
  $game.defineFunction('_放置门', function _放置门(x, y) {
    return placeMazeDoorWithRuntime($game, x, y);
  });

  // Original statement 579, HTML line 39425
  $game.defineFunction('最终化地牢', async function 最终化地牢(编辑器模式 = false) {
    return finalizeMazeDungeonForRuntime($game, 编辑器模式);
  });

  // Original statement 580, HTML line 39512
  $game.defineFunction('生成陷阱', function 生成陷阱(房间) {
    return generateMazeRoomTrapsWithRuntime($game, 房间);
  });

  // Original statement 581, HTML line 39561
  $game.defineFunction('计算距离图', function 计算距离图(起始X, 起始Y) {
    return calculateMazeDistanceMapWithRuntime($game, 起始X, 起始Y);
  });

  // Original statement 582, HTML line 39615
  $game.defineFunction('寻找可放置位置', function 寻找可放置位置(中心X, 中心Y) {
    return findMazeDungeonPlacementWithRuntime($game, 中心X, 中心Y);
  });

  // Original statement 583, HTML line 39640
  $game.defineFunction('生成罐子房间内容', function 生成罐子房间内容(房间) {
    return generateMazeJarRoomContentsWithRuntime($game, 房间);
  });

  // Original statement 584, HTML line 39654
  $game.defineFunction('生成植物房间内容', function 生成植物房间内容(房间) {
    return generateMazePlantRoomContentsWithRuntime($game, 房间);
  });

  // Original statement 585, HTML line 39676
  $game.defineFunction('生成药水房内容', function 生成药水房内容(房间) {
    return generateMazePotionRoomContentsWithRuntime($game, 房间);
  });

  // Original statement 586, HTML line 39698
  $game.defineFunction('生成书库房间内容', function 生成书库房间内容(房间) {
    return generateMazeLibraryRoomContentsWithRuntime($game, 房间);
  });
}
