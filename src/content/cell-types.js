/**
 * content/cell-types
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'content/cell-types';

export function install($game) {
  // 单元格类型枚举
  // Original statement 34, HTML line 6498
  $game.addInitializer(34, function () {
    $game.initialize('单元格类型', {
      墙壁: 0,
      房间: 1,
      走廊: 2,
      门: 3,
      上锁的门: 4,
      物品: 5,
      楼梯下楼: 6,
      楼梯上楼: 7,
      怪物: 8,
    });
  });
}
