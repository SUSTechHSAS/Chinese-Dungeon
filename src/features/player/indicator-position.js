export function calculateIndicatorEdgePosition(actor, target, ports) {
  const viewportLeft = ports.camera.x;
  const viewportRight = ports.camera.x + Math.floor(ports.canvasRect.width / ports.cellSize) - 1;
  const viewportTop = ports.camera.y;
  const viewportBottom = ports.camera.y + Math.floor(ports.canvasRect.height / ports.cellSize) - 1;

  if (
    target.x >= viewportLeft &&
    target.x <= viewportRight &&
    target.y >= viewportTop &&
    target.y <= viewportBottom
  ) {
    return null;
  }

  const playerPixelX = (actor.position.x - ports.camera.x) * ports.cellSize + ports.cellSize / 2;
  const playerPixelY = (actor.position.y - ports.camera.y) * ports.cellSize + ports.cellSize / 2;

  const dx = (target.x - ports.camera.x) * ports.cellSize + ports.cellSize / 2 - playerPixelX;
  const dy = (target.y - ports.camera.y) * ports.cellSize + ports.cellSize / 2 - playerPixelY;

  const directionLength = Math.sqrt(dx * dx + dy * dy);
  if (directionLength === 0) return null;
  const dirX = dx / directionLength;
  const dirY = dy / directionLength;

  const canvasLeft = 0;
  const canvasRight = ports.canvasRect.width;
  const canvasTop = 0;
  const canvasBottom = ports.canvasRect.height;
  // Normalising a 45-degree ray can put a corner at 100.00000000000001. That is
  // still the same visible border, not a reason to hide the indicator in either game mode.
  const tolerance =
    Number.EPSILON *
    Math.max(1, Math.abs(playerPixelX), Math.abs(playerPixelY), canvasRight, canvasBottom) *
    16;
  const withinBorder = (value, start, end) => value >= start - tolerance && value <= end + tolerance;

  let distance = Infinity;

  if (dirX < 0) {
    const leftDistance = (canvasLeft - playerPixelX) / dirX;
    const y = playerPixelY + dirY * leftDistance;
    if (withinBorder(y, canvasTop, canvasBottom)) distance = leftDistance;
  }

  if (dirX > 0) {
    const rightDistance = (canvasRight - playerPixelX) / dirX;
    const y = playerPixelY + dirY * rightDistance;
    if (withinBorder(y, canvasTop, canvasBottom)) distance = Math.min(distance, rightDistance);
  }

  if (dirY < 0) {
    const topDistance = (canvasTop - playerPixelY) / dirY;
    const x = playerPixelX + dirX * topDistance;
    if (withinBorder(x, canvasLeft, canvasRight)) distance = Math.min(distance, topDistance);
  }

  if (dirY > 0) {
    const bottomDistance = (canvasBottom - playerPixelY) / dirY;
    const x = playerPixelX + dirX * bottomDistance;
    if (withinBorder(x, canvasLeft, canvasRight)) distance = Math.min(distance, bottomDistance);
  }

  if (distance === Infinity) return null;

  return {
    x: Math.max(canvasLeft, Math.min(canvasRight, playerPixelX + dirX * distance)) + ports.canvasRect.left,
    y: Math.max(canvasTop, Math.min(canvasBottom, playerPixelY + dirY * distance)) + ports.canvasRect.top,
  };
}
