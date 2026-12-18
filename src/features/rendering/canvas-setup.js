import { initializeMinimapCanvas } from '../../ui/rendering/minimap-canvas.js';
import { applyRenderCanvasSize } from '../../ui/rendering/canvas-size.js';

export function initializeCanvas(ports) {
  ports.render.画布宽度 = Math.min(ports.window.innerWidth - 20, ports.window.innerHeight - 100);
  ports.render.画布高度 = ports.render.画布宽度;

  const cellWidth = ports.render.画布宽度 / ports.render.相机显示边长;
  const cellHeight = ports.render.画布高度 / ports.render.相机显示边长;

  ports.game.单元格大小 = Math.min(cellWidth, cellHeight);
  ports.view.ctx.imageSmoothingEnabled = false;
  ports.view.ctx.webkitImageSmoothingEnabled = false;
  const dpr = ports.window.devicePixelRatio;
  const width = ports.game.单元格大小 * ports.render.相机显示边长;
  const height = ports.game.单元格大小 * ports.render.相机显示边长;

  applyRenderCanvasSize(ports.view.canvas, ports.view.ctx, width, height, dpr);

  ports.render.小地图Ctx = initializeMinimapCanvas(
    ports.document,
    () => ports.world.地牢大小,
    () => ports.data.小地图缩放,
  );
}
