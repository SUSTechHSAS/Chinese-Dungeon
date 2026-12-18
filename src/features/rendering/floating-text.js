export function projectFloatingText(ports, x, y) {
  if (!ports.settings.showDamageText()) return null;

  const canvas = ports.ui.getCanvas();
  if (!canvas) return null;
  const canvasRect = ports.ui.getCanvasRect(canvas);

  if (
    x < ports.render.getViewportOffsetX() ||
    x >= ports.render.getViewportOffsetX() + ports.render.getCameraViewSize() ||
    y < ports.render.getViewportOffsetY() ||
    y >= ports.render.getViewportOffsetY() + ports.render.getCameraViewSize()
  )
    return null;

  const screenX = (x - ports.render.getCameraX() + 0.5) * ports.game.getCellSize() + canvasRect.left;
  const screenY = (y - ports.render.getCameraY()) * ports.game.getCellSize() + canvasRect.top;

  return { screenX, screenY };
}
