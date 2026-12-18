/** Clip only partial footprints; fully visible sprites keep the normal fast path. */
export function drawInVisibleGridCells(view, bounds, isVisible, draw) {
  const runs = [];
  let hasHiddenCell = false;
  for (let y = bounds.top; y < bounds.bottom; y++) {
    let start = null;
    for (let x = bounds.left; x < bounds.right; x++) {
      if (isVisible(x, y)) {
        if (start === null) start = x;
      } else {
        hasHiddenCell = true;
        if (start !== null) {
          runs.push([start, y, x - start]);
          start = null;
        }
      }
    }
    if (start !== null) runs.push([start, y, bounds.right - start]);
  }
  if (!runs.length) return;
  if (!hasHiddenCell) return draw();

  const { ctx, cellSize, offsetX = 0, offsetY = 0 } = view;
  ctx.save();
  try {
    ctx.beginPath();
    for (const [x, y, width] of runs)
      ctx.rect((x - offsetX) * cellSize, (y - offsetY) * cellSize, width * cellSize, cellSize);
    ctx.clip();
    return draw();
  } finally {
    ctx.restore();
  }
}
