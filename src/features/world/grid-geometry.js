/** Pure grid geometry; callers provide coordinates only. */

export function getLineCells(x0, y0, x1, y1) {
  const cells = [];
  const ix0 = Math.floor(x0);
  const iy0 = Math.floor(y0);
  const ix1 = Math.floor(x1);
  const iy1 = Math.floor(y1);

  const dx = Math.abs(ix1 - ix0);
  const dy = -Math.abs(iy1 - iy0);
  let sx = ix0 < ix1 ? 1 : -1;
  let sy = iy0 < iy1 ? 1 : -1;
  let error = dx + dy;
  let doubledError;

  let currentX = ix0;
  let currentY = iy0;

  while (true) {
    cells.push({ x: currentX, y: currentY });
    if (currentX === ix1 && currentY === iy1) break;
    doubledError = 2 * error;
    if (doubledError >= dy) {
      error += dy;
      currentX += sx;
    }
    if (doubledError <= dx) {
      error += dx;
      currentY += sy;
    }
  }
  return cells;
}

export function getMoveDirection(fromX, fromY, toX, toY) {
  if (toX > fromX) return 'E';
  if (toX < fromX) return 'W';
  if (toY > fromY) return 'S';
  if (toY < fromY) return 'N';
  return null;
}
