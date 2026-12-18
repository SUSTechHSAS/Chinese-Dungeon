/** Draw the viewer's queued movement path through explicit render ports. */
export function drawPath(actor, path, ports) {
  if (actor == null || typeof ports?.assertActor !== 'function')
    throw new TypeError('Path overlay requires an explicit actor');
  ports.assertActor(actor);
  if (path.length < 2) return;

  ports.ctx.save();
  ports.ctx.beginPath();
  ports.ctx.strokeStyle = 'rgba(255, 50, 50, 0.5)';
  ports.ctx.lineWidth = 2 * ports.devicePixelRatio;
  ports.ctx.setLineDash([5, 15]);
  ports.ctx.lineJoin = 'round';
  ports.ctx.lineCap = 'round';

  const startX = (actor.position.x - ports.cameraX + 0.5) * ports.cellSize;
  const startY = (actor.position.y - ports.cameraY + 0.5) * ports.cellSize;
  ports.ctx.moveTo(startX, startY);

  for (let i = 1; i < path.length; i++) {
    const { x, y } = path[i];
    if (ports.isVisible?.(x, y) === false) break;
    const pointX = (x - ports.cameraX + 0.5) * ports.cellSize;
    const pointY = (y - ports.cameraY + 0.5) * ports.cellSize;
    ports.ctx.lineTo(pointX, pointY);
  }

  ports.ctx.stroke();
  ports.ctx.restore();
}
