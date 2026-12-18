/**
 * A compact, serializable description of one floor's movement geometry, and the single-step rule
 * the game applies to it (检查移动可行性 for steps of at most one cell on each axis). Built by the
 * client from the live world (application/floor-model.js) and used by a server to validate moves
 * without the game runtime. Pure data and functions: no runtime, DOM or classes.
 *
 * Per cell (index y * size + x):
 *   blocked  1 when the background is a wall or a locked door
 *   walls    bit 1 上, 2 下, 4 左, 8 右
 *   item     0 none, 1 always blocks (fence, a blocking switch brick), 2 red, 3 blue, 4 green,
 *            5 purple brick (blocks while its switch shows that colour), 6 any other item
 *   oneWay   0, 1..8 for an ordinary destination gate, 9..16 for a challenge gate
 *            that also restricts leaving the source cell (direction code is value - 8)
 */
export const WALL_BITS = Object.freeze({ 上: 1, 下: 2, 左: 4, 右: 8 });
export const ITEM = Object.freeze({ NONE: 0, BLOCKS: 1, RED: 2, BLUE: 3, GREEN: 4, PURPLE: 5, OTHER: 6 });
/** getMoveDirection names, in the order they are encoded. */
export const DIRECTIONS = Object.freeze(['上', '下', '左', '右', '左上', '右上', '左下', '右下']);

export function createFloorModel(size) {
  const cells = size * size;
  return {
    size,
    blocked: new Uint8Array(cells),
    walls: new Uint8Array(cells),
    item: new Uint8Array(cells),
    oneWay: new Uint8Array(cells),
  };
}

/** JSON-safe form (arrays of numbers, run-length encoded) for the wire. */
export function encodeFloorModel(model) {
  const rle = (array) => {
    const out = [];
    for (let i = 0; i < array.length; ) {
      let j = i;
      while (j < array.length && array[j] === array[i]) j++;
      out.push(array[i], j - i);
      i = j;
    }
    return out;
  };
  return {
    size: model.size,
    blocked: rle(model.blocked),
    walls: rle(model.walls),
    item: rle(model.item),
    oneWay: rle(model.oneWay),
  };
}

export function decodeFloorModel(data) {
  if (!data || !Number.isInteger(data.size) || data.size <= 0 || data.size > 1000) return null;
  const model = createFloorModel(data.size);
  for (const key of ['blocked', 'walls', 'item', 'oneWay']) {
    const runs = data[key];
    if (!Array.isArray(runs)) return null;
    let at = 0;
    for (let i = 0; i + 1 < runs.length; i += 2) {
      const [value, count] = [runs[i], runs[i + 1]];
      if (!Number.isInteger(value) || !Number.isInteger(count) || count < 0 || at + count > model[key].length)
        return null;
      model[key].fill(value, at, at + count);
      at += count;
    }
    if (at !== model[key].length) return null;
  }
  return model;
}

function moveDirection(fx, fy, tx, ty) {
  const dx = Math.sign(tx - fx);
  const dy = Math.sign(ty - fy);
  if (dx === 0 && dy < 0) return 1;
  if (dx === 0 && dy > 0) return 2;
  if (dx < 0 && dy === 0) return 3;
  if (dx > 0 && dy === 0) return 4;
  if (dx < 0 && dy < 0) return 5;
  if (dx > 0 && dy < 0) return 6;
  if (dx < 0 && dy > 0) return 7;
  if (dx > 0 && dy > 0) return 8;
  return 0;
}

const itemBlocksTarget = (item, switches) =>
  item === ITEM.BLOCKS ||
  (item === ITEM.RED && switches.redBlue === '红') ||
  (item === ITEM.BLUE && switches.redBlue === '蓝') ||
  (item === ITEM.GREEN && switches.greenPurple === '绿') ||
  (item === ITEM.PURPLE && switches.greenPurple === '紫');

/**
 * 检查移动可行性(fx, fy, tx, ty) for a step of at most one cell per axis, with the default
 * arguments (locked rooms are not obstacles, items count). `switches` is { redBlue, greenPurple }.
 * The stealth-boots rule (stepping onto any item while wearing 潜行靴子) depends on the mover's
 * equipment and is left to the caller.
 */
export function canStep(model, switches, fx, fy, tx, ty) {
  const { size } = model;
  if (tx < 0 || tx >= size || ty < 0 || ty >= size) return false;
  if (fx < 0 || fx >= size || fy < 0 || fy >= size) return false;
  const dx = tx - fx;
  const dy = ty - fy;
  if (Math.abs(dx) > 1 || Math.abs(dy) > 1) throw new RangeError('canStep handles single steps only');
  const target = ty * size + tx;
  const from = fy * size + fx;
  if (itemBlocksTarget(model.item[target], switches)) return false;
  if (dx === 0 && dy === 0) return true;
  // The cell entered blocks by its background or a blocking item (fence or switch brick).
  if (model.blocked[target] || model.item[target] === ITEM.BLOCKS) return false;
  const movement = moveDirection(fx, fy, tx, ty),
    sourceGate = model.oneWay[from],
    targetGate = model.oneWay[target];
  if (sourceGate > 8 && sourceGate - 8 !== movement) return false;
  if (targetGate && (targetGate > 8 ? targetGate - 8 : targetGate) !== movement) return false;
  if (dx > 0 && (model.walls[target] & WALL_BITS.左 || model.walls[from] & WALL_BITS.右)) return false;
  if (dx < 0 && (model.walls[target] & WALL_BITS.右 || model.walls[from] & WALL_BITS.左)) return false;
  if (!dy) return true;
  if (dy > 0) return !(model.walls[from] & WALL_BITS.下 || model.walls[target] & WALL_BITS.上);
  return !(model.walls[from] & WALL_BITS.上 || model.walls[target] & WALL_BITS.下);
}
