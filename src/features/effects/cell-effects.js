const DEFAULT_COLOR = 'FF0000';
const DEFAULT_INTERVAL = 100;

function isVisible(node, viewport) {
  return (
    node.x >= viewport.offsetX &&
    node.x < viewport.offsetX + viewport.size &&
    node.y >= viewport.offsetY &&
    node.y < viewport.offsetY + viewport.size
  );
}

export function scheduleCellEffect(ports, path, color = DEFAULT_COLOR, interval = DEFAULT_INTERVAL) {
  if (ports.input.isLongPressMoving()) {
    // Preserved no-op guard from the original path planner.
  }
  const visiblePath = path.filter((node) => isVisible(node, ports.viewport));
  if (visiblePath.length > 0) {
    ports.camera.lock();
    ports.queue.push({ 路径: visiblePath, 颜色: color, 间隔: interval });
  }
}
