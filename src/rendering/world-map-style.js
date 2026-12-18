import { worldMapCellSize } from '../features/world-map/metrics.js';
import { graphicalCellEnvironment } from './cell-environment.js';
export { worldMapCellSize };

// Terminal maps test blood-ice before lava, unlike the shared graphical palette.
// Keep that order even when runtime enum values happen to alias.
const environmentOrder = Object.freeze({
  terminal: Object.freeze(['水', '草地', '冰', '血冰', '岩浆', '血水', '药水水域']),
});

export function worldMapEnvironment(ports, cell, display) {
  if (display === 'graphical') return graphicalCellEnvironment(ports, cell);
  const environment = cell.环境;
  for (const key of environmentOrder[display]) {
    if (environment !== ports.data.环境类型[key]) continue;
    const character =
      display === 'terminal' ? ports.data.绘图常量.命令行字符[key === '药水水域' ? '水' : key] : undefined;
    const color = key === '药水水域' ? cell.药水数据?.药水颜色 || '#FFFFFF' : ports.data.绘图常量.颜色[key];
    return { character, color };
  }
  return null;
}

export function worldMapBackgroundColor(ports, cell, fallback) {
  const background = cell.背景类型;
  for (const key of ['房间', '走廊', '门', '上锁的门']) {
    if (background !== ports.data.单元格类型[key]) continue;
    return key === '上锁的门' ? ports.data.颜色表[cell.颜色索引] : ports.data.绘图常量.颜色[key];
  }
  return fallback;
}

export { cellDoorArrow as worldMapDoorArrow } from './cell-direction.js';

/** Grid indexes and already-projected terminal coordinates are distinct inputs. */
export function worldMapWallBounds(x, y, projected = false) {
  return projected
    ? [x, y, x + worldMapCellSize, y + worldMapCellSize]
    : [x * worldMapCellSize, y * worldMapCellSize, (x + 1) * worldMapCellSize, (y + 1) * worldMapCellSize];
}

export function drawWorldMapCellWalls(ctx, cell, bounds, color, width) {
  const [left, top, right, bottom] = bounds;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  // Read walls separately after preceding drawing calls, rather than snapshotting them.
  if (cell.墙壁.上) {
    ctx.moveTo(left, top);
    ctx.lineTo(right, top);
  }
  if (cell.墙壁.右) {
    ctx.moveTo(right, top);
    ctx.lineTo(right, bottom);
  }
  if (cell.墙壁.下) {
    ctx.moveTo(right, bottom);
    ctx.lineTo(left, bottom);
  }
  if (cell.墙壁.左) {
    ctx.moveTo(left, bottom);
    ctx.lineTo(left, top);
  }
  ctx.stroke();
}

export function drawWorldMapSegments(ctx, walls) {
  walls.forEach((wall) => {
    ctx.moveTo(wall.x1 * worldMapCellSize, wall.y1 * worldMapCellSize);
    ctx.lineTo(wall.x2 * worldMapCellSize, wall.y2 * worldMapCellSize);
  });
}

/** Room lookup/id access stay lazy: earlier branches can suppress their getters. */
export function isWorldMapRoomVisible(ports, visited, readType, readId, downstairs) {
  return (
    (visited && readType() !== '黑暗房间') ||
    ports.developer ||
    readId() == downstairs ||
    ports.mode === '地图编辑器' ||
    ports.mode == '图鉴'
  );
}
