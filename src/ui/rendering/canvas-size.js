export function applyRenderCanvasSize(canvas, context, width, height, pixelRatio) {
  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(height * pixelRatio);
  canvas.style.width = width + 'px';
  canvas.style.height = height + 'px';
  context.scale(pixelRatio, pixelRatio);
}
