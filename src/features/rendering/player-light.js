/** Clip only the loop bounds; light still uses the native Manhattan radius and line-of-sight rule. */
export function addSharedPlayerLight(lightMap, size, sources, lineOfSight) {
  for (const { x, y, radius } of sources) {
    if (
      !Number.isSafeInteger(x) ||
      !Number.isSafeInteger(y) ||
      x < 0 ||
      y < 0 ||
      x >= size ||
      y >= size ||
      !Number.isFinite(radius) ||
      radius <= 0
    )
      continue;
    const distance = Math.floor(radius);
    for (let targetY = Math.max(0, y - distance); targetY <= Math.min(size - 1, y + distance); targetY++) {
      const width = Math.floor(radius - Math.abs(targetY - y));
      for (let targetX = Math.max(0, x - width); targetX <= Math.min(size - 1, x + width); targetX++)
        if (lineOfSight(x, y, targetX, targetY, radius + 1)) lightMap.add(`${targetX},${targetY}`);
    }
  }
}
