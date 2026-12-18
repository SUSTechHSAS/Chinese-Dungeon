/** Targeted/editor clicks floor the whole world coordinate; ordinary walking floors only the delta. */
export function projectCanvasCell(view, clientX, clientY) {
  const rect = view.canvas.getBoundingClientRect();
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  const gridX = Math.floor(view.cameraX + x / view.cellSize);
  const gridY = Math.floor(view.cameraY + y / view.cellSize);
  return { x: gridX, y: gridY };
}
