import { DIRECTIONS, ITEM, WALL_BITS, createFloorModel } from '../core/floor-model.js';

const nativeOneWayDirections = Object.freeze({ N: '上', E: '右', S: '下', W: '左' });

/**
 * Build the movement model (core/floor-model.js) of the current floor from the live world, where
 * item classes can be told apart. A host sends it with its floor so a server can validate moves.
 */
export function buildLocalFloorModel(runtime, world = runtime.state.world) {
  const types = runtime.types;
  const cellTypes = runtime.data.单元格类型;
  const size = world.地牢大小;
  const model = createFloorModel(size);
  const colours = [
    [types.红砖块, ITEM.RED],
    [types.蓝砖块, ITEM.BLUE],
    [types.绿砖块, ITEM.GREEN],
    [types.紫砖块, ITEM.PURPLE],
  ].filter(([Type]) => typeof Type === 'function');
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const cell = world.地牢[y]?.[x];
      if (!cell) continue;
      const index = y * size + x;
      if (cell.背景类型 === cellTypes.墙壁 || cell.背景类型 === cellTypes.上锁的门) model.blocked[index] = 1;
      let walls = 0;
      for (const [side, bit] of Object.entries(WALL_BITS)) if (cell.墙壁?.[side]) walls |= bit;
      model.walls[index] = walls;
      const item = cell.关联物品;
      if (item) {
        const colour = colours.find(([Type]) => item instanceof Type);
        if (types.栅栏 && item instanceof types.栅栏) model.item[index] = ITEM.BLOCKS;
        else if (colour) model.item[index] = colour[1];
        else if (item.类型 === '开关砖' && item.阻碍怪物) model.item[index] = ITEM.BLOCKS;
        else model.item[index] = ITEM.OTHER;
      }
      if (cell.isOneWay || cell.isChallengeOneWay) {
        const direction = nativeOneWayDirections[cell.oneWayAllowedDirection] ?? cell.oneWayAllowedDirection;
        const encoded = DIRECTIONS.indexOf(direction) + 1;
        model.oneWay[index] = encoded > 0 ? encoded + (cell.isChallengeOneWay ? 8 : 0) : 0;
      }
    }
  }
  return model;
}
