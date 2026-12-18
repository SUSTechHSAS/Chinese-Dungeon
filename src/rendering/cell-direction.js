export function cellDoorArrow(cell) {
  for (const [direction, arrow] of [
    ['N', '↑'],
    ['S', '↓'],
    ['E', '→'],
    ['W', '←'],
  ]) {
    if (cell.oneWayAllowedDirection === direction) return arrow;
  }
  return '';
}
