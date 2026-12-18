/** Pure puzzle geometry. Rooks and bishops intentionally ignore occupied cells. */
const diagonals = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];
const orthogonals = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
const knightOffsets = [
  [-2, -1],
  [-2, 1],
  [-1, -2],
  [-1, 2],
  [1, -2],
  [1, 2],
  [2, -1],
  [2, 1],
];

function inside(x, y, width, height) {
  return x >= 0 && x < width && y >= 0 && y < height;
}

function* ray(x, y, dx, dy, width, height) {
  for (let distance = 1; ; distance++) {
    const target = { x: x + distance * dx, y: y + distance * dy };
    if (!inside(target.x, target.y, width, height)) return;
    yield target;
  }
}

export function rookAttacks(x, y, board) {
  const positions = [];
  const width = board[0]?.length || 0;
  for (let column = 0; column < width; column++) {
    if (column !== x) positions.push({ x: column, y });
  }
  for (let row = 0; row < board.length; row++) {
    if (row !== y) positions.push({ x, y: row });
  }
  return positions;
}

export function knightAttacks(x, y, board) {
  const positions = [];
  const width = board[0]?.length || 0;
  for (const [dx, dy] of knightOffsets) {
    const target = { x: x + dx, y: y + dy };
    if (inside(target.x, target.y, width, board.length)) positions.push(target);
  }
  return positions;
}

export function bishopAttacks(x, y, board) {
  const positions = [];
  const width = board[0]?.length || 0;
  for (const [dx, dy] of diagonals) {
    for (const target of ray(x, y, dx, dy, width, board.length)) positions.push(target);
  }
  return positions;
}

/** A cannon attacks only the next occupied square beyond one screen per ray. */
export function cannonAttacks(x, y, board) {
  const positions = [];
  const width = board[0]?.length || 0;
  for (const [dx, dy] of orthogonals) {
    let screened = false;
    for (const target of ray(x, y, dx, dy, width, board.length)) {
      if (!board[target.y][target.x]) continue;
      if (screened) {
        positions.push(target);
        break;
      }
      screened = true;
    }
  }
  return positions;
}
