/**
 * world/generation/rooms
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import {
  chooseOneWayDirectionWithRuntime,
  connectRoomsWithRuntime,
  findRoomEntrancesWithRuntime,
  generateCorridorWithRuntime,
  isRoomRegionAvailableWithRuntime,
  isWithinAnyRoomWithRuntime,
  placeRoomDoorWithRuntime,
  placeRoomWithRuntime,
  updateRoomWallsWithRuntime,
} from '../../application/room-network.js';
import { generateGoldWithRuntime, placeStairsWithRuntime } from '../../application/room-content.js';
import { generateKeysWithRuntime, processLockedDoorsWithRuntime } from '../../application/room-locks.js';

export const id = 'world/generation/rooms';

export function install($game) {
  // Original statement 631, HTML line 42386
  $game.defineFunction('放置楼梯', function 放置楼梯(房间, 图标, 类型) {
    return placeStairsWithRuntime($game, 房间, 图标, 类型);
  });

  // Original statement 632, HTML line 42419
  $game.defineFunction('生成金币', function 生成金币() {
    return generateGoldWithRuntime($game);
  });

  // Original statement 633, HTML line 42443
  $game.defineFunction('区域是否空闲', function 区域是否空闲(x, y, w, h) {
    return isRoomRegionAvailableWithRuntime($game, x, y, w, h);
  });

  // Original statement 634, HTML line 42489
  $game.defineFunction('放置房间', function 放置房间(房间) {
    return placeRoomWithRuntime($game, 房间);
  });

  // Original statement 635, HTML line 42507
  $game.defineFunction('更新房间墙壁', function 更新房间墙壁(房间) {
    return updateRoomWallsWithRuntime($game, 房间);
  });

  // Original statement 636, HTML line 42517
  $game.defineFunction('处理上锁的门', function 处理上锁的门() {
    return processLockedDoorsWithRuntime($game);
  });

  // Original statement 637, HTML line 42582
  $game.defineFunction('生成钥匙', function 生成钥匙() {
    return generateKeysWithRuntime($game);
  });

  // Original statement 638, HTML line 42614
  $game.defineFunction('寻找房间入口', function 寻找房间入口(房间, 避开方向 = {}) {
    return findRoomEntrancesWithRuntime($game, 房间, 避开方向);
  });

  // Original statement 639, HTML line 42649
  $game.defineFunction('连接房间', function 连接房间(房间A, 房间B, 尝试 = 0) {
    return connectRoomsWithRuntime($game, 房间A, 房间B, 尝试);
  });

  // Original statement 640, HTML line 42811
  $game.defineFunction('生成走廊', function 生成走廊(路径) {
    return generateCorridorWithRuntime($game, 路径);
  });

  // Original statement 641, HTML line 42989
  $game.defineFunction('是否在任意房间内', function 是否在任意房间内(x, y) {
    return isWithinAnyRoomWithRuntime($game, x, y);
  });

  // Original statement 642, HTML line 42999
  $game.defineFunction('放置门', function 放置门(x, y, 目标房间) {
    return placeRoomDoorWithRuntime($game, x, y, 目标房间);
  });

  // Original statement 643, HTML line 43157
  $game.defineFunction('randomlySetOneWayDirection', function randomlySetOneWayDirection(doorCell) {
    return chooseOneWayDirectionWithRuntime($game, doorCell);
  });
}
