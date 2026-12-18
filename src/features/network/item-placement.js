export function createNetworkItemPlacementAction(actor, clientX, clientY, ports) {
  if (!actor.isPlacingObstacle || !ports.pendingItemId || !ports.online) return null;

  const rect = ports.canvas.getBoundingClientRect();
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  const gridX = Math.floor(ports.viewportOffsetX + x / ports.cellSize);
  const gridY = Math.floor(ports.viewportOffsetY + y / ports.cellSize);

  return {
    type: 'placeItemAction',
    id: ports.pendingItemId,
    x: gridX,
    y: gridY,
  };
}
