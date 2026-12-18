import { worldMapCellSize } from './metrics.js';

/** Read each axis independently: zoom and translation remain live capabilities. */
export function worldMapPosition(ports, x, y) {
  const worldX = Math.floor((x - ports.state.平移X) / (worldMapCellSize * ports.state.缩放等级));
  const worldY = Math.floor((y - ports.state.平移Y) / (worldMapCellSize * ports.state.缩放等级));
  return { x: worldX, y: worldY };
}

export function zoomWorldMapAt(ports, factor, centerX, centerY) {
  const oldZoom = ports.state.缩放等级;
  let newZoom = oldZoom * factor;
  newZoom = Math.max(ports.state.最小缩放, Math.min(ports.state.最大缩放, newZoom));
  if (Math.abs(newZoom / oldZoom - 1) < 0.001) return;
  ports.state.缩放等级 = newZoom;
  const worldX = (centerX - ports.state.平移X) / oldZoom;
  const worldY = (centerY - ports.state.平移Y) / oldZoom;
  ports.state.平移X = centerX - worldX * newZoom;
  ports.state.平移Y = centerY - worldY * newZoom;
}
